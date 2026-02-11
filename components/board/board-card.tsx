"use client";

import { Board } from "@/lib/types/video.types";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { BoardMember } from "./board-dashboard";

interface BoardCardProps {
  board: Board;
  onSelect: (boardId: string) => void;
  onSettings?: (boardId: string) => void;
  members?: BoardMember[];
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

export function BoardCard({ board, onSelect, onSettings, members = [] }: BoardCardProps) {
  const color = board.color || "#9ca3af";
  const maxVisible = 4;
  const visibleMembers = members.slice(0, maxVisible);
  const overflowCount = members.length - maxVisible;

  return (
    <button
      onClick={() => onSelect(board.id)}
      className="text-left w-full rounded-xl border border-[#E4E7EB] hover:border-gray-300 hover:shadow-sm transition-all duration-150 px-4 py-3.5 group bg-white"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: color }}
            />
            <h3 className="text-sm font-medium text-gray-900 truncate">
              {board.name}
            </h3>
            {board.is_default && (
              <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-full bg-gray-100 text-gray-500 shrink-0 leading-none">
                Default
              </span>
            )}
          </div>

          {board.description && (
            <p className="text-xs text-gray-400 line-clamp-1 ml-[18px]">
              {board.description}
            </p>
          )}

          {/* Members */}
          {members.length > 0 && (
            <div className="flex items-center gap-2 mt-3 ml-[18px]">
              <div className="flex -space-x-1.5">
                {visibleMembers.map((member, i) => (
                  <Avatar
                    key={member.user_id}
                    className="h-6 w-6 border-2 border-white"
                  >
                    {member.avatar_url && (
                      <AvatarImage src={member.avatar_url} />
                    )}
                    <AvatarFallback
                      className={`text-[9px] font-medium ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}
                    >
                      {getInitials(member)}
                    </AvatarFallback>
                  </Avatar>
                ))}
                {overflowCount > 0 && (
                  <div className="h-6 w-6 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center">
                    <span className="text-[9px] font-medium text-gray-500">
                      +{overflowCount}
                    </span>
                  </div>
                )}
              </div>
              <span className="text-[11px] text-gray-400">
                {members.length} member{members.length !== 1 ? "s" : ""}
              </span>
            </div>
          )}

          <p className="text-[11px] text-gray-300 mt-2 ml-[18px]">
            Updated {timeAgo(board.updated_at)}
          </p>
        </div>

        <div className="flex items-center gap-0.5 shrink-0 mt-0.5">
          {onSettings && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSettings(board.id);
              }}
              className="p-1 rounded-md text-gray-300 hover:text-gray-500 hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-all"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronRight className="h-4 w-4 text-gray-300 group-hover:text-gray-400 transition-colors" />
        </div>
      </div>
    </button>
  );
}
