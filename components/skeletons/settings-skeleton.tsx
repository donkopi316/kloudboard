import { Skeleton } from "@/components/ui/skeleton";

export function SettingsSkeleton() {
  return (
    <div className="flex-1 p-8 bg-gray-50/50 min-h-full flex flex-col">
      <div className="w-full space-y-8 flex-1 flex flex-col h-[calc(100vh-8rem)]">
        <div className="flex items-center justify-between flex-shrink-0">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>

        <div className="flex-1 overflow-hidden rounded-xl border border-[#e2e5e9] shadow-sm bg-background flex">
          <div className="w-64 border-r border-[#e2e5e9] bg-gray-50/30 p-4 hidden lg:block">
            <div className="space-y-6">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-3 w-16 ml-2" />
                  <div className="space-y-1">
                    {[...Array(2)].map((_, j) => (
                      <Skeleton key={j} className="h-9 w-full rounded-md" />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-8">
            <div className="w-full space-y-6">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="space-y-4 border-b border-[#e2e5e9] pb-6 last:border-0">
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-4 w-96" />
                  </div>
                  <div className="grid gap-4">
                    <Skeleton className="h-10 w-full max-w-md" />
                    <Skeleton className="h-24 w-full max-w-md" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
