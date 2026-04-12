"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiFetch } from "@/lib/api-client";
import type { DriveFile, DriveFolderPermissionLevel } from "@/lib/types/drive.types";

export const DRIVE_FILES_KEY = "driveFiles";

export interface DriveFilesResult {
  files: DriveFile[];
  folderSharePermission: DriveFolderPermissionLevel | null;
}

function mapRawFile(file: any): DriveFile {
  return {
    ...file,
    mimeType: file.mime_type,
    modifiedAt: new Date(file.updated_at),
    modifiedBy: "You",
    owner: "You",
    shared: file.shared === true,
  };
}

const VALID_LEVELS: DriveFolderPermissionLevel[] = [
  "view",
  "edit",
  "upload",
  "delete",
  "manage",
];

async function fetchDriveFiles(
  projectId: string,
  params?: Record<string, string>,
): Promise<DriveFilesResult> {
  const qs = new URLSearchParams(params);
  const url = `/api/projects/${projectId}/drive/files?${qs.toString()}`;
  const response = await apiFetch(url);

  if (!response.ok) {
    // Don't cache empty results for auth failures — throw so React Query retries
    const text = await response.text().catch(() => "");
    throw new Error(`Drive files fetch failed: ${response.status} ${text}`);
  }

  const data = await response.json();
  const files = (data.files || []).map(mapRawFile);
  const fp = data.folderSharePermission as string | null | undefined;
  const folderSharePermission =
    fp && VALID_LEVELS.includes(fp as DriveFolderPermissionLevel)
      ? (fp as DriveFolderPermissionLevel)
      : null;

  return { files, folderSharePermission };
}

/** React Query hook for root drive files (default section, no folder). */
export function useDriveFiles(projectId: string | null | undefined) {
  return useQuery({
    queryKey: [DRIVE_FILES_KEY, projectId],
    queryFn: () => fetchDriveFiles(projectId!),
    enabled: Boolean(projectId),
  });
}

export function useInvalidateDriveFiles() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId?: string) => {
      const queryKey = projectId
        ? [DRIVE_FILES_KEY, projectId]
        : [DRIVE_FILES_KEY];
      return queryClient.invalidateQueries({ queryKey });
    },
    [queryClient],
  );
}
