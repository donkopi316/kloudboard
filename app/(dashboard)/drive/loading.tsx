import { Skeleton } from "@/components/ui/skeleton";

export default function DriveLoading() {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-[#fbfbfb]">
      <header className="shrink-0 h-10 px-8 bg-white flex items-center border-b border-[#E4E7EB]">
        <div className="flex items-center justify-between gap-6 w-full">
          <Skeleton className="h-4 w-20 rounded" />
          <Skeleton className="h-9 w-24 rounded-md" />
        </div>
      </header>
      <div className="flex-1 flex overflow-hidden">
        <aside className="w-52 shrink-0 border-r border-gray-200/50 p-4 space-y-2">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-lg" />
          ))}
        </aside>
        <div className="flex-1 overflow-auto p-6">
          <div className="flex items-center gap-2 mb-4">
            <Skeleton className="h-4 w-4 rounded" />
            <Skeleton className="h-4 w-32 rounded" />
          </div>
          <div className="grid grid-cols-4 gap-4">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <Skeleton className="h-14 w-14 rounded-lg" />
                <Skeleton className="h-3 w-20 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
