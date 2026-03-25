import { Skeleton } from "@/components/ui/skeleton";

export default function PayoutsLoading() {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-[#fbfbfb]">
      <header className="shrink-0 h-10 px-8 bg-white flex items-center border-b border-[#E4E7EB]">
        <div className="flex items-center justify-between gap-6 w-full">
          <Skeleton className="h-4 w-28" />
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded" />
            <Skeleton className="h-8 w-8 rounded" />
          </div>
        </div>
      </header>
      <div className="flex-1 overflow-auto p-6">
        <div className="bg-card border border-border/50 rounded-lg overflow-hidden mb-6">
          <div className="p-8">
            <div className="flex items-end justify-between mb-6">
              <div>
                <Skeleton className="h-3 w-24 mb-2 rounded" />
                <Skeleton className="h-10 w-32 rounded" />
              </div>
              <div className="flex gap-8">
                <div>
                  <Skeleton className="h-2.5 w-14 mb-1 rounded" />
                  <Skeleton className="h-5 w-8 rounded" />
                </div>
                <div>
                  <Skeleton className="h-2.5 w-14 mb-1 rounded" />
                  <Skeleton className="h-5 w-6 rounded" />
                </div>
              </div>
            </div>
            <div className="pt-4 border-t border-border/30 flex items-center justify-between">
              <Skeleton className="h-2.5 w-20 rounded" />
              <Skeleton className="h-2.5 w-28 rounded" />
            </div>
          </div>
        </div>
        <div className="bg-card border border-border/50 rounded-lg">
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <Skeleton className="h-3 w-28 rounded" />
              <div className="flex gap-1">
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
                      <Skeleton className="h-4 w-28 mb-1 rounded" />
                      <Skeleton className="h-2.5 w-16 rounded" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-16 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
