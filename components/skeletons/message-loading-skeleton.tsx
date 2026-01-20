import { Skeleton } from "@/components/ui/skeleton";

export function MessageLoadingSkeleton() {
  return (
    <div className="flex-1 overflow-auto p-6 space-y-6 relative bg-background">
      {[...Array(6)].map((_, i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="h-10 w-10 rounded-full flex-shrink-0" />
          <div className="space-y-2 flex-1 max-w-md">
            <div className="flex gap-2 items-center">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
            <Skeleton className={`h-${12 + (i % 3) * 4} w-full rounded-lg`} />
          </div>
        </div>
      ))}
    </div>
  );
}
