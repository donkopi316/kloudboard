"use client";

import { Board } from "@/lib/types/video.types";
import { MoreHorizontal } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { BoardMember } from "./board-dashboard";
import type { BoardTrackingStats } from "@/hooks/use-board-tracking";

function getProgressVariant(percent: number): "success" | "warning" | "danger" {
  if (percent >= 75) return "success";
  if (percent >= 40) return "warning";
  return "danger";
}

interface BoardCardProps {
  board: Board;
  onSelect: (boardId: string) => void;
  onSettings?: (boardId: string) => void;
  members?: BoardMember[];
  stats?: BoardTrackingStats;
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

function getInitials(member: BoardMember): string {
  if (member.full_name) {
    return member.full_name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }
  return member.email.charAt(0).toUpperCase();
}

const AVATAR_COLORS = [
  "bg-blue-100 text-blue-600",
  "bg-purple-100 text-purple-600",
  "bg-green-100 text-green-600",
  "bg-amber-100 text-amber-600",
  "bg-pink-100 text-pink-600",
  "bg-cyan-100 text-cyan-600",
];

export function BoardCard({ board, onSelect, onSettings, members = [], stats }: BoardCardProps) {
  const color = board.color || "#9ca3af";
  const maxVisible = 3;
  const visibleMembers = members.slice(0, maxVisible);
  const overflowCount = members.length - maxVisible;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(board.id)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(board.id); } }}
      className="text-left w-full h-full rounded-lg border border-[#E4E7EB] hover:border-gray-300 hover:shadow-md transition-all duration-150 group bg-white overflow-hidden cursor-pointer"
    >
      <div className="flex h-full">
        {/* Color accent strip */}
        <div
          className="w-[3px] shrink-0 self-stretch rounded-l-lg"
          style={{ backgroundColor: color }}
        />

        <div className="flex-1 min-w-0 px-3.5 py-3 flex flex-col">
          {/* Title row */}
          <div className="flex items-center gap-2">
            <h3 className="text-[13px] font-semibold text-gray-900 truncate flex-1 min-w-0">
              {board.name}
            </h3>
            {board.is_default && (
              <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-gray-100 text-gray-400 shrink-0 leading-none">
                Default
              </span>
            )}
            {onSettings && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onSettings(board.id);
                }}
                className="p-1 -mr-1 rounded-md text-gray-300 hover:text-gray-500 hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-all shrink-0"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {board.description && (
            <p className="text-xs text-gray-400 line-clamp-1 mt-0.5">
              {board.description}
            </p>
          )}

          {/* Inline stats rows */}
          {stats && stats.total > 0 ? (
            <div className="mt-2.5 space-y-1.5">
              {/* Row 1: card count + progress bar + percentage */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 tabular-nums shrink-0">
                  {stats.total} {stats.total === 1 ? "card" : "cards"}
                </span>
                <ProgressBar
                  value={stats.completionPercent}
                  size="sm"
                  variant={getProgressVariant(stats.completionPercent)}
                  className="flex-1"
                />
                <span className="text-[11px] text-gray-400 tabular-nums shrink-0">
                  {stats.completionPercent}%
                </span>
              </div>

              {/* Row 2: stage dots + overdue badge */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 overflow-hidden">
                  {stats.stageBreakdown.map((stage) => (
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
                  ))}
                </div>
                {stats.overdue > 0 && (
                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-medium rounded-full bg-red-50 text-red-600 tabular-nums shrink-0">
                    {stats.overdue} overdue
                  </span>
                )}
              </div>
            </div>
          ) : stats && stats.total === 0 ? (
            <p className="text-[11px] text-gray-300 mt-2">0 cards</p>
          ) : null}

          {/* Bottom row: avatars + timestamp */}
          <div className="flex items-center justify-between mt-auto pt-3">
            {members.length > 0 ? (
              <div className="flex -space-x-1.5">
                {visibleMembers.map((member, i) => (
                  <Avatar
                    key={member.user_id}
                    className="h-5.5 w-5.5 border-[1.5px] border-white"
                    style={{ width: 22, height: 22 }}
                  >
                    {member.avatar_url && (
                      <AvatarImage src={member.avatar_url} />
                    )}
                    <AvatarFallback
                      className={`text-[8px] font-medium ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}
                    >
                      {getInitials(member)}
                    </AvatarFallback>
                  </Avatar>
                ))}
                {overflowCount > 0 && (
                  <div
                    className="rounded-full border-[1.5px] border-white bg-gray-100 flex items-center justify-center"
                    style={{ width: 22, height: 22 }}
                  >
                    <span className="text-[8px] font-medium text-gray-500">
                      +{overflowCount}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div />
            )}
            <span className="text-[11px] text-gray-300">
              {timeAgo(board.updated_at)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
