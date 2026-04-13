import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { B2_BUCKETS, deleteMultipleFromB2, isB2Configured } from "@/lib/b2/client";
import { deleteDriveFile } from "@/lib/drive-storage";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

async function getCurrentUser(request: NextRequest): Promise<{ id: string } | null> {
  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const { data: { user }, error } = await supabaseClient.auth.getUser(token);
      if (!error && user) return user;
    } catch {
      // fall through to cookie auth
    }
  }

  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

/**
 * DELETE /api/projects/[projectId]/drive/files/trash
 * Permanently deletes all trashed files for the project.
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const serviceClient = createServiceClient();

    // Check project membership
    const { data: project } = await serviceClient
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const isOwner = project.user_id === user.id;

    if (!isOwner) {
      const { data: membership } = await serviceClient
        .from("project_members")
        .select("id, permissions")
        .eq("project_id", projectId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!membership) {
        return NextResponse.json({ error: "Not a project member" }, { status: 403 });
      }

      const permissions = membership.permissions as Record<string, boolean> | null;
      if (!permissions?.drive_delete_files) {
        return NextResponse.json(
          { error: "You do not have permission to delete drive files" },
          { status: 403 },
        );
      }
    }

    // Fetch all trashed files (non-folders with storage paths for cleanup)
    const { data: trashedFiles, error: fetchError } = await serviceClient
      .from("drive_files")
      .select("id, storage_path, type")
      .eq("project_id", projectId)
      .eq("trashed", true);

    if (fetchError) {
      console.error("[Empty Trash] Error fetching trashed files:", fetchError);
      return NextResponse.json({ error: "Failed to fetch trashed files" }, { status: 500 });
    }

    if (!trashedFiles || trashedFiles.length === 0) {
      return new NextResponse(null, { status: 204 });
    }

    // Delete storage for files that have a storage_path
    const storagePaths = trashedFiles
      .filter((f) => f.storage_path && f.type !== "folder")
      .map((f) => f.storage_path as string);

    if (storagePaths.length > 0) {
      // Delete from B2 if configured
      if (isB2Configured()) {
        try {
          await deleteMultipleFromB2(B2_BUCKETS.DRIVE_FILES, storagePaths);
        } catch (err) {
          console.error("[Empty Trash] B2 deletion error (continuing):", err);
        }
      }

      // Delete from local storage
      for (const sp of storagePaths) {
        try {
          await deleteDriveFile(sp);
        } catch (err) {
          console.error("[Empty Trash] Local file deletion error (continuing):", err);
        }
      }
    }

    // Hard-delete all trashed rows from the database
    const trashedIds = trashedFiles.map((f) => f.id);
    const { error: deleteError } = await serviceClient
      .from("drive_files")
      .delete()
      .eq("project_id", projectId)
      .in("id", trashedIds);

    if (deleteError) {
      console.error("[Empty Trash] Error deleting rows:", deleteError);
      return NextResponse.json({ error: "Failed to empty trash" }, { status: 500 });
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("[Empty Trash] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
