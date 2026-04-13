import { Skeleton } from "@/components/ui/skeleton";

export function ChatSkeleton() {
  return (
    <div className="h-full w-full overflow-hidden">
      <div className="flex h-full min-h-0 w-full bg-white overflow-hidden">
        {/* Sidebar — matches RoomSidebar: w-[340px], p-3 pr-0, inner rounded card */}
        <aside className="w-[340px] h-full flex-shrink-0 p-3 pr-0 bg-white hidden lg:block">
          <div className="h-full min-h-0 flex flex-col bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
            {/* Search input — px-3 pt-3 pb-3, h-9 */}
            <div className="px-3 pt-3 pb-3">
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>

            {/* Catch-up button — px-3 pb-1 */}
            <div className="px-3 pb-1">
              <div className="flex items-center gap-3 py-2 px-3">
                <Skeleton className="h-4 w-4 rounded" />
                <Skeleton className="h-3.5 w-16" />
              </div>
            </div>

            {/* Channel list */}
            <div className="flex-1 overflow-hidden px-3 pb-4">
              {/* Channels section label */}
              <div className="px-2 py-1.5 mt-1">
                <Skeleton className="h-2.5 w-16" />
              </div>
              {/* Channel items — Hash icon + name + preview */}
              <div className="space-y-px">
                {[...Array(4)].map((_, i) => (
                  <div key={`ch-${i}`} className="flex items-center gap-3 py-2 px-2">
                    <Skeleton className="h-4 w-4 rounded" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <Skeleton className="h-3.5 w-24" />
                      <Skeleton className="h-3 w-full" />
                    </div>
                  </div>
                ))}
              </div>

              {/* Direct Messages section label */}
              <div className="px-2 py-1.5 mt-4">
                <Skeleton className="h-2.5 w-28" />
              </div>
              {/* DM items — Avatar + name + preview */}
              <div className="space-y-px">
                {[...Array(3)].map((_, i) => (
                  <div key={`dm-${i}`} className="flex items-center gap-3 py-2 px-2">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <Skeleton className="h-3.5 w-20" />
                      <Skeleton className="h-3 w-full" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Main content — matches RoomView: flex-1, flex col */}
        <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
          {/* Header — h-14, px-6, border-b */}
          <div className="h-14 bg-white px-6 flex items-center justify-between border-b border-[#E4E7EB] shrink-0">
            <div className="flex items-center gap-3">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-5 w-32" />
            </div>
            <Skeleton className="h-8 w-8 rounded-lg" />
          </div>

          {/* Messages area — px-5 py-4 */}
          <div className="flex-1 overflow-hidden px-5 py-4">
            <div className="space-y-5">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="h-9 w-9 rounded-full flex-shrink-0" />
                  <div className="space-y-2 flex-1">
                    <div className="flex gap-2 items-center">
                      <Skeleton className="h-3.5 w-20" />
                      <Skeleton className="h-3 w-10" />
                    </div>
                    <Skeleton
                      className="w-full rounded-lg"
                      style={{ height: i % 3 === 0 ? 48 : i % 3 === 1 ? 20 : 36 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Composer — px-4 pb-4 pt-2 */}
          <div className="px-4 pb-4 pt-2 shrink-0">
            <Skeleton className="h-[44px] w-full rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
