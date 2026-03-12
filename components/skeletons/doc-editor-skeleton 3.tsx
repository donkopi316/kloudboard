import { Skeleton } from "@/components/ui/skeleton";

export function DocEditorSkeleton() {
  return (
    <div className="h-screen flex flex-col bg-[#f8f9fa]">
      {/* Header */}
      <header className="bg-white border-b px-3 py-2 flex items-center gap-2 shrink-0">
        {/* Back button */}
        <Skeleton className="h-10 w-10 rounded-md" />

        {/* Document icon and title */}
        <div className="flex items-center gap-1">
          <Skeleton className="h-8 w-8 rounded" />
          <div className="flex flex-col gap-1">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>

        <div className="flex-1" />

        {/* Action buttons */}
        <div className="flex items-center gap-1">
          <Skeleton className="h-9 w-20 rounded-md" />
          <Skeleton className="h-9 w-9 rounded-md" />
        </div>
      </header>

      {/* Editor area */}
      <div className="flex-1 overflow-hidden">
        <div className="max-w-3xl mx-auto py-12 px-8">
          {/* Title area */}
          <Skeleton className="h-10 w-3/4 mb-8" />

          {/* Content paragraphs */}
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
    </div>
  );
}
