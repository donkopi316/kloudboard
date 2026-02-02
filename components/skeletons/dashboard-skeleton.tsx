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

// Stats cards skeleton
export function StatsCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
      {[...Array(3)].map((_, i) => (
        <div key={i} className="bg-card rounded-xl p-6 shadow-sm border border-gray-200">
          <div className="flex flex-col h-full justify-between">
            <div className="space-y-2">
              <Skeleton className="h-10 w-32" />
              <Skeleton className="h-4 w-24" />
            </div>
            <div className="mt-8 space-y-1.5">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="h-6 w-20" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// Platforms table skeleton
export function PlatformsTableSkeleton() {
  return (
    <>
      <div className="mb-3">
        <Skeleton className="h-5 w-44" />
      </div>
      <div className="overflow-hidden">
        <div className="grid grid-cols-5 gap-4 px-4 py-3 bg-transparent">
          <div className="col-span-2">
            <Skeleton className="h-2.5 w-16" />
          </div>
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className="h-2.5 w-12" />
          <Skeleton className="h-2.5 w-14" />
        </div>
        {[...Array(4)].map((_, i) => (
          <div
            key={i}
            className="grid grid-cols-5 gap-4 px-4 py-3 items-center"
          >
            <div className="col-span-2 flex items-center gap-4">
              <div className="relative">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <Skeleton className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full" />
              </div>
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-14" />
          </div>
        ))}
      </div>
    </>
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
