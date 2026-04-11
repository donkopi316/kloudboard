"use client";

import { useMemo, useState } from "react";
import {
  Plus,
  Upload,
  LayoutGrid,
  ArrowRightLeft,
  MessageSquare,
  Tag,
  CheckSquare,
  Paperclip,
  UserPlus,
  ChevronDown,
  ChevronRight,
  UserMinus,
  CalendarDays,
  FileText,
  Circle,
  Activity,
  ExternalLink,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Board } from "@/lib/types/video.types";
import { BoardCard } from "./board-card";
import { useBoardTracking, type RecentActivityItem, type TeamActivityMember } from "@/hooks/use-board-tracking";
import { cn } from "@/lib/utils";

export interface BoardMember {
  user_id: string;
  email: string;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface BoardDashboardProps {
  boards: Board[];
  projectId: string;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: () => void;
  onImportCsv: () => void;
  onEditBoard?: (boardId: string) => void;
  members?: BoardMember[];
}

const ACTION_ICONS: Record<string, typeof ArrowRightLeft> = {
  update_status: ArrowRightLeft,
  add_comment: MessageSquare,
  add_label: Tag,
  remove_label: Tag,
  add_checklist_item: CheckSquare,
  complete_checklist_item: CheckSquare,
  incomplete_checklist_item: CheckSquare,
  delete_checklist_item: CheckSquare,
  add_attachment: Paperclip,
  add_member: UserPlus,
  remove_member: UserMinus,
  update_due_date: CalendarDays,
  update_description: FileText,
};

const ACTION_COLORS: Record<string, string> = {
  update_status: "bg-blue-50 text-blue-600",
  add_comment: "bg-purple-50 text-purple-600",
  add_label: "bg-amber-50 text-amber-600",
  remove_label: "bg-amber-50 text-amber-400",
  add_checklist_item: "bg-green-50 text-green-600",
  complete_checklist_item: "bg-green-50 text-green-600",
  incomplete_checklist_item: "bg-gray-50 text-gray-500",
  delete_checklist_item: "bg-red-50 text-red-500",
  add_attachment: "bg-cyan-50 text-cyan-600",
  add_member: "bg-indigo-50 text-indigo-600",
  remove_member: "bg-gray-50 text-gray-500",
  update_due_date: "bg-orange-50 text-orange-600",
  update_description: "bg-gray-50 text-gray-600",
};

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function ActivityIcon({ action }: { action: string }) {
  const Icon = ACTION_ICONS[action] || Activity;
  const colorClass = ACTION_COLORS[action] || "bg-gray-50 text-gray-500";
  return (
    <div className={cn("h-7 w-7 rounded-full flex items-center justify-center shrink-0", colorClass)}>
      <Icon className="h-3.5 w-3.5" />
    </div>
  );
}

function ActivityFeedItem({ item, onClick }: { item: RecentActivityItem; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={item.videoId ? `Open "${item.title}" in board` : undefined}
      className="group/activity flex items-start gap-3 px-4 py-2.5 w-full text-left hover:bg-blue-50/60 transition-colors cursor-pointer rounded-lg"
    >
      <ActivityIcon action={item.action} />
      <div className="flex-1 min-w-0">
        <p className="text-[13px] text-gray-900 leading-snug">
          {item.user ? (
            <span className="font-medium">{item.user.name}</span>
          ) : (
            <span className="text-gray-500">Someone</span>
          )}
          {" "}
          <span className="text-gray-500">{item.details}</span>
          {" on "}
          <span className="font-medium group-hover/activity:text-blue-600 group-hover/activity:underline transition-colors">{item.title}</span>
        </p>
        <p className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1">
            <span
              className="h-2 w-2 rounded-full inline-block"
              style={{ backgroundColor: item.boardColor }}
            />
            {item.boardName}
          </span>
          <span>·</span>
          <span>{formatDistanceToNow(new Date(item.date), { addSuffix: true })}</span>
        </p>
      </div>
      <ExternalLink className="h-3.5 w-3.5 text-gray-300 group-hover/activity:text-blue-500 mt-1 shrink-0 opacity-0 group-hover/activity:opacity-100 transition-all" />
    </button>
  );
}

function TeamActivityPanel({ team }: { team: TeamActivityMember[] }) {
  if (team.length === 0) return null;

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-medium text-gray-900">Team</h2>
      <div className="rounded-lg border border-zinc-200 bg-white divide-y divide-[#E4E7EB]">
        {team.map((member) => {
          const isActive = member.lastActiveAt && (Date.now() - new Date(member.lastActiveAt).getTime()) < 5 * 60 * 1000;
          return (
            <div key={member.userId} className="flex items-center gap-3 px-4 py-2.5">
              <div className="relative">
                <Avatar className="h-7 w-7">
                  {member.avatar_url && <AvatarImage src={member.avatar_url} />}
                  <AvatarFallback className="text-[10px] font-medium bg-gray-100 text-gray-600">
                    {getInitials(member.name)}
                  </AvatarFallback>
                </Avatar>
                <span
                  className={cn(
                    "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white",
                    isActive ? "bg-green-500" : "bg-gray-300"
                  )}
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-medium text-gray-900 truncate">{member.name}</span>
                  {member.roleTier === "owner" && (
                    <span className="text-[9px] font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">Owner</span>
                  )}
                </div>
                <p className="text-[11px] text-gray-400">
                  {member.lastActiveAt
                    ? `Active ${formatDistanceToNow(new Date(member.lastActiveAt), { addSuffix: true })}`
                    : "No activity yet"}
                </p>
              </div>
              <div className="text-right shrink-0">
                {member.actionsToday > 0 ? (
                  <div>
                    <span className="text-[13px] font-semibold text-gray-900 tabular-nums">{member.actionsToday}</span>
                    <p className="text-[10px] text-gray-400">actions today</p>
                  </div>
                ) : (
                  <span className="text-[11px] text-gray-300">No activity today</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BoardDashboard({
  boards,
  projectId,
  onSelectBoard,
  onCreateBoard,
  onImportCsv,
  onEditBoard,
  members = [],
}: BoardDashboardProps) {
  const { stats, recentActivity, teamActivity, boardMembers: boardMemberRows } = useBoardTracking(projectId, boards);

  const boardMemberMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const m of boardMemberRows) {
      if (!map.has(m.board_id)) {
        map.set(m.board_id, new Set<string>());
      }
      map.get(m.board_id)!.add(m.user_id);
    }
    return Object.fromEntries(map) as Record<string, Set<string>>;
  }, [boardMemberRows]);

  function getBoardMembers(board: Board): BoardMember[] {
    const ids = boardMemberMap[board.id];
    const owner = board.created_by
      ? members.find((m) => m.user_id === board.created_by)
      : undefined;

    const boardMembers = ids && ids.size > 0
      ? members.filter((m) => ids.has(m.user_id))
      : [];

    if (owner) {
      const rest = boardMembers.filter((m) => m.user_id !== owner.user_id);
      return [owner, ...rest];
    }
    return boardMembers;
  }

  const [activeTab, setActiveTab] = useState<"activity" | "team">("activity");
  const [expandedMember, setExpandedMember] = useState<string | null>(null);

  /** Reverse map: userId → board names the user has access to */
  const userBoardNames = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const row of boardMemberRows) {
      if (!map.has(row.user_id)) map.set(row.user_id, []);
      const board = boards.find((b) => b.id === row.board_id);
      if (board) map.get(row.user_id)!.push(board.name);
    }
    return map;
  }, [boardMemberRows, boards]);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Top section — boards (compact, scrollable) */}
      <div className="shrink-0 px-5 pt-4 pb-3 border-b border-gray-100">
        <div className="flex items-center gap-2.5 mb-2.5">
          <h2 className="text-sm font-medium text-gray-900">Your boards</h2>
          <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500 tabular-nums">
            {boards.length}
          </span>
        </div>

        {boards.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center mb-4">
              <LayoutGrid className="h-6 w-6 text-gray-400" />
            </div>
            <h3 className="text-base font-semibold text-gray-900 mb-1">No boards yet</h3>
            <p className="text-sm text-gray-500 mb-5 text-center max-w-xs">
              Create your first board to start organizing your workflow, or import from CSV.
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={onImportCsv} className="gap-1.5 h-8">
                <Upload className="h-3.5 w-3.5" />
                Import
              </Button>
              <Button size="sm" onClick={onCreateBoard} className="gap-1.5 h-8 bg-gray-900 text-white hover:bg-gray-800">
                <Plus className="h-3.5 w-3.5" />
                New board
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1 -mb-1">
            {boards.map((board) => (
              <div key={board.id} className="w-[240px] shrink-0">
                <BoardCard
                  board={board}
                  onSelect={onSelectBoard}
                  onSettings={onEditBoard}
                  members={getBoardMembers(board)}
                  stats={stats.find(s => s.boardId === board.id)}
                />
              </div>
            ))}
            <button
              onClick={onCreateBoard}
              className="w-[240px] h-[120px] shrink-0 rounded-xl border border-dashed border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 transition-all flex items-center justify-center group"
            >
              <div className="flex items-center gap-1.5 text-gray-400 group-hover:text-gray-500 transition-colors">
                <Plus className="h-4 w-4" />
                <span className="text-[13px] font-medium">New board</span>
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Bottom section — tabs for Activity / Team, fills remaining height */}
      {boards.length > 0 && (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Tab bar */}
          <div className="shrink-0 px-6 flex items-center gap-0 border-b border-gray-100">
            <button
              onClick={() => setActiveTab("activity")}
              className={cn(
                "flex items-center gap-1.5 px-4 py-3 text-[13px] font-medium transition-colors relative",
                activeTab === "activity" ? "text-gray-900" : "text-gray-400 hover:text-gray-600"
              )}
            >
              <Activity className="h-3.5 w-3.5" />
              Activity
              {recentActivity.length > 0 && (
                <span className="text-[10px] tabular-nums text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">
                  {recentActivity.length}
                </span>
              )}
              {activeTab === "activity" && (
                <span className="absolute bottom-0 left-4 right-4 h-[2px] bg-gray-900 rounded-full" />
              )}
            </button>
            <button
              onClick={() => setActiveTab("team")}
              className={cn(
                "flex items-center gap-1.5 px-4 py-3 text-[13px] font-medium transition-colors relative",
                activeTab === "team" ? "text-gray-900" : "text-gray-400 hover:text-gray-600"
              )}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Team
              {teamActivity.length > 0 && (
                <span className="text-[10px] tabular-nums text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">
                  {teamActivity.length}
                </span>
              )}
              {activeTab === "team" && (
                <span className="absolute bottom-0 left-4 right-4 h-[2px] bg-gray-900 rounded-full" />
              )}
            </button>
          </div>

          {/* Tab content — full remaining height, scrollable */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {activeTab === "activity" && (
              <>
                {recentActivity.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center px-6">
                    <Activity className="h-8 w-8 text-gray-200 mb-3" />
                    <p className="text-sm text-gray-400">No recent activity</p>
                    <p className="text-xs text-gray-300 mt-1">Actions from your team will appear here</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {recentActivity.map((item) => (
                      <ActivityFeedItem
                        key={item.id}
                        item={item}
                        onClick={() => {
                          if (item.videoId && item.boardId) {
                            onSelectBoard(item.boardId);
                            // Navigate to board with card open via URL param
                            window.history.replaceState(null, "", `/board?video=${item.videoId}&board=${item.boardId}`);
                            window.location.href = `/board?video=${item.videoId}&board=${item.boardId}`;
                          } else if (item.boardId) {
                            onSelectBoard(item.boardId);
                          }
                        }}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === "team" && (
              <>
                {teamActivity.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center px-6">
                    <UserPlus className="h-8 w-8 text-gray-200 mb-3" />
                    <p className="text-sm text-gray-400">No team members</p>
                    <p className="text-xs text-gray-300 mt-1">Invite people to your project to see their activity</p>
                  </div>
                ) : (
                  <div className="max-w-lg divide-y divide-gray-100">
                    {teamActivity.map((member) => {
                      const isActive = member.lastActiveAt && (Date.now() - new Date(member.lastActiveAt).getTime()) < 5 * 60 * 1000;
                      return (
                        <div key={member.userId}>
                          <button
                            type="button"
                            className="w-full flex items-center gap-3 px-6 py-3 hover:bg-gray-50/50 transition-colors text-left"
                            onClick={() => setExpandedMember(expandedMember === member.userId ? null : member.userId)}
                          >
                            <div className="relative">
                              <Avatar className="h-8 w-8">
                                {member.avatar_url && <AvatarImage src={member.avatar_url} />}
                                <AvatarFallback className="text-[11px] font-medium bg-gray-100 text-gray-600">
                                  {getInitials(member.name)}
                                </AvatarFallback>
                              </Avatar>
                              <span
                                className={cn(
                                  "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white",
                                  isActive ? "bg-green-500" : "bg-gray-300"
                                )}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[13px] font-medium text-gray-900 truncate">{member.name}</span>
                                {member.roleTier === "owner" && (
                                  <span className="text-[9px] font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">Owner</span>
                                )}
                                {member.roleTier === "guest" && (
                                  <span className="text-[9px] font-medium text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded">Guest</span>
                                )}
                                {member.actionsToday > 0 && (
                                  <span className="text-[11px] font-semibold text-gray-900 tabular-nums ml-1">{member.actionsToday} today</span>
                                )}
                              </div>
                              <p className="text-[11px] text-gray-400">
                                {member.lastActiveAt
                                  ? `Active ${formatDistanceToNow(new Date(member.lastActiveAt), { addSuffix: true })}`
                                  : "No activity yet"}
                              </p>
                            </div>
                            {expandedMember === member.userId
                              ? <ChevronDown className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                              : <ChevronRight className="h-3.5 w-3.5 text-gray-400 shrink-0" />}
                          </button>
                          {expandedMember === member.userId && (
                            <div className="pl-[4.25rem] pr-6 pb-3">
                              <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wider mb-1.5">Board access</p>
                              {(userBoardNames.get(member.userId) ?? []).length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {(userBoardNames.get(member.userId) ?? []).map((name) => (
                                    <span key={name} className="inline-flex items-center gap-1 text-[11px] text-gray-600 bg-gray-100 px-2 py-1 rounded-md">
                                      <LayoutGrid className="h-3 w-3 text-gray-400" />
                                      {name}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-[11px] text-gray-400">No board assignments</p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
