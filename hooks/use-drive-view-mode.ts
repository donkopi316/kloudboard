"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { ViewMode } from "@/lib/types/drive.types";

const STORAGE_KEY = "kloudboard-drive-view-mode";

function getSnapshot(): ViewMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "list" || raw === "grid") return raw;
  } catch {
    // private mode / quota
  }
  return "grid";
}

function getServerSnapshot(): ViewMode {
  return "grid";
}

const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * Persists list vs grid choice across navigation (e.g. drive → review → drive)
 * and browser sessions. Only changes when the user toggles the toolbar control.
 */
export function usePersistedDriveViewMode(): [
  ViewMode,
  (mode: ViewMode) => void,
] {
  const viewMode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setViewMode = useCallback((mode: ViewMode) => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore
    }
    listeners.forEach((cb) => cb());
  }, []);

  return [viewMode, setViewMode];
}
