"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type SidebarMode = "expanded" | "mini" | "hidden";

const STORAGE_KEY = "dashboard-sidebar-mode";
/** Legacy boolean key from before tri-state; "1" meant narrow — map to mini */
const LEGACY_STORAGE_KEY = "dashboard-sidebar-collapsed";

interface SidebarContextValue {
  mode: SidebarMode;
  setMode: (mode: SidebarMode) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

const SidebarContext = createContext<SidebarContextValue>({
  mode: "expanded",
  setMode: () => {},
  mobileOpen: false,
  setMobileOpen: () => {},
});

export function isSidebarHidden(mode: SidebarMode): boolean {
  return mode === "hidden";
}

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<SidebarMode>("expanded");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "mini") {
        setModeState("mini");
        return;
      }
      if (stored === "expanded") {
        setModeState("expanded");
        return;
      }
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy === "1") {
        setModeState("mini");
        localStorage.setItem(STORAGE_KEY, "mini");
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const setMode = useCallback((next: SidebarMode) => {
    setModeState(next);
    if (next === "hidden") return;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  return (
    <SidebarContext.Provider value={{ mode, setMode, mobileOpen, setMobileOpen }}>
      {children}
    </SidebarContext.Provider>
  );
}

export const useSidebar = () => useContext(SidebarContext);
