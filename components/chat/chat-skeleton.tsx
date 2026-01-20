import { Skeleton } from "@/components/ui/skeleton";

export function ChatSkeleton() {
  return (
    <div className="flex h-screen bg-background">
      <div className="w-64 border-r border-[#e2e5e9] bg-card p-4 space-y-4">
        <Skeleton className="h-10 w-full" />
        <div className="space-y-2">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>

      <div className="flex-1 flex flex-col">
        <div className="h-16 border-b border-[#e2e5e9] px-6 flex items-center gap-4">
          <Skeleton className="h-8 w-48" />
        </div>

        <div className="flex-1 p-6 space-y-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-16 w-full" />
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-[#e2e5e9] p-4">
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}
