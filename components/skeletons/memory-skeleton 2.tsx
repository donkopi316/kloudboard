import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";

export function MemorySkeleton() {
  return (
    <div className="flex-1 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Skeleton className="h-9 w-40" />
        </div>

        {/* Tabs */}
        <div className="w-full max-w-md mb-6">
          <div className="grid grid-cols-2 gap-1 p-1 bg-muted rounded-lg">
            <Skeleton className="h-9 rounded-md" />
            <Skeleton className="h-9 rounded-md" />
          </div>
        </div>

        {/* Memory cards */}
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <Card key={i} className="p-6">
              <div className="flex items-start gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <Skeleton className="h-6 w-32 rounded-full" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                  <Skeleton className="h-5 w-3/4 mb-2" />
                  <Skeleton className="h-4 w-full mb-3" />
                  <div className="bg-muted/50 rounded-lg p-3">
                    <Skeleton className="h-3 w-24 mb-1" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-8 w-24 rounded" />
                  <Skeleton className="h-8 w-24 rounded" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
