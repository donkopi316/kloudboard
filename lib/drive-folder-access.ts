import type { SupabaseClient } from "@supabase/supabase-js";

export type DriveFolderPermissionLevel = "view" | "edit" | "upload" | "delete" | "manage";

const LEVEL_ORDER: Record<DriveFolderPermissionLevel, number> = {
  view: 0,
  edit: 1,
  upload: 2,
  delete: 3,
  manage: 4,
};

function parseLevel(raw: string | null | undefined): DriveFolderPermissionLevel {
  const v = (raw || "view").toLowerCase();
  if (v === "manage" || v === "delete" || v === "upload" || v === "edit" || v === "view") {
    return v;
  }
  return "view";
}

async function selectFolderPermissionRow(
  serviceClient: SupabaseClient,
  projectId: string,
  userId: string,
  folderNodeId: string,
): Promise<{ permission_level: string; inherit_to_children: boolean | null } | null> {
  const { data: userRow } = await serviceClient
    .from("drive_folder_permissions")
    .select("permission_level, inherit_to_children")
    .eq("folder_id", folderNodeId)
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  if (userRow) return userRow;

  const { data: globalRow } = await serviceClient
    .from("drive_folder_permissions")
    .select("permission_level, inherit_to_children")
    .eq("folder_id", folderNodeId)
    .eq("project_id", projectId)
    .is("user_id", null)
    .maybeSingle();

  return globalRow ?? null;
}

/**
 * Effective folder share level for `folderId` when the user is not the folder uploader.
 * `null` means no share-based cap (own folder tree or no matching permission row).
 * Mirrors `userHasInheritedFolderAccess` inheritance rules.
 */
export async function getEffectiveFolderShareLevel(
  serviceClient: SupabaseClient,
  projectId: string,
  userId: string,
  folderId: string,
): Promise<DriveFolderPermissionLevel | null> {
  const { data: folderRow } = await serviceClient
    .from("drive_files")
    .select("id, uploaded_by")
    .eq("id", folderId)
    .eq("project_id", projectId)
    .eq("type", "folder")
    .maybeSingle();

  if (!folderRow) return null;
  if (folderRow.uploaded_by === userId) return null;

  let currentId: string | null = folderId;
  while (currentId) {
    const permRow = await selectFolderPermissionRow(serviceClient, projectId, userId, currentId);
    if (permRow) {
      const level = parseLevel(permRow.permission_level);
      if (currentId === folderId) return level;
      if (permRow.inherit_to_children !== false) return level;
    }

    const { data: walk }: { data: { parent_id: string | null } | null } = await serviceClient
      .from("drive_files")
      .select("parent_id")
      .eq("id", currentId)
      .eq("project_id", projectId)
      .maybeSingle();

    const next: string | null | undefined = walk?.parent_id;
    currentId = typeof next === "string" && next.length > 0 ? next : null;
  }

  return null;
}

/** `null` = no folder-share restriction (use project permissions only). */
export function levelAllowsEdit(level: DriveFolderPermissionLevel | null): boolean {
  if (level === null) return true;
  return LEVEL_ORDER[level] >= LEVEL_ORDER.edit;
}

export function levelAllowsUpload(level: DriveFolderPermissionLevel | null): boolean {
  if (level === null) return true;
  return LEVEL_ORDER[level] >= LEVEL_ORDER.upload;
}

export function levelAllowsDelete(level: DriveFolderPermissionLevel | null): boolean {
  if (level === null) return true;
  return LEVEL_ORDER[level] >= LEVEL_ORDER.delete;
}

export function levelAllowsManage(level: DriveFolderPermissionLevel | null): boolean {
  if (level === null) return true;
  return level === "manage";
}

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
    const permRow = await selectFolderPermissionRow(serviceClient, projectId, userId, currentId);
    if (permRow) {
      if (currentId === folderId) return true;
      if (permRow.inherit_to_children !== false) return true;
    }

    const { data: walk }: { data: { parent_id: string | null } | null } = await serviceClient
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
