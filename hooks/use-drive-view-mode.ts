"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import type { ViewMode } from "@/lib/types/drive.types";

const STORAGE_KEY = "kloudboard-drive-view-mode";

function readStoredViewMode(): ViewMode {
  if (typeof window === "undefined") return "grid";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "list" || raw === "grid") return raw;
  } catch {
    // private mode / quota — ignore
  }
  return "grid";
}

/**
 * Persists list vs grid choice across navigation and browser sessions.
 *
 * Implementation notes: we start with "grid" so SSR + the first client render
 * agree (no hydration warning), then sync to the stored value via a layout
 * effect before the browser paints — so navigating back to the drive page
 * never flashes the wrong mode. A storage listener keeps multiple tabs in sync.
 */
export function usePersistedDriveViewMode(): [
  ViewMode,
  (mode: ViewMode) => void,
] {
  const [viewMode, setViewModeState] = useState<ViewMode>("grid");

  useLayoutEffect(() => {
    const stored = readStoredViewMode();
    setViewModeState((prev) => (prev === stored ? prev : stored));
    // intentionally only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cross-tab sync — if the user toggles in another tab, reflect it here too.
  useEffect(() => {
    const handler = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const v = e.newValue;
      if (v === "list" || v === "grid") setViewModeState(v);
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  const setViewMode = useCallback((mode: ViewMode) => {
    setViewModeState(mode);
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  return [viewMode, setViewMode];
}
