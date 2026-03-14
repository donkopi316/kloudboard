import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";
import { B2_BUCKETS, getSignedUploadUrl } from "@/lib/b2";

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

  const MAX_FILE_SIZE = 100 * 1024 * 1024;
  if (fileSize > MAX_FILE_SIZE) {
    return NextResponse.json(
      { error: "File too large. Maximum size is 100MB." },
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
      ? contentType
      : "application/octet-stream";

  const uploadUrl = await getSignedUploadUrl(
    B2_BUCKETS.DRIVE_FILES,
    storagePath,
    safeContentType,
    3600,
  );

  return NextResponse.json({
    uploadUrl,
    storagePath,
    parentId: parentId && String(parentId).trim()
      ? String(parentId).trim()
      : null,
  });
}

