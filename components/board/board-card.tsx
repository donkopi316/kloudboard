"use client";

import { Board } from "@/lib/types/video.types";

interface BoardCardProps {
  board: Board;
  onSelect: (boardId: string) => void;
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

export function BoardCard({ board, onSelect }: BoardCardProps) {
  const color = board.color || "#9ca3af";

  return (
    <button
      onClick={() => onSelect(board.id)}
      className="text-left w-full bg-white rounded-xl border border-[#E4E7EB] hover:border-gray-300 hover:shadow-sm transition-all duration-150 overflow-hidden group"
    >
      {/* Thin color accent */}
      <div className="h-1 w-full opacity-80" style={{ backgroundColor: color }} />

      <div className="px-4 pt-3.5 pb-3">
        <div className="flex items-center gap-2 mb-1">
          <h3 className="text-[13px] font-semibold text-gray-900 truncate">
            {board.name}
          </h3>
          {board.is_default && (
            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-full bg-blue-50 text-blue-600 shrink-0 leading-none">
              Default
            </span>
          )}
        </div>

        {board.description && (
          <p className="text-[11px] text-gray-500 line-clamp-1 mb-2">
            {board.description}
          </p>
        )}

        <p className="text-[11px] text-gray-400 mt-2">
          Updated {timeAgo(board.updated_at)}
        </p>
      </div>
    </button>
  );
}
