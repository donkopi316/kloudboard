import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { getEffectiveFolderShareLevel, levelAllowsUpload } from "@/lib/drive-folder-access";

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

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, fileId } = await context.params;
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const serviceClient = createServiceClient();

    // Check project membership
    const { data: membership } = await serviceClient
      .from("project_members")
      .select("id, permissions")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: project, error: projectError } = await serviceClient
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const isOwner = project.user_id === user.id;
    if (!isOwner && !membership) {
      return NextResponse.json({ error: "Not a project member" }, { status: 403 });
    }

    // Check permissions
    if (!isOwner) {
      const perms = (membership?.permissions as Record<string, boolean> | null) ?? {};
      if (perms.drive_manage_folders !== true) {
        return NextResponse.json({ error: "You do not have permission to duplicate files" }, { status: 403 });
      }
    }

    // Fetch the original file
    const { data: original, error: fetchError } = await serviceClient
      .from("drive_files")
      .select("*")
      .eq("id", fileId)
      .eq("project_id", projectId)
      .single();

    if (fetchError || !original) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    if (!isOwner && original.parent_id != null && String(original.parent_id).length > 0) {
      const cap = await getEffectiveFolderShareLevel(
        serviceClient,
        projectId,
        user.id,
        String(original.parent_id),
      );
      if (!levelAllowsUpload(cap)) {
        return NextResponse.json(
          { error: "Folder share does not allow duplicating files here" },
          { status: 403 },
        );
      }
    }

    // Build the duplicate record
    const now = new Date().toISOString();
    const duplicate: Record<string, unknown> = {
      project_id: projectId,
      parent_id: original.parent_id,
      name: `Copy of ${original.name}`,
      type: original.type,
      mime_type: original.mime_type,
      size: original.size,
      // Share the same storage_path (no physical file copy needed)
      storage_path: original.storage_path,
      uploaded_by: user.id,
      starred: false,
      trashed: false,
      created_at: now,
      updated_at: now,
    };

    // For docs, copy document_content
    if (original.type === "doc" && original.document_content) {
      duplicate.document_content = original.document_content;
    }

    // For folders, don't copy storage_path or size
    if (original.type === "folder") {
      duplicate.storage_path = null;
      duplicate.size = null;
    }

    const { data: newFile, error: insertError } = await serviceClient
      .from("drive_files")
      .insert(duplicate)
      .select()
      .single();

    if (insertError) {
      console.error("[Drive Duplicate] Error:", insertError);
      return NextResponse.json({ error: "Failed to duplicate file" }, { status: 500 });
    }

    return NextResponse.json({ file: newFile }, { status: 201 });
  } catch (error) {
    console.error("[Drive Duplicate] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
