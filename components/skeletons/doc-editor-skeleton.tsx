import { Skeleton } from "@/components/ui/skeleton";

export function DocEditorSkeleton() {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-white">
      {/* Header bar */}
      <header className="flex-shrink-0 h-12 px-3 bg-white flex items-center border-b border-[#E4E7EB]">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-6 w-44" />
          <div className="text-gray-200 select-none">&middot;</div>
          <Skeleton className="h-3 w-16" />
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Skeleton className="h-8 w-[72px] rounded-lg" />
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-8 w-8 rounded-lg" />
        </div>
      </header>

      {/* Toolbar */}
      <div className="flex-shrink-0 bg-[#f8f9fa] px-3 py-1.5 border-b border-[#E4E7EB]">
        <div className="bg-white/80 rounded-full px-2.5 py-1 flex items-center gap-1">
          <Skeleton className="h-7 w-7 rounded-full" />
          <Skeleton className="h-7 w-7 rounded-full" />
          <div className="h-4 w-px bg-gray-200/50 mx-0.5" />
          <Skeleton className="h-7 w-20 rounded-full" />
          <div className="h-4 w-px bg-gray-200/50 mx-0.5" />
          <Skeleton className="h-7 w-16 rounded-full" />
          <div className="h-4 w-px bg-gray-200/50 mx-0.5" />
          <Skeleton className="h-7 w-16 rounded-full" />
          <div className="h-4 w-px bg-gray-200/50 mx-0.5" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-7 w-7 rounded-full" />
          ))}
        </div>
      </div>

      {/* Editor canvas area */}
      <div className="flex-1 overflow-hidden bg-[#f8f9fa]">
        <div className="h-full flex min-h-0">
          {/* Tabs skeleton in left gutter */}
          <div className="shrink-0 pt-4 pl-2 w-56">
            <div className="flex items-center justify-between px-2 pb-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-7 rounded-full" />
            </div>
            <div className="space-y-1">
              <Skeleton className="h-8 w-full rounded-full" />
              <Skeleton className="h-8 w-full rounded-full opacity-50" />
            </div>
          </div>

          {/* Document page */}
          <div className="flex-1 py-12 px-4">
            <div className="max-w-[816px] mx-auto bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.03),0_1px_4px_rgba(0,0,0,0.04)] rounded-t-lg px-[96px] py-[72px] min-h-full">
              <Skeleton className="h-7 w-2/5 mb-10" />

              <div className="space-y-3 mb-8">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>

              <div className="space-y-3 mb-8">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/5" />
              </div>

              <div className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
