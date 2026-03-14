import { Skeleton } from "@/components/ui/skeleton";

/**
 * Streamed immediately by Next.js while the dashboard layout and server data load.
 * Mirrors the real layout (sidebar + main) so the transition feels instant.
 */
export default function DashboardLoading() {
  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[#f4f4f6] pt-2 pr-2 pb-2">
      {/* Sidebar skeleton */}
      <aside className="w-56 shrink-0 rounded-2xl bg-white shadow-lg border border-gray-100/80 flex flex-col overflow-hidden ml-2">
        <div className="p-3 border-b border-gray-100 space-y-2">
          <Skeleton className="h-8 w-32 rounded-md" />
          <Skeleton className="h-9 w-full rounded-md" />
        </div>
        <div className="flex-1 p-2 space-y-1">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-8 w-full rounded-md" />
          ))}
        </div>
        <div className="p-3 border-t border-gray-100 flex items-center gap-3">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-4 flex-1 rounded" />
        </div>
      </aside>
      {/* Main content skeleton */}
      <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden rounded-2xl shadow-lg ml-2 bg-white">
        <header className="shrink-0 h-14 px-6 flex items-center border-b border-[#E4E7EB]">
          <div className="flex items-center justify-between gap-6 w-full">
            <Skeleton className="h-5 w-40 rounded" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-8 rounded-md" />
              <Skeleton className="h-8 w-8 rounded-md" />
            </div>
          </div>
        </header>
        <div className="flex-1 overflow-hidden p-6 flex flex-col gap-4">
          <div className="flex gap-4">
            <Skeleton className="h-20 flex-1 rounded-xl" />
            <Skeleton className="h-20 flex-1 rounded-xl" />
            <Skeleton className="h-20 flex-1 rounded-xl" />
          </div>
          <Skeleton className="h-64 flex-1 rounded-xl" />
          <div className="flex gap-4">
            <Skeleton className="h-32 flex-1 rounded-xl" />
            <Skeleton className="h-32 flex-1 rounded-xl" />
          </div>
        </div>
      </main>
    </div>
  );
}
