import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";
import { B2_BUCKETS, getSignedUploadUrl } from "@/lib/b2";

const ONE_GB = 1024 * 1024 * 1024;
const DEFAULT_MAX_FILE_SIZE_BYTES = ONE_GB;

function getDriveMaxFileSizeBytes(): number {
  const raw =
    process.env.DRIVE_MAX_FILE_SIZE_BYTES ||
    process.env.NEXT_PUBLIC_DRIVE_MAX_FILE_SIZE_BYTES;
  if (!raw) return DEFAULT_MAX_FILE_SIZE_BYTES;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_MAX_FILE_SIZE_BYTES;
  }
  return Math.min(parsed, 5 * ONE_GB);
}

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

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

  const serviceClient = createServiceClient();

  const maxFileSizeBytes = getDriveMaxFileSizeBytes();
  if (fileSize > maxFileSizeBytes) {
    return NextResponse.json(
      {
        error: "File too large for this project.",
        code: "FILE_TOO_LARGE",
        limitBytes: maxFileSizeBytes,
      },
      { status: 400 },
    );
  }

  const { data: storageData } = await serviceClient
    .from("drive_files")
    .select("size")
    .eq("project_id", projectId)
    .eq("trashed", false);

  const usedBytes =
    (storageData || []).reduce((sum, f) => sum + (f.size || 0), 0) ?? 0;
  const DEFAULT_LIMIT = 10 * 1024 * 1024 * 1024;

  if (usedBytes + fileSize > DEFAULT_LIMIT) {
    return NextResponse.json(
      {
        error: "Storage limit reached",
        code: "STORAGE_LIMIT_EXCEEDED",
        message:
          "You're out of storage. Free up space or add more storage.",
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

  let uploadUrl: string;
  try {
    uploadUrl = await getSignedUploadUrl(
      B2_BUCKETS.DRIVE_FILES,
      storagePath,
      safeContentType,
      3600,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload service error";
    const isConfigError =
      typeof message === "string" &&
      (message.includes("Missing B2 configuration") ||
        message.includes("NEXT_PUBLIC_B2_"));
    console.error("[upload-url] getSignedUploadUrl failed:", message);
    return NextResponse.json(
      {
        error: isConfigError
          ? "Upload storage is not configured. Set B2 env vars (NEXT_PUBLIC_B2_ENDPOINT, NEXT_PUBLIC_B2_APPLICATION_KEY_ID, NEXT_PUBLIC_B2_APPLICATION_KEY)."
          : "Failed to get upload URL",
        code: isConfigError ? "UPLOAD_NOT_CONFIGURED" : "UPLOAD_URL_FAILED",
      },
      { status: isConfigError ? 503 : 500 },
    );
  }

  return NextResponse.json({
    uploadUrl,
    storagePath,
    parentId: parentId && String(parentId).trim()
      ? String(parentId).trim()
      : null,
  });
}

