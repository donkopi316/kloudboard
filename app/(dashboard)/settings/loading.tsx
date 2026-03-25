import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-[#fbfbfb]">
      <header className="shrink-0 h-10 px-8 bg-white flex items-center border-b border-[#E4E7EB]">
        <Skeleton className="h-4 w-20 rounded" />
      </header>
      <div className="flex-1 overflow-hidden flex">
        <aside className="w-56 shrink-0 border-r border-gray-200/50 p-4 space-y-1.5">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))}
        </aside>
        <div className="flex-1 overflow-auto p-8 space-y-6">
          <Skeleton className="h-6 w-32 rounded" />
          <div className="space-y-4">
            <div>
              <Skeleton className="h-3.5 w-20 mb-2 rounded" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
            <div>
              <Skeleton className="h-3.5 w-28 mb-2 rounded" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
            <div>
              <Skeleton className="h-3.5 w-24 mb-2 rounded" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
