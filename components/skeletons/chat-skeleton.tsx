import { Skeleton } from "@/components/ui/skeleton";

export function ChatSkeleton() {
  return (
    <div className="flex-1 p-8 bg-gray-50/50 min-h-full flex flex-col">
      <div className="w-full space-y-8 flex-1 flex flex-col h-[calc(100vh-8rem)]">
        <div className="flex items-center justify-between flex-shrink-0">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>

        <div className="flex-1 overflow-hidden rounded-xl border shadow-sm bg-background flex">
          <aside className="w-60 border-r flex flex-col bg-gray-50/30">
            <div className="p-4 border-b">
              <Skeleton className="h-9 w-full" />
            </div>
            <div className="flex-1 overflow-auto p-2 space-y-1">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="p-2 rounded-md">
                  <Skeleton className="h-4 w-32 mb-2" />
                </div>
              ))}
            </div>
          </aside>

          <div className="flex-1 flex flex-col bg-background">
            <div className="h-16 border-b px-6 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Skeleton className="h-8 w-8 rounded-full" />
                <Skeleton className="h-6 w-40" />
              </div>
              <Skeleton className="h-8 w-8 rounded-md" />
            </div>

            <div className="flex-1 overflow-auto p-6 space-y-6 relative">
              {[...Array(4)].map((_, i) => (
                <div key={i} className={`flex gap-3 ${i % 2 === 0 ? '' : 'flex-row-reverse'}`}>
                  <Skeleton className="h-10 w-10 rounded-full flex-shrink-0" />
                  <div className={`space-y-2 flex-1 max-w-md ${i % 2 === 0 ? '' : 'items-end flex flex-col'}`}>
                    <div className="flex gap-2 items-center">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-3 w-12" />
                    </div>
                    <Skeleton className="h-16 w-full rounded-2xl" />
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4">
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
