import { Skeleton } from "@/components/ui/skeleton";

function SkeletonCard() {
  return (
    <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
      <div className="px-3 py-2.5 space-y-2">
        <div className="flex items-start gap-2">
          <Skeleton className="h-[14px] w-[14px] rounded-full mt-[3px] shrink-0" />
          <Skeleton className="h-4 w-3/4" />
        </div>
        <div className="flex items-center gap-2 ml-[22px]">
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-3 w-10" />
        </div>
      </div>
    </div>
  );
}

export function KanbanSkeleton() {
  const columns = [
    { cards: 3 },
    { cards: 2 },
    { cards: 3 },
    { cards: 1 },
  ];

  return (
    <div className="flex-1 min-h-full flex">
      <div className="inline-flex gap-6 min-h-full pb-4">
        {columns.map((col, i) => (
          <div
            key={i}
            className="flex flex-col w-[340px] flex-shrink-0 rounded-xl px-2.5 py-2.5 bg-gray-100/80"
          >
            {/* Column header */}
            <div className="flex items-center gap-1.5 mb-2.5">
              <Skeleton className="h-[14px] w-[14px] rounded-full" />
              <Skeleton className="h-4 w-20" />
            </div>

            {/* Cards */}
            <div className="flex-1 space-y-1.5">
              {[...Array(col.cards)].map((_, cardIndex) => (
                <SkeletonCard key={cardIndex} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
