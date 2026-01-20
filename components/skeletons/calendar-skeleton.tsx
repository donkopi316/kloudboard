import { Skeleton } from "@/components/ui/skeleton";

export function CalendarSkeleton() {
  return (
    <div className="flex-1 p-8 bg-gray-50/50 flex flex-col min-h-full relative">
      <div className="w-full space-y-6 flex-1 flex flex-col">
        {}
        <div className="flex items-center justify-between flex-shrink-0">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>

        <div className="flex-1 bg-white rounded-[20px] shadow-[0_2px_8px_rgba(0,0,0,0.08)] p-6">
          <div className="flex items-center justify-between mb-6">
            <Skeleton className="h-8 w-40" />
            <div className="flex gap-2">
              <Skeleton className="h-8 w-8" />
              <Skeleton className="h-8 w-8" />
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 mb-2">
            {[...Array(7)].map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {[...Array(35)].map((_, i) => (
              <div key={i} className="aspect-square border rounded-lg p-2">
                <Skeleton className="h-6 w-6 mb-2" />
                {i % 3 === 0 && <Skeleton className="h-2 w-full" />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
