import { Skeleton } from "@/components/ui/skeleton";

export function TeamSkeleton() {
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Summary Card */}
      <div className="bg-card border border-gray-200 rounded-xl overflow-hidden">
        <div className="p-8">
          <div className="flex items-end justify-between mb-6">
            <div>
              <Skeleton className="h-3 w-16 mb-2" />
              <Skeleton className="h-10 w-8" />
            </div>
            <div className="flex gap-8 text-right">
              <div>
                <Skeleton className="h-2.5 w-16 mb-1" />
                <Skeleton className="h-5 w-4" />
              </div>
              <div>
                <Skeleton className="h-2.5 w-14 mb-1" />
                <Skeleton className="h-5 w-4" />
              </div>
            </div>
          </div>
          <div className="pt-4 border-t border-border/30">
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      </div>

      {/* Members List */}
      <div className="bg-card border border-gray-200 rounded-xl">
        <div className="p-5">
          <div className="flex items-center justify-between mb-4">
            <Skeleton className="h-3 w-16" />
          </div>
          <div className="space-y-1">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex items-center justify-between py-3 px-3 -mx-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div>
                    <Skeleton className="h-4 w-24 mb-1" />
                    <Skeleton className="h-2.5 w-32" />
                  </div>
                </div>
                <Skeleton className="h-8 w-8 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Pending Invitations */}
      <div className="bg-card border border-gray-200 rounded-xl">
        <div className="p-5">
          <div className="flex items-center justify-between mb-4">
            <Skeleton className="h-3 w-32" />
          </div>
          <div className="space-y-1">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="flex items-center justify-between py-3 px-3 -mx-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div>
                    <Skeleton className="h-4 w-36 mb-1" />
                    <Skeleton className="h-2.5 w-24" />
                  </div>
                </div>
                <Skeleton className="h-7 w-14" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
