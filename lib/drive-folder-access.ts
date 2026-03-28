import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Whether the user may treat `folderId` as an accessible folder (e.g. list its children)
 * via ownership, a direct permission row on that folder, or a row on an ancestor with
 * inherit_to_children (default true in DB).
 */
export async function userHasInheritedFolderAccess(
  serviceClient: SupabaseClient,
  projectId: string,
  userId: string,
  folderId: string,
): Promise<boolean> {
  const { data: folderRow } = await serviceClient
    .from("drive_files")
    .select("id, uploaded_by")
    .eq("id", folderId)
    .eq("project_id", projectId)
    .eq("type", "folder")
    .maybeSingle();

  if (!folderRow) return false;
  if (folderRow.uploaded_by === userId) return true;

  let currentId: string | null = folderId;
  while (currentId) {
    const { data: permRows } = await serviceClient
      .from("drive_folder_permissions")
      .select("id, inherit_to_children")
      .eq("folder_id", currentId)
      .eq("project_id", projectId)
      .or(`user_id.eq.${userId},user_id.is.null`)
      .limit(1);

    const permRow = permRows?.[0];
    if (permRow) {
      if (currentId === folderId) return true;
      if (permRow.inherit_to_children !== false) return true;
    }

    const { data: walk }: { data: { parent_id: string | null } | null } =
      await serviceClient
        .from("drive_files")
        .select("parent_id")
        .eq("id", currentId)
        .eq("project_id", projectId)
        .maybeSingle();

    const next: string | null | undefined = walk?.parent_id;
    currentId = typeof next === "string" && next.length > 0 ? next : null;
  }

  return false;
}
