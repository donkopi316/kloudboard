"use client";

import { useState, useEffect, Suspense } from "react";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

type ViewModule = { default: React.ComponentType } | { PayoutsView: React.ComponentType };

// Lazy-load view components for code splitting and faster initial load
const viewLoaders: Record<string, () => Promise<ViewModule>> = {
  "": () => import("@/app/dashboard/views/HomeView"),
  chat: () => import("@/app/dashboard/views/ChatView"),
  board: () => import("@/app/dashboard/views/BoardView"),
  calendar: () => import("@/app/dashboard/views/CalendarView"),
  drive: () => import("@/app/dashboard/views/DriveView"),
  economy: () => import("@/app/dashboard/views/EconomyView"),
  income: () => import("@/app/dashboard/views/IncomeView"),
  expenses: () => import("@/app/dashboard/views/ExpensesView"),
  "economy/payouts": () => import("@/app/dashboard/views/PayoutsView"),
  "economy/wallet": () => import("@/app/dashboard/views/WalletView"),
  team: () => import("@/app/dashboard/views/TeamView"),
  settings: () => import("@/app/dashboard/views/SettingsView"),
  templates: () => import("@/app/dashboard/views/TemplatesView"),
  memory: () => import("@/app/dashboard/views/MemoryView"),
};

const TAB_KEYS = new Set(Object.keys(viewLoaders));

function TabPanelSkeleton() {
  return (
    <div className="h-full w-full flex items-center justify-center bg-background/50">
      <div className="h-8 w-8 animate-pulse rounded-full bg-muted" />
    </div>
  );
}

interface DashboardTabsProps {
  tabSegments: string[] | undefined;
}

export function DashboardTabs({ tabSegments }: DashboardTabsProps) {
  const pathname = usePathname();
  const router = useRouter();
  const activeTabKey = (tabSegments ?? []).join("/");
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => new Set([activeTabKey]));
  const [loadedViews, setLoadedViews] = useState<Record<string, React.ComponentType>>({});

  // When active tab changes, add it to visited so we keep it mounted
  useEffect(() => {
    if (!TAB_KEYS.has(activeTabKey)) return;
    setVisitedTabs((prev) => {
      if (prev.has(activeTabKey)) return prev;
      const next = new Set(prev);
      next.add(activeTabKey);
      return next;
    });
  }, [activeTabKey]);

  // Load view component for tabs that were visited but not yet loaded
  useEffect(() => {
    const toLoad = Array.from(visitedTabs).filter((key) => !loadedViews[key] && viewLoaders[key]);
    if (toLoad.length === 0) return;

    let cancelled = false;
    toLoad.forEach((key) => {
      viewLoaders[key]()
        .then((mod) => {
          if (cancelled) return;
          const Component =
            "default" in mod && mod.default
              ? mod.default
              : "PayoutsView" in mod && (mod as { PayoutsView: React.ComponentType }).PayoutsView
                ? (mod as { PayoutsView: React.ComponentType }).PayoutsView
                : null;
          if (Component) {
            setLoadedViews((prev) => ({ ...prev, [key]: Component }));
          }
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, [visitedTabs, loadedViews]);

  const visited = Array.from(visitedTabs);
  const isValidTab = TAB_KEYS.has(activeTabKey);

  // Redirect unknown tabs to home
  useEffect(() => {
    if (pathname.startsWith("/dashboard") && pathname !== "/dashboard" && !isValidTab) {
      const segments = pathname.replace(/^\/dashboard\/?/, "").split("/").filter(Boolean);
      if (segments.length > 0 && !TAB_KEYS.has(segments.join("/"))) {
        router.replace("/dashboard");
      }
    }
  }, [pathname, isValidTab, router]);

  if (!isValidTab && activeTabKey !== "") {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <TabPanelSkeleton />
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col min-h-0">
      {visited.map((key) => {
        const ViewComponent = loadedViews[key];
        const isActive = activeTabKey === key;
        return (
          <div
            key={key || "home"}
            className={cn(
              "h-full w-full flex flex-col min-h-0",
              !isActive && "hidden"
            )}
            style={isActive ? undefined : { display: "none" }}
            aria-hidden={!isActive}
          >
            {ViewComponent ? (
              <Suspense fallback={<TabPanelSkeleton />}>
                <ViewComponent />
              </Suspense>
            ) : (
              <TabPanelSkeleton />
            )}
          </div>
        );
      })}
    </div>
  );
}
