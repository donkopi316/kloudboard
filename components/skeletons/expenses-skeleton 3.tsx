import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export function ExpensesSkeleton() {
  return (
    <div className="w-full max-w-7xl mx-auto space-y-6">
      {/* Summary Card */}
      <Card className="bg-white shadow-sm border-gray-200">
        <CardContent className="pt-6 pb-6">
          <div className="flex items-center justify-between">
            <div>
              <Skeleton className="h-4 w-28 mb-2" />
              <Skeleton className="h-10 w-40" />
            </div>
            <div className="text-right">
              <Skeleton className="h-4 w-16 mb-2 ml-auto" />
              <Skeleton className="h-10 w-16 ml-auto" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table Card */}
      <Card className="bg-white shadow-sm border-gray-200">
        <CardHeader className="border-b border-gray-100">
          <Skeleton className="h-6 w-32" />
        </CardHeader>
        <CardContent className="pt-6">
          {/* Table Header */}
          <div className="flex items-center py-3 px-4 border-b gap-4">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-24 flex-1" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-20 ml-auto" />
            <Skeleton className="h-4 w-16" />
          </div>
          {/* Table Rows */}
          {[...Array(5)].map((_, i) => (
            <div key={i} className="flex items-center py-3 px-4 border-b gap-4">
              <Skeleton className="h-4 w-24" />
              <div className="flex-1">
                <Skeleton className="h-4 w-40 mb-1" />
                <Skeleton className="h-3 w-32" />
              </div>
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-4 w-20 ml-auto" />
              <div className="flex gap-2">
                <Skeleton className="h-8 w-8 rounded" />
                <Skeleton className="h-8 w-8 rounded" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
