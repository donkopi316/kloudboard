"use client";

import { useCallback, useEffect, useState } from "react";
import type { ViewMode } from "@/lib/types/drive.types";

const STORAGE_KEY = "kloudboard-drive-view-mode";

function readStoredViewMode(): ViewMode | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "list" || raw === "grid") return raw;
  } catch {
    // private mode / quota
  }
  return null;
}

/**
 * Persists list vs grid choice across navigation (e.g. drive → review → drive)
 * and browser sessions. Only changes when the user toggles the toolbar control.
 */
export function usePersistedDriveViewMode(): [
  ViewMode,
  (mode: ViewMode) => void,
] {
  const [viewMode, setViewModeState] = useState<ViewMode>("grid");

  useEffect(() => {
    const stored = readStoredViewMode();
    if (stored) setViewModeState(stored);
  }, []);

  const setViewMode = useCallback((mode: ViewMode) => {
    setViewModeState(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  return [viewMode, setViewMode];
}
