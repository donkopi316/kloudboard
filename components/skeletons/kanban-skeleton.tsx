import { Skeleton } from "@/components/ui/skeleton";

export function KanbanSkeleton() {
  return (
    <div className="flex-1 p-8 bg-gray-50/50 min-h-full flex flex-col">
      <div className="w-full flex-1 flex flex-col">
        <div className="flex-1 min-h-0 relative">
          <div className="flex h-full gap-5 overflow-x-auto pb-4">
            {[...Array(5)].map((_, i) => (
              <div
                key={i}
                className="flex flex-col w-80 flex-shrink-0 bg-white rounded-[12px] shadow-[0_2px_8px_rgba(0,0,0,0.06)] border border-[#f0f1f3] overflow-hidden"
              >
                <div className="px-3 py-3 border-b border-[#f0f1f3] bg-gray-100">
                  <div className="flex items-center justify-between gap-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-3 w-12" />
                  </div>
                </div>

                <div className="flex-1 p-3 space-y-3 bg-gray-50/50">
                  {[...Array(i === 0 ? 4 : i === 1 ? 3 : i === 2 ? 2 : i === 3 ? 3 : 1)].map((_, cardIndex) => (
                    <div
                      key={cardIndex}
                      className="bg-white rounded-lg shadow-sm border border-[#f0f1f3] overflow-hidden"
                    >
                      {cardIndex === 0 && i < 2 ? (
                        <>
                          <Skeleton className="h-32 w-full rounded-none" />
                          <div className="p-3 space-y-2">
                            <Skeleton className="h-4 w-3/4" />
                            <div className="flex items-center gap-2">
                              <Skeleton className="h-3 w-16" />
                              <Skeleton className="h-3 w-12 ml-auto" />
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="p-3 space-y-2">
                          <Skeleton className="h-4 w-3/4" />
                          <Skeleton className="h-3 w-full" />
                          <div className="flex items-center gap-2 pt-1">
                            <Skeleton className="h-3 w-16" />
                            <Skeleton className="h-3 w-12 ml-auto" />
                          </div>
                        </div>
                      )}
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
