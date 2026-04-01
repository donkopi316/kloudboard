import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";
import {
  B2_BUCKETS,
  listUploadedParts,
  completeMultipartUpload,
} from "@/lib/b2";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { projectId } = await context.params;

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { uploadId, storagePath, fileName, fileSize, contentType, parentId } = body as {
    uploadId?: string;
    storagePath?: string;
    fileName?: string;
    fileSize?: number;
    contentType?: string;
    parentId?: string | null;
  };

  if (!uploadId || typeof uploadId !== "string") {
    return NextResponse.json({ error: "uploadId is required" }, { status: 400 });
  }
  if (!storagePath || typeof storagePath !== "string") {
    return NextResponse.json({ error: "storagePath is required" }, { status: 400 });
  }
  if (!fileName || typeof fileName !== "string") {
    return NextResponse.json({ error: "fileName is required" }, { status: 400 });
  }
  if (typeof fileSize !== "number" || Number.isNaN(fileSize)) {
    return NextResponse.json({ error: "fileSize is required" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const accessResult = await ensureProjectAccess(projectId, user.id);
  if ("error" in accessResult) return accessResult.error;

  const access = accessResult.ok;
  if (!access.isOwner) {
    const perms = access.permissions ?? {};
    if ((perms as any).drive_upload_files !== true) {
      return NextResponse.json(
        { error: "You do not have permission to upload files" },
        { status: 403 },
      );
    }
  }

  // Collect ETags from B2 via ListParts (avoids CORS dependency on ETag header)
  let parts: { PartNumber: number; ETag: string }[];
  try {
    parts = await listUploadedParts(B2_BUCKETS.DRIVE_FILES, storagePath, uploadId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "ListParts failed";
    console.error("[multipart-complete] listUploadedParts failed:", message);
    return NextResponse.json(
      { error: "Failed to list uploaded parts" },
      { status: 500 },
    );
  }

  if (parts.length === 0) {
    return NextResponse.json(
      { error: "No parts have been uploaded" },
      { status: 400 },
    );
  }

  try {
    await completeMultipartUpload(B2_BUCKETS.DRIVE_FILES, storagePath, uploadId, parts);
  } catch (err) {
    const message = err instanceof Error ? err.message : "CompleteMultipartUpload failed";
    console.error("[multipart-complete] completeMultipartUpload failed:", message);
    return NextResponse.json(
      { error: "Failed to finalize multipart upload" },
      { status: 500 },
    );
  }

  const serviceClient = createServiceClient();

  const reviewToken = `rv-${crypto.randomUUID().slice(0, 8)}-${Date.now()
    .toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  const { data: driveFile, error: dbError } = await serviceClient
    .from("drive_files")
    .insert({
      project_id: projectId,
      parent_id:
        parentId && String(parentId).trim() ? String(parentId).trim() : null,
      name: fileName,
      type: "file",
      mime_type:
        typeof contentType === "string" && contentType.trim()
          ? contentType
          : "application/octet-stream",
      size: fileSize,
      storage_path: storagePath,
      uploaded_by: user.id,
      trashed: false,
      share_token: reviewToken,
      share_mode: "private",
    })
    .select()
    .single();

  if (dbError) {
    console.error("[multipart-complete] DB insert failed:", dbError.message);
    return NextResponse.json(
      { error: "Failed to create file record" },
      { status: 500 },
    );
  }

  return NextResponse.json({ file: { ...driveFile, url: null } }, { status: 201 });
}
