import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-[#fbfbfb]">
      <header className="shrink-0 h-10 px-8 bg-white flex items-center border-b border-[#E4E7EB]">
        <div className="flex items-center justify-between gap-6 w-full">
          <Skeleton className="h-4 w-32" />
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded" />
            <Skeleton className="h-8 w-8 rounded" />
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
    </div>
  );
}
