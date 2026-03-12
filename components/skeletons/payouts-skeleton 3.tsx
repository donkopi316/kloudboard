import { Skeleton } from "@/components/ui/skeleton";

// Skeleton for the payouts content (used inside UpcomingPayouts component)
export function PayoutsContentSkeleton() {
  return (
    <div className="space-y-6">
      {/* Summary Card */}
      <div className="bg-card border border-border/50 rounded-lg overflow-hidden">
        <div className="p-8">
          <div className="flex items-end justify-between mb-6">
            <div>
              <Skeleton className="h-3 w-24 mb-2" />
              <Skeleton className="h-10 w-32" />
            </div>
            <div className="flex gap-8 text-right">
              <div>
                <Skeleton className="h-2.5 w-14 mb-1" />
                <Skeleton className="h-5 w-8" />
              </div>
              <div>
                <Skeleton className="h-2.5 w-14 mb-1" />
                <Skeleton className="h-5 w-6" />
              </div>
            </div>
          </div>
          <div className="pt-4 border-t border-border/30 flex items-center justify-between">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-2.5 w-28" />
          </div>
        </div>
      </div>

      {/* Payouts List */}
      <div className="bg-card border border-border/50 rounded-lg">
        <div className="p-5">
          <div className="flex items-center justify-between mb-4">
            <Skeleton className="h-3 w-28" />
            <div className="flex items-center gap-1">
              <Skeleton className="h-7 w-24 rounded" />
              <Skeleton className="h-7 w-7 rounded" />
            </div>
          </div>
          <div className="space-y-1">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex items-center justify-between py-3 px-3 -mx-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <div>
                    <Skeleton className="h-4 w-28 mb-1" />
                    <Skeleton className="h-2.5 w-16" />
                  </div>
                </div>
                <div className="text-right">
                  <Skeleton className="h-4 w-16 mb-1" />
                  <Skeleton className="h-2.5 w-12 ml-auto" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Full page skeleton (includes the max-w wrapper)
export function PayoutsSkeleton() {
  return (
    <div className="max-w-3xl mx-auto">
      <PayoutsContentSkeleton />
    </div>
  );
}
