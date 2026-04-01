import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";
import {
  B2_BUCKETS,
  createMultipartUpload,
  getSignedPartUploadUrl,
} from "@/lib/b2";
import { getDriveMaxFileSizeBytesServer } from "@/lib/drive-upload-limits";
import { getDriveProjectStorageCapBytes } from "@/lib/drive-project-storage-cap";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

const MIN_PART_SIZE = 10 * 1024 * 1024; // 10 MB
const TARGET_PART_COUNT = 100;

export async function POST(request: NextRequest, context: RouteContext) {
  const { projectId } = await context.params;

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { fileName, fileSize, contentType, parentId } = body as {
    fileName?: string;
    fileSize?: number;
    contentType?: string;
    parentId?: string | null;
  };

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

  const maxFileSizeBytes = getDriveMaxFileSizeBytesServer();
  if (fileSize > maxFileSizeBytes) {
    return NextResponse.json(
      { error: "File too large for this project.", code: "FILE_TOO_LARGE", limitBytes: maxFileSizeBytes },
      { status: 400 },
    );
  }

  const serviceClient = createServiceClient();

  const { data: storageData } = await serviceClient
    .from("drive_files")
    .select("size")
    .eq("project_id", projectId)
    .eq("trashed", false);

  const usedBytes = (storageData || []).reduce((sum, f) => sum + (f.size || 0), 0);
  const storageCapBytes = getDriveProjectStorageCapBytes();

  if (usedBytes + fileSize > storageCapBytes) {
    return NextResponse.json(
      {
        error: "Storage limit reached",
        code: "STORAGE_LIMIT_EXCEEDED",
        message: "You're out of storage. Free up space or add more storage.",
      },
      { status: 413 },
    );
  }

  const timestamp = Date.now();
  const sanitizedName = fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
  const storagePath = `${projectId}/${timestamp}_${sanitizedName}`;

  const safeContentType =
    typeof contentType === "string" && contentType.trim()
      ? contentType.split(";")[0].trim()
      : "application/octet-stream";

  let uploadId: string;
  try {
    uploadId = await createMultipartUpload(
      B2_BUCKETS.DRIVE_FILES,
      storagePath,
      safeContentType,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload service error";
    console.error("[multipart-initiate] createMultipartUpload failed:", message);
    return NextResponse.json(
      { error: "Failed to initiate multipart upload", code: "MULTIPART_INIT_FAILED" },
      { status: 500 },
    );
  }

  const partSize = Math.max(MIN_PART_SIZE, Math.ceil(fileSize / TARGET_PART_COUNT));
  const partCount = Math.ceil(fileSize / partSize);

  let parts: { partNumber: number; uploadUrl: string }[];
  try {
    parts = await Promise.all(
      Array.from({ length: partCount }, (_, i) => i + 1).map(async (partNumber) => ({
        partNumber,
        uploadUrl: await getSignedPartUploadUrl(
          B2_BUCKETS.DRIVE_FILES,
          storagePath,
          uploadId,
          partNumber,
          3600,
        ),
      })),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Signing error";
    console.error("[multipart-initiate] getSignedPartUploadUrl failed:", message);
    return NextResponse.json(
      { error: "Failed to generate part upload URLs", code: "PART_URL_FAILED" },
      { status: 500 },
    );
  }

  return NextResponse.json({
    uploadId,
    storagePath,
    partSize,
    parts,
    parentId: parentId && String(parentId).trim() ? String(parentId).trim() : null,
  });
}
