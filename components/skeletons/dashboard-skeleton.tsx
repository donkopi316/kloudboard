import { Skeleton } from "@/components/ui/skeleton";

// Top-half: chart (left 45%) + KPI cards + platform list (right 55%)
export function TopHalfSkeleton() {
  return (
    <div className="min-h-[380px] flex gap-3">
      {/* Left — Chart area */}
      <div className="w-[45%] shrink-0">
        <div className="h-full bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col">
          {/* Tab bar */}
          <div className="flex items-center justify-between px-5 py-2 border-b border-gray-100">
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-7 w-20 rounded-md" />
              ))}
            </div>
            <Skeleton className="h-7 w-20 rounded-md" />
          </div>
          {/* Chart area */}
          <div className="flex-1 p-5">
            <Skeleton className="h-full w-full rounded-lg min-h-[200px]" />
          </div>
          {/* Legend */}
          <div className="px-5 py-2.5 border-t border-gray-100 flex items-center gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-1.5">
                <Skeleton className="h-2 w-2 rounded-full" />
                <Skeleton className="h-3 w-14" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right — KPI cards + Platform Performance */}
      <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
        {/* KPI cards row */}
        <div className="grid grid-cols-5 gap-2 shrink-0">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 px-3 py-3">
              <div className="flex items-center gap-1.5 mb-1.5">
                <Skeleton className="h-3.5 w-3.5 rounded" />
                <Skeleton className="h-3 w-14" />
              </div>
              <div className="flex items-end justify-between gap-1">
                <Skeleton className="h-6 w-12" />
                <Skeleton className="h-3 w-10" />
              </div>
            </div>
          ))}
        </div>

        {/* Platform Performance list */}
        <div className="flex-1 min-h-0 bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-3.5 w-3.5 rounded" />
              <Skeleton className="h-3.5 w-36" />
            </div>
            <Skeleton className="h-3.5 w-3.5 rounded" />
          </div>
          <div className="flex-1 divide-y divide-gray-100">
            {[1, 2, 3].map((i) => (
              <div key={i} className="px-5 py-3.5 flex items-center gap-4">
                <div className="flex items-center gap-3 w-[180px] shrink-0">
                  <Skeleton className="h-8 w-8 rounded-lg" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-3 w-14" />
                  </div>
                </div>
                <div className="flex-1 grid grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((j) => (
                    <div key={j} className="space-y-1.5">
                      <Skeleton className="h-4 w-12" />
                      <Skeleton className="h-2.5 w-14" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Bottom-half: stat cards (left narrow) + inbox/tasks (right)
export function BottomHalfSkeleton() {
  return (
    <div className="min-h-[340px] flex-1 flex gap-3">
      {/* Left — Stat cards (5 items to match real layout) */}
      <div className="w-[200px] shrink-0 bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col divide-y divide-gray-100">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="px-4 py-3 flex-1 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-1">
              <Skeleton className="h-3.5 w-3.5 rounded" />
              <Skeleton className="h-3 w-16" />
            </div>
            <Skeleton className="h-7 w-10" />
          </div>
        ))}
      </div>

      {/* Right — Inbox + Tasks (grid-cols-2 to match real layout) */}
      <div className="flex-1 min-w-0 grid grid-cols-2 gap-3 min-h-0">
        {/* Inbox */}
        <div className="min-h-0 flex flex-col bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-gray-100 shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className="h-3.5 w-3.5 rounded" />
              <Skeleton className="h-3.5 w-10" />
            </div>
            <Skeleton className="h-4 w-5 rounded-full" />
          </div>
          <div className="flex-1 divide-y divide-gray-100">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="px-4 py-2.5 flex items-start gap-2.5">
                <Skeleton className="h-6 w-6 rounded-lg shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-2.5 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Tasks */}
        <div className="min-h-0 bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-gray-100 shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className="h-3.5 w-3.5 rounded" />
              <Skeleton className="h-3.5 w-16" />
            </div>
            <Skeleton className="h-7 w-7 rounded-lg" />
          </div>
          <div className="flex-1 p-1">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-2.5 px-3 py-2 rounded-lg">
                <Skeleton className="h-4 w-4 rounded shrink-0" />
                <Skeleton className="h-3.5 w-3/4" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Stats cards skeleton (used by DashboardPageClient Suspense fallback)
export function StatsCardsSkeleton() {
  return <TopHalfSkeleton />;
}

// Platforms table skeleton (used by DashboardPageClient Suspense fallback)
export function PlatformsTableSkeleton() {
  return <BottomHalfSkeleton />;
}

// Full page skeleton (combines all sections)
export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-3 min-h-full">
      <TopHalfSkeleton />
      <BottomHalfSkeleton />
    </div>
  );
}
