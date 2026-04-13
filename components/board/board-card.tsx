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

/** Palette of distinct board colours used when no colour is set. */
const BOARD_COLORS = [
  "#FF003C", // neon red
  "#00E5FF", // neon cyan
  "#FFE600", // neon yellow
  "#00FF87", // neon green
  "#FF6B00", // neon orange
  "#BF00FF", // neon purple
  "#FF0099", // neon pink
  "#3D5AFE", // neon blue
  "#00FFCC", // neon mint
  "#FF1744", // neon crimson
  "#00B0FF", // neon sky
  "#FFEA00", // neon gold
  "#76FF03", // neon lime
  "#FF9100", // neon amber
  "#D500F9", // neon magenta
  "#1DE9B6", // neon teal
  "#FF3D00", // neon flame
  "#651FFF", // neon violet
  "#00E676", // neon emerald
  "#FF6D00", // neon tangerine
  "#2979FF", // neon cobalt
  "#F50057", // neon rose
  "#00BFA5", // neon jade
  "#FFAB00", // neon sunflower
  "#304FFE", // neon indigo
  "#69F0AE", // neon spring
  "#FF4081", // neon coral
  "#18FFFF", // neon aqua
  "#C6FF00", // neon chartreuse
  "#AA00FF", // neon grape
];

export function boardFallbackColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return BOARD_COLORS[Math.abs(hash) % BOARD_COLORS.length];
}

/**
 * Determine if a hex colour is light enough to need dark text.
 * Returns true when text should be dark (#111), false for white text.
 */
export function isLightColor(hex: string): boolean {
  const c = hex.replace("#", "");
  if (c.length < 6) return true;
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  // Relative luminance (sRGB) — threshold 0.5 ensures bright greens/cyans get dark text
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5;
}

export function BoardCard({ board, onSelect, onSettings, members = [], stats }: BoardCardProps) {
  const color = board.color || boardFallbackColor(board.id);
  // When a cover image is set, text is always over a dark overlay
  const light = board.image_url ? false : isLightColor(color);
  const maxVisible = 3;
  const visibleMembers = members.slice(0, maxVisible);
  const overflowCount = members.length - maxVisible;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(board.id)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(board.id); } }}
      className="text-left w-full h-full min-h-[130px] rounded-xl hover:shadow-lg transition-all duration-150 group overflow-hidden cursor-pointer relative"
      style={{ backgroundColor: color }}
    >
      {board.image_url && (
        <img
          src={board.image_url}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
      {board.image_url && (
        <div className="absolute inset-0 bg-black/40" />
      )}
      <div className={`flex flex-col h-full px-4 py-3.5 ${board.image_url ? "relative z-10" : ""}`}>
        {/* Title row */}
        <div className="flex items-center gap-2.5">
          {board.emoji && (
            <span className="text-[22px] leading-none shrink-0" aria-hidden>
              {board.emoji}
            </span>
          )}
          <h3
            className="text-[18px] font-semibold truncate flex-1 min-w-0"
            style={{ color: light ? "#111827" : "#ffffff" }}
          >
            {board.name}
          </h3>
          {board.is_default && (
            <span
              className="px-1.5 py-0.5 text-[10px] font-medium rounded shrink-0 leading-none"
              style={{
                backgroundColor: light ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.2)",
                color: light ? "#374151" : "rgba(255,255,255,0.85)",
              }}
            >
              Default
            </span>
          )}
          {onSettings && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSettings(board.id);
              }}
              className={`p-1 -mr-1 rounded-md opacity-0 group-hover:opacity-100 transition-all shrink-0 ${
                light ? "hover:bg-black/10" : "hover:bg-white/20"
              }`}
              style={{ color: light ? "rgba(0,0,0,0.4)" : "rgba(255,255,255,0.6)" }}
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {board.description && (
          <p
            className={
              board.emoji
                ? "text-xs line-clamp-2 mt-0.5 pl-[calc(22px+0.625rem)]"
                : "text-xs line-clamp-2 mt-0.5"
            }
            style={{ color: light ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.6)" }}
          >
            {board.description}
          </p>
        )}

        {/* Stats */}
        {stats && stats.total > 0 ? (
          <div className="mt-2.5 space-y-1.5">
            <span
              className="text-xs tabular-nums"
              style={{ color: light ? "rgba(0,0,0,0.5)" : "rgba(255,255,255,0.7)" }}
            >
              {stats.total} {stats.total === 1 ? "card" : "cards"}
            </span>
            {stats.overdue > 0 && (
              <div>
                <span
                  className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded-full tabular-nums"
                  style={{
                    backgroundColor: light ? "rgba(239,68,68,0.12)" : "rgba(255,255,255,0.2)",
                    color: light ? "#dc2626" : "#fecaca",
                  }}
                >
                  {stats.overdue} overdue
                </span>
              </div>
            )}
          </div>
        ) : stats && stats.total === 0 ? (
          <p
            className="text-[11px] mt-2"
            style={{ color: light ? "rgba(0,0,0,0.3)" : "rgba(255,255,255,0.4)" }}
          >
            0 cards
          </p>
        ) : null}

        {/* Bottom row */}
        <div className="flex items-center justify-between mt-auto pt-3">
          {members.length > 0 ? (
            <div className="flex -space-x-1.5">
              {visibleMembers.map((member, i) => (
                <Avatar
                  key={member.user_id}
                  className="border-[1.5px]"
                  style={{ width: 22, height: 22, borderColor: color }}
                >
                  {member.avatar_url && <AvatarImage src={member.avatar_url} />}
                  <AvatarFallback
                    className={`text-[8px] font-medium ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}
                  >
                    {getInitials(member)}
                  </AvatarFallback>
                </Avatar>
              ))}
              {overflowCount > 0 && (
                <div
                  className="rounded-full flex items-center justify-center border-[1.5px]"
                  style={{
                    width: 22,
                    height: 22,
                    borderColor: color,
                    backgroundColor: light ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.2)",
                  }}
                >
                  <span
                    className="text-[8px] font-medium"
                    style={{ color: light ? "#374151" : "rgba(255,255,255,0.85)" }}
                  >
                    +{overflowCount}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div />
          )}
          <span
            className="text-[11px]"
            style={{ color: light ? "rgba(0,0,0,0.3)" : "rgba(255,255,255,0.4)" }}
          >
            {timeAgo(board.updated_at)}
          </span>
        </div>
      </div>
    </div>
  );
}
