"use client";

import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PageLayout,
  PageNavbar,
  PageContent,
  PageContentNoScroll,
} from "@/components/page-layout";

/** Matches the loading branch inside KanbanBoard so dynamic import + query loading feel continuous. */
export function KanbanBoardShellSkeleton() {
  return (
    <div className="flex flex-col h-full w-full overflow-hidden relative">
      <div className="flex flex-col flex-1 w-full min-w-0 overflow-x-auto overflow-y-hidden">
        <KanbanSkeleton />
      </div>
    </div>
  );
}

export function BoardDashboardSkeleton() {
  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 px-6 pt-5 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-2.5 mb-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-5 w-6 rounded-full" />
        </div>
        <div className="flex gap-3">
          <Skeleton className="w-[260px] h-[130px] rounded-xl" />
          <Skeleton className="w-[260px] h-[130px] rounded-xl" />
          <Skeleton className="w-[140px] h-[130px] rounded-xl" />
        </div>
      </div>
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="shrink-0 px-6 flex items-center gap-4 border-b border-gray-100 h-11">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-12" />
        </div>
        <div className="flex-1 px-6 py-3 space-y-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-start gap-3">
              <Skeleton className="h-7 w-7 rounded-full shrink-0" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export type BoardPageLoadingVariant = "kanban" | "dashboard";

interface BoardPageLoadingShellProps {
  variant?: BoardPageLoadingVariant;
}

export function BoardPageLoadingShell({
  variant = "kanban",
}: BoardPageLoadingShellProps) {
  if (variant === "dashboard") {
    return (
      <PageLayout>
        <PageNavbar title="Board" />
        <PageContent className="px-0 py-0">
          <BoardDashboardSkeleton />
        </PageContent>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar title="Board" />
      <PageContentNoScroll className="px-0">
        <div className="h-full min-w-0">
          <KanbanBoardShellSkeleton />
        </div>
      </PageContentNoScroll>
    </PageLayout>
  );
}
