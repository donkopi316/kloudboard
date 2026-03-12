import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export function IncomeSkeleton() {
  return (
    <div className="flex-1 min-h-full bg-white">
      <div className="max-w-7xl mx-auto px-8 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <Skeleton className="h-10 w-32" />
          <div className="flex gap-3">
            <Skeleton className="h-[35px] w-28 rounded-[5px]" />
            <Skeleton className="h-[35px] w-28 rounded-[5px]" />
          </div>
        </div>

        {/* Summary Card */}
        <Card className="mb-6 border-gray-200 shadow-sm !rounded-[5px]">
          <CardContent className="pt-6 pb-6">
            <div className="flex items-center justify-between">
              <div>
                <Skeleton className="h-4 w-24 mb-2" />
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
        <Card className="border-gray-200 shadow-sm !rounded-[5px]">
          <CardHeader className="border-b border-gray-200">
            <Skeleton className="h-6 w-28" />
          </CardHeader>
          <CardContent className="p-0">
            {/* Table Header */}
            <div className="bg-gray-50 border-b border-gray-200">
              <div className="grid grid-cols-5 py-4 px-6 gap-4">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-16 ml-auto" />
                <Skeleton className="h-4 w-16 ml-auto" />
              </div>
            </div>
            {/* Table Rows */}
            {[...Array(5)].map((_, i) => (
              <div key={i} className="grid grid-cols-5 py-4 px-6 gap-4 border-b border-gray-200">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="h-4 w-20 ml-auto" />
                <div className="flex justify-end gap-1">
                  <Skeleton className="h-8 w-8 rounded" />
                  <Skeleton className="h-8 w-8 rounded" />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
