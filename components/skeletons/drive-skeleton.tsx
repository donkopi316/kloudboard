import { Skeleton } from "@/components/ui/skeleton";

export function DriveSkeleton() {
  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-16 items-center gap-4 border-b px-6">
        <Skeleton className="h-8 w-24" />
        <div className="flex flex-1 items-center justify-end">
          <Skeleton className="h-10 w-80" />
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-64 border-r p-4 space-y-2">
          <div className="space-y-2 mb-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        </aside>

        <main className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b px-6 py-3">
            <Skeleton className="h-8 w-32" />
            <div className="flex gap-2">
              <Skeleton className="h-8 w-8" />
              <Skeleton className="h-8 w-8" />
            </div>
          </div>

          <div className="flex-1 overflow-auto p-6">
            <DriveContentSkeleton />
          </div>
        </main>
      </div>
    </div>
  );
}

// Simpler skeleton for just the content area (used when toolbar/navbar already rendered)
export function DriveContentSkeleton() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 p-4">
      {[...Array(12)].map((_, i) => (
        <div key={i} className="bg-white rounded-xl border border-[#E4E7EB] overflow-hidden">
          <Skeleton className="aspect-square w-full" />
          <div className="p-3 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
