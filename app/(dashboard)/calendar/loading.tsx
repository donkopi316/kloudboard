import { Skeleton } from "@/components/ui/skeleton";

export default function CalendarLoading() {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-[#fbfbfb]">
      {/* Thin navbar placeholder */}
      <div className="shrink-0 h-10 px-8 flex items-center border-b border-[#E4E7EB] bg-white">
        <Skeleton className="h-3.5 w-20" />
      </div>

      {/* Calendar content skeleton */}
      <div className="flex-1 p-6 overflow-hidden">
        <div className="h-full bg-white rounded-[20px] shadow-[0_1px_4px_rgba(0,0,0,0.06)] p-6 flex flex-col">
          {/* Month header + nav arrows */}
          <div className="flex items-center justify-between mb-5">
            <Skeleton className="h-6 w-36" />
            <div className="flex gap-2">
              <Skeleton className="h-7 w-7 rounded-md" />
              <Skeleton className="h-7 w-7 rounded-md" />
            </div>
          </div>

          {/* Day-of-week headers */}
          <div className="grid grid-cols-7 gap-px mb-1">
            {[...Array(7)].map((_, i) => (
              <div key={i} className="flex justify-center py-2">
                <Skeleton className="h-3 w-8" />
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="flex-1 grid grid-cols-7 grid-rows-5 gap-px">
            {[...Array(35)].map((_, i) => (
              <div key={i} className="border border-gray-100 rounded-md p-2">
                <Skeleton className="h-4 w-4 rounded-sm" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
