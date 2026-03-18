import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { B2_BUCKETS, getSignedDownloadUrl } from "@/lib/b2/client";
import {
  getDriveFileAbsolutePath,
  statDriveFile,
  writeDriveFile,
} from "@/lib/drive-storage";
import fs from "node:fs";

interface RouteContext {
  params: Promise<{ projectId: string; fileId: string }>;
}

async function getCurrentUser(request: NextRequest): Promise<{ id: string } | null> {
  let user: { id: string } | null = null;
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user: tokenUser }, error: tokenError } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser) user = tokenUser;
    } catch {
      // ignore
    }
  }
  if (!user) {
    const supabase = await createClient();
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) return null;
    user = cookieUser;
  }
  return user;
}

type MemberCheck = { isOwner: boolean; permissions: Record<string, boolean> | null };

async function ensureProjectMember(
  projectId: string,
  userId: string,
): Promise<{ error: NextResponse } | { ok: MemberCheck }> {
  const serviceClient = createServiceClient();
  const { data: membership } = await serviceClient
    .from("project_members")
    .select("id, permissions")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  const { data: project, error: projectError } = await serviceClient
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();
  if (projectError || !project) {
    return { error: new NextResponse("Project not found", { status: 404 }) };
  }
  const isOwner = project.user_id === userId;
  const isMember = !!membership;
  if (!isOwner && !isMember) {
    return { error: new NextResponse("Not a project member", { status: 403 }) };
  }
  const permissions = (membership?.permissions as Record<string, boolean> | null) ?? null;
  return { ok: { isOwner, permissions } };
}

function hasDrivePermission(check: MemberCheck, key: string): boolean {
  if (check.isOwner) return true;
  return check.permissions?.[key] === true;
}

export async function GET(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const { projectId, fileId } = await context.params;
    const user = await getCurrentUser(request);
    if (!user) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
    const memberResult = await ensureProjectMember(projectId, user.id);
    if ("error" in memberResult) return memberResult.error;
    if (!hasDrivePermission(memberResult.ok, "drive_view_files")) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    const serviceClient = createServiceClient();
    const { data: file, error } = await serviceClient
      .from("drive_files")
      .select("storage_path,mime_type,trashed,project_id,uploaded_by,parent_id,share_mode")
      .eq("id", fileId)
      .eq("project_id", projectId)
      .maybeSingle();

    if (error || !file || file.trashed) {
      return new NextResponse("File not found", { status: 404 });
    }

    const isOwner = file.uploaded_by === user.id;
    let hasAccess = isOwner;
    if (!hasAccess) {
      const { data: userRow } = await serviceClient
        .from("users")
        .select("email")
        .eq("id", user.id)
        .maybeSingle();
      const emailLower =
        userRow?.email && typeof userRow.email === "string"
          ? String(userRow.email).toLowerCase()
          : null;
      const { data: docShares } = await serviceClient
        .from("document_shares")
        .select("user_id, invited_by, email")
        .eq("document_id", fileId);
      if (docShares?.length) {
        hasAccess = docShares.some((row: { user_id?: string; invited_by?: string; email?: string }) => {
          const rowEmail = row.email && typeof row.email === "string" ? row.email.toLowerCase() : null;
          return (
            row.user_id === user.id ||
            row.invited_by === user.id ||
            (emailLower != null && rowEmail === emailLower)
          );
        });
      }
      if (!hasAccess && (file.share_mode === "project" || file.share_mode === "public")) {
        hasAccess = true;
      }
    }
    if (!hasAccess && file.parent_id) {
      const { data: permRow } = await serviceClient
        .from("drive_folder_permissions")
        .select("id")
        .eq("folder_id", file.parent_id)
        .eq("project_id", projectId)
        .or(`user_id.eq.${user.id},user_id.is.null`)
        .limit(1)
        .maybeSingle();
      if (!permRow) {
        return new NextResponse("File not found", { status: 404 });
      }
    } else if (!hasAccess) {
      return new NextResponse("File not found", { status: 404 });
    }

    if (!file.storage_path) {
      return new NextResponse("No binary content for this file", { status: 404 });
    }

    const storagePath = String(file.storage_path);
    const absolutePath = getDriveFileAbsolutePath(storagePath);
    const mimeType = file.mime_type || "application/octet-stream";

    let stats = await statDriveFile(storagePath);
    let bufferToStream: Buffer | null = null;

    if (!stats) {
      const key = storagePath.replace(/^\/+/, "").trim();
      if (!key || key.includes("..")) {
        return new NextResponse("Invalid storage path", { status: 400 });
      }
      let downloadUrl: string;
      try {
        downloadUrl = await getSignedDownloadUrl(
          B2_BUCKETS.DRIVE_FILES,
          key,
          600,
        );
      } catch (err) {
        console.error("[Drive Files content] Failed to create B2 signed URL:", err);
        return new NextResponse("Failed to generate download URL", { status: 500 });
      }

      const b2Response = await fetch(downloadUrl);
      if (!b2Response.ok) {
        console.warn(
          "[Drive Files content] B2 download failed:",
          b2Response.status,
          b2Response.statusText,
          "key:",
          key,
        );
        // 4xx (not found, forbidden, etc.) -> 404 so client never sees 502 for missing files
        if (b2Response.status >= 400 && b2Response.status < 500) {
          return new NextResponse("File not found in storage", { status: 404 });
        }
        return new NextResponse("Storage temporarily unavailable", { status: 502 });
      }

      const buffer = Buffer.from(await b2Response.arrayBuffer());
      try {
        await writeDriveFile(storagePath, buffer);
        stats = await statDriveFile(storagePath);
      } catch (writeErr) {
        console.warn("[Drive Files content] Cache write failed, serving from memory:", writeErr);
      }
      if (!stats) {
        bufferToStream = buffer;
        stats = { size: buffer.length } as fs.Stats;
      }
    }

    const size = stats?.size ?? bufferToStream?.length ?? 0;
    const headers: Record<string, string> = {
      "Content-Type": mimeType,
      "Content-Length": String(size),
      "Cache-Control": "public, max-age=31536000",
    };

    if (bufferToStream) {
      // Use the raw buffer to avoid Web-stream controller edge cases.
      // NextResponse expects a Web-compatible body type; convert Node Buffer
      // to Uint8Array to satisfy TypeScript (and avoid stray Buffer typings).
      // Some Next.js/TS versions don't treat `Uint8Array<...>` as `BodyInit`,
      // but `ArrayBuffer` is accepted consistently.
      const arrayBuffer = (bufferToStream.buffer as ArrayBuffer).slice(
        bufferToStream.byteOffset,
        bufferToStream.byteOffset + bufferToStream.byteLength
      );
      return new NextResponse(arrayBuffer, { status: 200, headers });
    }

    const nodeStream = fs.createReadStream(absolutePath);
    // Next can stream Node Readable streams; don't convert to a Web stream.
    return new NextResponse(nodeStream as any, { status: 200, headers });
  } catch (err) {
    console.error("[Drive Files content] Error:", err);
    return new NextResponse("Internal server error", { status: 500 });
  }
}

