import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";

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

  const { fileName, fileSize, contentType, storagePath, parentId } = body as {
    fileName?: string;
    fileSize?: number;
    contentType?: string;
    storagePath?: string;
    parentId?: string | null;
  };

  if (!fileName || typeof fileName !== "string") {
    return NextResponse.json({ error: "fileName is required" }, { status: 400 });
  }

  if (typeof fileSize !== "number" || Number.isNaN(fileSize)) {
    return NextResponse.json({ error: "fileSize is required" }, { status: 400 });
  }

  if (!storagePath || typeof storagePath !== "string") {
    return NextResponse.json(
      { error: "storagePath is required" },
      { status: 400 },
    );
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
    return NextResponse.json(
      { error: "Failed to create file record" },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      file: { ...driveFile, url: null },
    },
    { status: 201 },
  );
}

