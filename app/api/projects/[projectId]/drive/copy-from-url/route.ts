import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  B2_BUCKETS,
  uploadToB2,
  getSignedDownloadUrl,
  deleteFromB2,
} from "@/lib/b2/client";
import { getDriveProjectStorageCapBytes } from "@/lib/drive-project-storage-cap";
import { loadAttachmentBytesFromSourceUrl } from "@/lib/load-attachment-source.server";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

/** POST body for copy-from-url */
interface CopyFromUrlBody {
  sourceUrl: string;
  fileName: string;
  parentId?: string | null;
  mimeType?: string | null;
  prefix?: string | null;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;

    let user: { id: string } | null = null;
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "").trim();
      try {
        const { createClient: createSupabaseClient } = await import(
          "@supabase/supabase-js"
        );
        const supabaseClient = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        const {
          data: { user: tokenUser },
          error: tokenError,
        } = await supabaseClient.auth.getUser(token);
        if (!tokenError && tokenUser) user = tokenUser;
      } catch {
        // ignore
      }
    }
    if (!user) {
      const supabase = await createClient();
      const { data: { user: cookieUser }, error: authError } =
        await supabase.auth.getUser();
      if (authError || !cookieUser) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      user = cookieUser;
    }

    const serviceClient = createServiceClient();
    const { data: projectRow, error: projectErr } = await serviceClient
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (projectErr || !projectRow) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const { data: membership } = await serviceClient
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    const isOwner = projectRow.user_id === user.id;
    const isMember = !!membership;
    if (!isOwner && !isMember) {
      return NextResponse.json(
        { error: "Not a project member" },
        { status: 403 }
      );
    }

    let body: CopyFromUrlBody;
    try {
      body = (await request.json()) as CopyFromUrlBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    const {
      sourceUrl,
      fileName,
      parentId: rawParentId,
      mimeType,
      prefix,
    } = body;

    if (
      !sourceUrl ||
      typeof sourceUrl !== "string" ||
      !fileName ||
      typeof fileName !== "string"
    ) {
      return NextResponse.json(
        { error: "sourceUrl and fileName are required" },
        { status: 400 }
      );
    }

    const parentId =
      rawParentId != null && String(rawParentId).trim()
        ? String(rawParentId).trim()
        : null;
    const finalFileName =
      prefix && typeof prefix === "string" && prefix.trim()
        ? `${prefix.trim()}${fileName}`
        : fileName;

    // Load bytes from B2 in-process (same behavior as /api/chat/proxy-attachment). Avoids
    // server-side HTTP fetch to our own origin — that often fails in production (serverless,
    // CloudFront, timeouts) and produced 502 "Could not load the attachment".
    let buffer: Buffer;
    let rawContentType: string;
    try {
      const loaded = await loadAttachmentBytesFromSourceUrl(sourceUrl);
      buffer = loaded.buffer;
      rawContentType = loaded.contentType;
    } catch (loadErr) {
      console.error("[copy-from-url] load attachment failed:", loadErr);
      return NextResponse.json(
        { error: "Failed to fetch file" },
        { status: 502 },
      );
    }

    const contentType =
      (mimeType && typeof mimeType === "string"
        ? mimeType.split(";")[0]?.trim()
        : null) ||
      rawContentType ||
      "application/octet-stream";

    const { data: storageData } = await serviceClient
      .from("drive_files")
      .select("size")
      .eq("project_id", projectId)
      .eq("trashed", false);
    const usedBytes = (storageData || []).reduce(
      (sum, f) => sum + (f.size || 0),
      0
    );
    const storageCapBytes = getDriveProjectStorageCapBytes();
    if (usedBytes + buffer.length > storageCapBytes) {
      return NextResponse.json(
        {
          error: "Storage limit reached",
          code: "STORAGE_LIMIT_EXCEEDED",
          message:
            "You're out of storage. Free up space or add more storage.",
        },
        { status: 413 }
      );
    }

    const timestamp = Date.now();
    const sanitizedName = finalFileName.replace(/[^a-zA-Z0-9.-]/g, "_");
    const storagePath = `${projectId}/${timestamp}_${sanitizedName}`;

    try {
      await uploadToB2(
        B2_BUCKETS.DRIVE_FILES,
        storagePath,
        buffer,
        contentType,
        { skipTypeValidation: true }
      );
    } catch (uploadError) {
      console.error("[copy-from-url] B2 upload error:", uploadError);
      return NextResponse.json(
        { error: "Failed to upload file to Drive" },
        { status: 500 }
      );
    }

    const { data: driveFile, error: dbError } = await serviceClient
      .from("drive_files")
      .insert({
        project_id: projectId,
        parent_id: parentId,
        name: finalFileName,
        type: "file",
        mime_type: contentType,
        size: buffer.length,
        storage_path: storagePath,
        uploaded_by: user.id,
        trashed: false,
      })
      .select()
      .single();

    if (dbError) {
      console.error("[copy-from-url] DB insert error:", dbError);
      await deleteFromB2(B2_BUCKETS.DRIVE_FILES, storagePath).catch(() => { });
      return NextResponse.json(
        { error: "Failed to create file record" },
        { status: 500 }
      );
    }

    let url: string | null = null;
    try {
      url = await getSignedDownloadUrl(
        B2_BUCKETS.DRIVE_FILES,
        storagePath,
        3600,
      );
    } catch (signErr) {
      console.error("[copy-from-url] getSignedDownloadUrl error:", signErr);
      // File exists in B2 and DB — client can refresh or open from Drive list
    }

    return NextResponse.json(
      { file: { ...driveFile, url: url ?? undefined } },
      { status: 201 }
    );
  } catch (error) {
    console.error("[copy-from-url]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
