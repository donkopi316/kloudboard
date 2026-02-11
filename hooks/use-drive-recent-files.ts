"use client";

import { useState, useCallback, useEffect } from "react";

const STORAGE_KEY_PREFIX = "drive-recent-";
const MAX_RECENT = 10;

export interface RecentFile {
  id: string;
  name: string;
  mime_type?: string;
  opened_at: string;
}

function loadRecent(projectId: string | null): RecentFile[] {
  if (typeof window === "undefined" || !projectId) return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${projectId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecent(projectId: string | null, list: RecentFile[]) {
  if (typeof window === "undefined" || !projectId) return;
  try {
    localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${projectId}`,
      JSON.stringify(list)
    );
  } catch {
    // ignore
  }
}

export function useDriveRecentFiles(projectId: string | null) {
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);

  useEffect(() => {
    setRecentFiles(loadRecent(projectId));
  }, [projectId]);

  const addRecent = useCallback(
    (file: { id: string; name: string; mime_type?: string }) => {
      if (!projectId) return;
      const entry: RecentFile = {
        id: file.id,
        name: file.name,
        mime_type: file.mime_type,
        opened_at: new Date().toISOString(),
      };
      setRecentFiles((prev) => {
        const filtered = prev.filter((f) => f.id !== file.id);
        const next = [entry, ...filtered].slice(0, MAX_RECENT);
        saveRecent(projectId, next);
        return next;
      });
    },
    [projectId]
  );

  return { recentFiles, addRecent };
}
