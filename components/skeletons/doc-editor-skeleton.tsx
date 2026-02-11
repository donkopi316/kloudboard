import { Skeleton } from "@/components/ui/skeleton";
import { PageLayout, PageNavbar } from "@/components/page-layout";

export function DocEditorSkeleton() {
  return (
    <PageLayout>
      <PageNavbar
        title={
          <span className="flex items-center gap-2">
            <Skeleton className="h-3.5 w-10" />
            <span className="text-muted-foreground/50">/</span>
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3 w-12" />
          </span>
        }
        actions={
          <div className="flex items-center gap-1">
            <Skeleton className="h-7 w-16 rounded-md" />
            <Skeleton className="h-7 w-7 rounded-md" />
          </div>
        }
      />

      {/* Toolbar */}
      <div className="flex-shrink-0 bg-white/80 border-b border-[#E4E7EB] px-3 py-1 flex items-center gap-1">
        <Skeleton className="h-7 w-28 rounded-md" />
        <div className="h-4 w-px bg-gray-200/80 mx-1" />
        <Skeleton className="h-7 w-24 rounded-md" />
        <div className="h-4 w-px bg-gray-200/80 mx-1" />
        <Skeleton className="h-7 w-20 rounded-md" />
        <div className="h-4 w-px bg-gray-200/80 mx-1" />
        <div className="flex items-center gap-0.5">
          <Skeleton className="h-7 w-7 rounded-md" />
          <Skeleton className="h-7 w-7 rounded-md" />
          <Skeleton className="h-7 w-7 rounded-md" />
        </div>
      </div>

      {/* Editor area */}
      <div className="flex-1 overflow-hidden bg-[#f7f8fa] px-4 py-10">
        <div className="max-w-[816px] mx-auto bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.03),0_2px_8px_rgba(0,0,0,0.04)] rounded-lg min-h-[600px] px-[72px] py-[72px]">
          <Skeleton className="h-8 w-3/4 mb-8" />

          <div className="space-y-4">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>

          <div className="mt-8 space-y-4">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
