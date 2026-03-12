import { Skeleton } from "@/components/ui/skeleton";

export default function BoardLoading() {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-[#fbfbfb]">
      <header className="shrink-0 h-10 px-8 bg-white flex items-center border-b border-[#E4E7EB]">
        <div className="flex items-center justify-between gap-6 w-full">
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-24 rounded" />
            <Skeleton className="h-8 w-36 rounded-md" />
          </div>
          <Skeleton className="h-9 w-24 rounded-md" />
        </div>
      </header>
      <div className="flex-1 overflow-hidden p-4">
        <div className="flex gap-4 h-full">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="w-72 shrink-0 rounded-lg border bg-gray-50/50 p-3">
              <Skeleton className="h-6 w-32 mb-3 rounded" />
              <div className="space-y-2">
                {[...Array(3)].map((_, j) => (
                  <Skeleton key={j} className="h-20 w-full rounded-lg" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
