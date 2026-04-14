import { Skeleton } from "@/components/ui/skeleton";

function SkeletonCard({ hasMetadata = false }: { hasMetadata?: boolean }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
      <div className="px-3 py-2.5 space-y-2">
        {/* Title row with label placeholder */}
        <div className="flex items-center gap-2">
          <Skeleton className="h-[14px] w-[14px] rounded-full shrink-0" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-12 rounded-full ml-auto" />
        </div>
        {/* Metadata row — always reserve space */}
        <div className="flex items-center gap-2 ml-[22px]">
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-3 w-10" />
          {hasMetadata && <Skeleton className="h-3 w-8" />}
        </div>
      </div>
    </div>
  );
}

export function KanbanSkeleton() {
  const columns = [
    { cards: 3 },
    { cards: 2 },
    { cards: 4 },
    { cards: 1 },
  ];

  return (
    <div className="flex-1 min-h-full flex">
      <div className="inline-flex gap-x-1.5 md:gap-x-3 min-h-full pb-4 pl-0 pr-1.5 md:pr-3">
        {columns.map((col, i) => (
          <div key={i} className="px-0 flex-shrink-0 self-stretch">
            <div className="flex flex-col w-[340px] rounded-xl px-2.5 py-2.5 bg-gray-100/80"
            >
              {/* Column header */}
              <div className="flex items-center gap-1.5 mb-2.5">
                <Skeleton className="h-[14px] w-[14px] rounded-full" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-5 ml-auto rounded" />
              </div>

              {/* Cards */}
              <div className="flex-1 space-y-1.5">
                {[...Array(col.cards)].map((_, cardIndex) => (
                  <SkeletonCard key={cardIndex} hasMetadata={cardIndex % 2 === 0} />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
