import { Skeleton } from "@/components/ui/skeleton";

// Greeting section skeleton
export function GreetingSkeleton() {
  return (
    <div className="mb-5">
      <Skeleton className="h-8 w-40 mb-2" />
      <Skeleton className="h-4 w-48" />
    </div>
  );
}

// Content overview header skeleton
export function ContentHeaderSkeleton() {
  return (
    <div className="flex items-center justify-between mb-4">
      <Skeleton className="h-5 w-36" />
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-[120px] rounded-md" />
        <Skeleton className="h-9 w-[140px] rounded-md" />
      </div>
    </div>
  );
}

// Stats cards skeleton — matches 4-column grid with label + number + icon
export function StatsCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <Skeleton className="h-3 w-24 mb-3" />
              <Skeleton className="h-7 w-16" />
            </div>
            <Skeleton className="h-12 w-12 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Platforms table skeleton — matches white card with header + platform rows
export function PlatformsTableSkeleton() {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="px-6 py-5 border-b border-gray-100">
        <Skeleton className="h-4 w-36" />
      </div>

      {/* Table */}
      <div className="p-4">
        {/* Column headers */}
        <div className="grid grid-cols-5 gap-4 px-4 py-2">
          <div className="col-span-2">
            <Skeleton className="h-2.5 w-14" />
          </div>
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className="h-2.5 w-10" />
          <Skeleton className="h-2.5 w-14" />
        </div>

        {/* Rows */}
        <div className="space-y-1">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="grid grid-cols-5 gap-4 px-4 py-3 rounded-xl items-center"
            >
              <div className="col-span-2 flex items-center gap-3">
                <div className="relative">
                  <Skeleton className="h-10 w-10 rounded-xl" />
                  <Skeleton className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white" />
                </div>
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
              <Skeleton className="h-4 w-14" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Full page skeleton (combines all sections)
export function DashboardSkeleton() {
  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto p-6">
        <GreetingSkeleton />
        <ContentHeaderSkeleton />
        <StatsCardsSkeleton />
        <PlatformsTableSkeleton />
      </div>
    </div>
  );
}
