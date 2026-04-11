"use client";

import { Skeleton } from "@/components/ui/skeleton";

/**
 * Fills the dashboard main panel (sidebar already visible) while auth/projects resolve.
 * Aligns with PageLayout-style pages: top bar + generic body blocks.
 */
export function DashboardMainContentSkeleton() {
  return (
    <div
      className="flex h-full min-h-[60vh] w-full flex-col overflow-hidden bg-[#fbfbfb]"
      role="status"
      aria-busy="true"
      aria-label="Loading"
    >
      <header className="flex h-14 shrink-0 items-center border-b border-[#E4E7EB] bg-white py-2 pl-16 pr-8 lg:pl-8">
        <div className="flex w-full items-center justify-between gap-6">
          <Skeleton className="h-5 w-40 rounded-md" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-md" />
            <Skeleton className="h-8 w-8 rounded-md" />
          </div>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden p-6">
        <div className="flex shrink-0 gap-3">
          <Skeleton className="h-9 w-28 rounded-lg" />
          <Skeleton className="h-9 w-24 rounded-lg" />
          <Skeleton className="h-9 w-32 rounded-lg" />
        </div>
        <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
          <Skeleton className="h-full min-h-[200px] flex-1 rounded-xl" />
          <Skeleton className="hidden h-full min-h-[200px] flex-1 rounded-xl sm:block" />
          <Skeleton className="hidden h-full min-h-[200px] flex-1 rounded-xl md:block" />
        </div>
      </div>
    </div>
  );
}
