"use client";

import { useState, useCallback, useEffect } from "react";
import {
  getRecentFiles,
  addRecentFile,
  type RecentFileItem,
} from "@/lib/drive-recent";

export function useDriveRecent(projectId: string | undefined) {
  const [recentFiles, setRecentFiles] = useState<RecentFileItem[]>([]);

  useEffect(() => {
    if (!projectId) {
      setRecentFiles([]);
      return;
    }
    setRecentFiles(getRecentFiles(projectId));
  }, [projectId]);

  const addToRecent = useCallback(
    (file: { id: string; name: string; mime_type?: string }) => {
      if (!projectId) return;
      const updated = addRecentFile(projectId, file);
      setRecentFiles(updated);
    },
    [projectId]
  );

  return { recentFiles, addToRecent };
}
