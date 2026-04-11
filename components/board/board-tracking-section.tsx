"use client";

import type { BoardTrackingStats } from "@/hooks/use-board-tracking";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";

interface BoardTrackingSectionProps {
  stats: BoardTrackingStats[];
  unassignedCount: number;
  loading: boolean;
  onSelectBoard: (boardId: string) => void;
}

function timeAgo(dateStr: string): string {
  const now = Date.now();
  const d = new Date(dateStr).getTime();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return `${diffMonths}mo ago`;
}

function getProgressVariant(percent: number): "success" | "warning" | "danger" {
  if (percent >= 75) return "success";
  if (percent >= 40) return "warning";
  return "danger";
}

export function BoardTrackingSection({
  stats,
  unassignedCount,
  loading,
  onSelectBoard,
}: BoardTrackingSectionProps) {
  const totalCards = stats.reduce((sum, s) => sum + s.total, 0) + unassignedCount;

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-5 w-12 rounded-full" />
        </div>
        <div className="rounded-lg border border-[#E4E7EB] overflow-hidden">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3 border-b border-[#E4E7EB] last:border-b-0">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-10" />
              <Skeleton className="h-1 w-24 rounded-full" />
              <Skeleton className="h-4 w-10" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Nothing to show if all boards have 0 cards
  if (totalCards === 0) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-medium text-gray-900">Board tracking</h2>
          <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500 tabular-nums">
            0 cards
          </span>
        </div>
        <div className="rounded-lg border border-[#E4E7EB] bg-white py-8 text-center">
          <p className="text-sm text-gray-400">No cards to track yet</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Section header */}
      <div className="flex items-center gap-2.5">
        <h2 className="text-sm font-medium text-gray-900">Board tracking</h2>
        <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500 tabular-nums">
          {totalCards} {totalCards === 1 ? "card" : "cards"}
        </span>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-[#E4E7EB] overflow-hidden bg-white">
        {/* Header row */}
        <div className="grid grid-cols-[1fr_60px_140px_64px_1fr] gap-3 items-center px-4 py-2 border-b border-[#E4E7EB] bg-gray-50/60 text-[11px] font-medium text-gray-400 uppercase tracking-wide">
          <span>Board</span>
          <span className="text-center">Cards</span>
          <span>Completion</span>
          <span className="text-center">Overdue</span>
          <span>Stages</span>
        </div>

        {/* Data rows */}
        {stats.map((row) => (
          <button
            key={row.boardId}
            onClick={() => onSelectBoard(row.boardId)}
            className="w-full grid grid-cols-[1fr_60px_140px_64px_1fr] gap-3 items-center px-4 py-2.5 border-b border-[#E4E7EB] last:border-b-0 hover:bg-gray-50/50 transition-colors text-left group"
          >
            {/* Board name */}
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: row.boardColor }}
              />
              <span className="text-[13px] font-medium text-gray-900 truncate group-hover:text-gray-700">
                {row.boardName}
              </span>
            </div>

            {/* Card count */}
            <span className="text-xs text-gray-500 tabular-nums text-center">
              {row.total}
            </span>

            {/* Completion bar + % */}
            <div className="flex items-center gap-2">
              <ProgressBar
                value={row.completionPercent}
                size="sm"
                variant={row.total > 0 ? getProgressVariant(row.completionPercent) : "default"}
                className="flex-1"
              />
              <span className="text-[11px] text-gray-400 tabular-nums w-8 text-right">
                {row.completionPercent}%
              </span>
            </div>

            {/* Overdue */}
            <div className="flex justify-center">
              {row.overdue > 0 ? (
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-medium rounded-full bg-red-50 text-red-600 tabular-nums">
                  {row.overdue}
                </span>
              ) : (
                <span className="text-xs text-gray-300">&mdash;</span>
              )}
            </div>

            {/* Stage badges */}
            <div className="flex items-center gap-1.5 overflow-hidden">
              {row.stageBreakdown.length > 0 ? (
                row.stageBreakdown.map((stage) => (
                  <span
                    key={stage.name}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-50 border border-[#E4E7EB] text-[10px] text-gray-500 font-medium shrink-0"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: stage.color }}
                    />
                    {stage.count}
                  </span>
                ))
              ) : (
                <span className="text-xs text-gray-300">&mdash;</span>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
