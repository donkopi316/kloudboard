"use client";

import { useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  Calendar,
  Inbox,
  Clock,
  CheckSquare,
  Eye,
  MessageSquare,
  LayoutGrid,
  ChevronDown,
  AlertTriangle,
} from "lucide-react";
import dynamic from "next/dynamic";
import { MyTasksWidget } from "@/components/tasks/my-tasks-widget";
import { useTasks } from "@/hooks/use-tasks";
import { apiFetch } from "@/lib/api-client";
import type { TaskListMember } from "@/components/tasks/task-list";
import { AvatarImage } from "@/components/ui/avatar-image";

const VideoDetailModal = dynamic(() => import("@/components/videos/video-detail-modal").then((m) => m.VideoDetailModal), { ssr: false });

interface KanbanVideo {
  id: string;
  board_id?: string;
  title: string;
  description?: string;
  status: string;
  is_completed?: boolean;
  is_archived?: boolean;
  due_date?: string;
  created_at?: string;
  updated_at?: string;
  completed_at?: string;
  priority?: string;
  checklist_stats?: { total: number; completed: number };
  comment_count?: number;
  assignees?: Array<{
    user_id: string;
    user?: { email: string; full_name?: string; avatar_url?: string };
  }>;
  labels?: Array<{
    id: string;
    label_id: string;
    label?: { id: string; name: string; color: string } | null;
  }>;
}

/** Card is completed if backend flags say so or if it's in the "Completed" stage */
function isCardCompleted(v: KanbanVideo): boolean {
  return !!(v.is_completed || v.is_archived || v.status === "Completed");
}

interface InboxItem {
  id: string;
  type: "overdue" | "due_soon" | "incomplete_checklist" | "needs_review" | "new_comment" | "deadline_reminder";
  title: string;
  subtitle: string;
  videoId: string;
  priority: number;
}

interface DashboardHomeViewProps {
  userId?: string;
  projectId: string;
  kanbanVideos: KanbanVideo[];
  completedVideos: KanbanVideo[];
  kanbanLoading: boolean;
  inboxItems: InboxItem[];
  onInboxItemClick: (item: InboxItem) => void;
  dismissedInboxIds: Set<string>;
  onRefresh?: () => void;
}

function timeInStatus(updatedAt?: string): string {
  if (!updatedAt) return "";
  const diff = Date.now() - new Date(updatedAt).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

export function DashboardHomeView({
  userId,
  projectId,
  kanbanVideos,
  completedVideos,
  kanbanLoading,
  inboxItems,
  onInboxItemClick,
  dismissedInboxIds,
  onRefresh,
}: DashboardHomeViewProps) {
  const router = useRouter();
  const { tasks, addTask, toggleTask, deleteTask, editTask } = useTasks(userId ?? "");
  const [members, setMembers] = useState<TaskListMember[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    apiFetch(`/api/projects/${projectId}/team`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { members: [] }))
      .then((data) => {
        if (cancelled) return;
        const raw = (data?.data?.members ?? data?.members ?? []) as any[];
        setMembers(
          raw.map((m: any) => ({
            id: m.id,
            user_id: m.user_id,
            full_name: m.full_name || null,
            email: m.email || null,
            avatar_url: m.avatar_url || null,
          })),
        );
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [projectId]);

  // Filter cards assigned to current user (from active kanban list only; completed list is separate)
  const myCards = useMemo(() => {
    if (!userId) return kanbanVideos;
    return kanbanVideos.filter((v) =>
      v.assignees?.some((a) => a.user_id === userId),
    );
  }, [kanbanVideos, userId]);

  // All assigned cards (active + completed) for accurate stats
  const allMyCards = useMemo(() => {
    const fromActive = myCards;
    const fromCompleted = userId
      ? completedVideos.filter((v) =>
          v.assignees?.some((a) => a.user_id === userId),
        )
      : completedVideos;
    const byId = new Map<string, KanbanVideo>();
    fromActive.forEach((v) => byId.set(v.id, v));
    fromCompleted.forEach((v) => byId.set(v.id, v));
    return Array.from(byId.values());
  }, [myCards, completedVideos, userId]);

  // Active = not completed (by flag or by "Completed" stage)
  const activeCardsCount = useMemo(
    () => allMyCards.filter((v) => !isCardCompleted(v)).length,
    [allMyCards],
  );

  // Overdue = only active cards past due_date (completed cards don't count as overdue)
  const overdueCount = useMemo(() => {
    const now = new Date();
    return allMyCards.filter(
      (v) =>
        !isCardCompleted(v) &&
        !!v.due_date &&
        new Date(v.due_date) < now,
    ).length;
  }, [allMyCards]);

  // Completed cards this month assigned to current user (for subtitle)
  const completedThisMonth = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    return allMyCards.filter((v) => {
      if (!isCardCompleted(v)) return false;
      const d = new Date((v as any).completed_at || (v as any).updated_at);
      return d >= monthStart && d <= monthEnd;
    });
  }, [allMyCards]);

  // Total completed count (matches "Completed" stage / archived in My Cards)
  const totalCompletedCount = useMemo(
    () => allMyCards.filter(isCardCompleted).length,
    [allMyCards],
  );

  // Visible inbox items (not dismissed)
  const visibleInboxItems = useMemo(
    () => inboxItems.filter((item) => !dismissedInboxIds.has(item.id)),
    [inboxItems, dismissedInboxIds],
  );

  const [showCompleted, setShowCompleted] = useState(false);

  // Upcoming deadlines (next 7 days) — only active cards
  const upcomingDeadlines = useMemo(() => {
    const now = new Date();
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    return allMyCards
      .filter(
        (v) =>
          !isCardCompleted(v) &&
          v.due_date &&
          new Date(v.due_date) >= now &&
          new Date(v.due_date) <= weekFromNow,
      )
      .sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime());
  }, [allMyCards]);

  // Active tasks count
  const activeTaskCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);

  return (
    <div className="grid grid-cols-[1fr_360px] gap-4 min-h-full">
      {/* ── Left column ── */}
      <div className="flex flex-col gap-4 min-h-0">
        {/* Stats row — 4 cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <div className="bg-white rounded-xl border border-gray-200 px-4 py-3">
            <div className="flex items-center gap-2 mb-1">
              <LayoutGrid className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-xs text-gray-500">Active Cards</span>
            </div>
            <p className="text-2xl font-semibold text-gray-900">{kanbanLoading ? "–" : activeCardsCount}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 px-4 py-3">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-xs text-gray-500">Overdue</span>
            </div>
            <p className={`text-2xl font-semibold ${overdueCount > 0 ? "text-red-600" : "text-gray-900"}`}>
              {kanbanLoading ? "–" : overdueCount}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 px-4 py-3">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-xs text-gray-500">Completed</span>
            </div>
            <p className="text-2xl font-semibold text-gray-900">{kanbanLoading ? "–" : totalCompletedCount}</p>
            <p className="text-[10px] text-gray-400">{completedThisMonth.length} this month</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 px-4 py-3">
            <div className="flex items-center gap-2 mb-1">
              <CheckSquare className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-xs text-gray-500">Open Tasks</span>
            </div>
            <p className="text-2xl font-semibold text-gray-900">{activeTaskCount}</p>
          </div>
        </div>
          {/* My Cards — grows to fill */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col min-h-0 flex-1">
            <div className="px-5 py-4 border-b border-gray-100 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="h-4 w-4 text-gray-500" />
                  <h3 className="text-sm font-semibold">My Cards</h3>
                </div>
                <div className="flex items-center gap-2">
                  {myCards.length > 0 && (
                    <span className="text-xs font-medium text-white bg-gray-900 px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                      {myCards.length}
                    </span>
                  )}
                  <button
                    onClick={() => router.push("/dashboard/board")}
                    className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    View board &rarr;
                  </button>
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto min-h-0">
              {kanbanLoading ? (
                <div className="p-4 space-y-3">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-14 bg-gray-100 rounded animate-pulse" />
                  ))}
                </div>
              ) : myCards.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full py-8 px-4">
                  <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                    <CheckCircle2 className="h-5 w-5 text-gray-400" />
                  </div>
                  <p className="text-sm font-medium text-gray-900 mb-1">No cards assigned</p>
                  <p className="text-xs text-gray-500 text-center">
                    Board cards assigned to you will appear here
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {myCards.map((video) => {
                    const isOverdue = video.due_date && new Date(video.due_date) < new Date();
                    const checklistProgress =
                      video.checklist_stats && video.checklist_stats.total > 0
                        ? Math.round(
                            (video.checklist_stats.completed / video.checklist_stats.total) * 100,
                          )
                        : null;
                    const statusDuration = timeInStatus(video.updated_at);
                    const visibleLabels = (video.labels || []).filter((l) => l.label).slice(0, 3);
                    const visibleAssignees = (video.assignees || []).filter((a) => a.user).slice(0, 3);
                    const overflowAssignees = (video.assignees || []).length - 3;

                    return (
                      <div
                        key={video.id}
                        className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => setSelectedVideoId(video.id)}
                      >
                        {/* Row 1: Title + assignees */}
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-gray-900 truncate flex-1 min-w-0">
                            {video.title}
                          </p>
                          {visibleAssignees.length > 0 && (
                            <div className="flex -space-x-1.5 shrink-0">
                              {visibleAssignees.map((a) => (
                                <AvatarImage
                                  key={a.user_id}
                                  src={a.user?.avatar_url}
                                  alt={a.user?.full_name || a.user?.email || ""}
                                  fallbackText={a.user?.full_name || a.user?.email?.split("@")[0]}
                                  size="xs"
                                  className="h-5 w-5 text-[8px] border-[1.5px] border-white"
                                />
                              ))}
                              {overflowAssignees > 0 && (
                                <div className="h-5 w-5 rounded-full border-[1.5px] border-white bg-gray-100 flex items-center justify-center">
                                  <span className="text-[8px] font-medium text-gray-500">+{overflowAssignees}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Row 2: Description preview */}
                        {video.description && (
                          <p className="text-xs text-gray-500 line-clamp-1 mt-1">{video.description}</p>
                        )}

                        {/* Row 3: Status + duration + deadline + priority + comments + labels */}
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600">
                            {video.status}
                          </span>
                          {statusDuration && (
                            <span className="text-[10px] text-gray-400">{statusDuration} in stage</span>
                          )}
                          {video.due_date && (
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] ${
                                isOverdue ? "text-red-600 font-medium" : "text-gray-500"
                              }`}
                            >
                              <Calendar className="h-3 w-3" />
                              {isOverdue ? "Overdue · " : ""}
                              {new Date(video.due_date).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                              })}
                            </span>
                          )}
                          {video.priority && video.priority !== "none" && (
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              video.priority === "urgent" ? "bg-red-50 text-red-600" :
                              video.priority === "high" ? "bg-orange-50 text-orange-600" :
                              video.priority === "medium" ? "bg-yellow-50 text-yellow-700" :
                              "bg-gray-50 text-gray-500"
                            }`}>
                              {video.priority}
                            </span>
                          )}
                          {video.comment_count && video.comment_count > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[10px] text-gray-400">
                              <MessageSquare className="h-3 w-3" />
                              {video.comment_count}
                            </span>
                          ) : null}
                          {visibleLabels.map((l) => (
                            <span
                              key={l.id}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-600"
                            >
                              {l.label!.name}
                            </span>
                          ))}
                        </div>

                        {/* Row 4: Checklist progress */}
                        {checklistProgress !== null && (
                          <div className="mt-2 flex items-center gap-2">
                            <CheckSquare className="h-3 w-3 text-gray-400 shrink-0" />
                            <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gray-900 rounded-full transition-all"
                                style={{ width: `${checklistProgress}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-gray-500 shrink-0">
                              {video.checklist_stats!.completed}/{video.checklist_stats!.total}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Collapsible Completed This Month */}
            {completedThisMonth.length > 0 && (
              <div className="border-t border-gray-100 shrink-0">
                <button
                  type="button"
                  className="w-full px-4 py-2.5 flex items-center gap-2 text-xs text-gray-500 hover:bg-gray-50 transition-colors"
                  onClick={() => setShowCompleted((prev) => !prev)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span className="font-medium">Completed ({completedThisMonth.length}) this month</span>
                  <ChevronDown className={`h-3.5 w-3.5 ml-auto transition-transform ${showCompleted ? "rotate-180" : ""}`} />
                </button>
                {showCompleted && (
                  <div className="max-h-[160px] overflow-y-auto border-t border-gray-50">
                    <div className="divide-y divide-gray-100">
                      {completedThisMonth.slice(0, 10).map((video) => (
                        <div
                          key={video.id}
                          className="px-4 py-2.5 hover:bg-gray-50 cursor-pointer transition-colors"
                          onClick={() => router.push(`/dashboard/board?video=${video.id}`)}
                        >
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {video.title}
                            </p>
                            <p className="text-xs text-gray-500 shrink-0 ml-4">
                              {new Date(
                                (video as any).completed_at || (video as any).updated_at,
                              ).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                              })}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom row: Upcoming Deadlines + Recent Activity */}
          <div className="grid grid-cols-2 gap-4 shrink-0">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-gray-100 shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-gray-500" />
                    <h3 className="text-sm font-semibold">Upcoming Deadlines</h3>
                  </div>
                  <button
                    onClick={() => router.push("/dashboard/calendar")}
                    className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    Calendar &rarr;
                  </button>
                </div>
              </div>
              <div className="max-h-[200px] overflow-y-auto">
                {kanbanLoading ? (
                  <div className="p-4 space-y-3">
                    {[...Array(2)].map((_, i) => (
                      <div key={i} className="h-10 bg-gray-100 rounded animate-pulse" />
                    ))}
                  </div>
                ) : upcomingDeadlines.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-6 px-4">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                      <Calendar className="h-4 w-4 text-gray-400" />
                    </div>
                    <p className="text-xs font-medium text-gray-900">No upcoming deadlines</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">Next 7 days are clear</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {upcomingDeadlines.map((video) => {
                      const due = new Date(video.due_date!);
                      const now = new Date();
                      const daysUntil = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

                      return (
                        <div
                          key={video.id}
                          className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                          onClick={() => router.push(`/dashboard/board?video=${video.id}`)}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">{video.title}</p>
                              <p className="text-[10px] text-gray-500">{video.status}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs font-medium text-gray-700">
                                {due.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                              </p>
                              <p className={`text-[10px] ${daysUntil <= 1 ? "text-amber-600" : "text-gray-400"}`}>
                                {daysUntil === 0 ? "Today" : daysUntil === 1 ? "Tomorrow" : `In ${daysUntil}d`}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-gray-100 shrink-0">
                <div className="flex items-center gap-2">
                  <Inbox className="h-4 w-4 text-gray-500" />
                  <h3 className="text-sm font-semibold">Recent Activity</h3>
                </div>
              </div>
              <div className="flex-1 flex flex-col items-center justify-center py-6 px-4 text-center">
                <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                  <Clock className="h-4 w-4 text-gray-400" />
                </div>
                <p className="text-xs font-medium text-gray-900">Coming soon</p>
                <p className="text-[10px] text-gray-400 mt-0.5">Activity feed for your cards</p>
              </div>
            </div>
          </div>
      </div>

      {/* ── Right sidebar — full height, 50/50 Inbox + Tasks ── */}
      <div className="flex flex-col gap-4 min-h-0">
        {/* Inbox */}
        <div className="flex-1 min-h-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Inbox className="h-4 w-4 text-gray-500" />
                <h3 className="text-sm font-semibold">Inbox</h3>
              </div>
              {visibleInboxItems.length > 0 ? (
                <span className="text-xs font-medium text-white bg-[#2563EB] px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                  {visibleInboxItems.length}
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto min-h-0">
            {kanbanLoading ? (
              <div className="p-4 space-y-3">
                {[...Array(2)].map((_, i) => (
                  <div key={i} className="h-12 bg-gray-100 rounded animate-pulse" />
                ))}
              </div>
            ) : visibleInboxItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-6 px-4">
                <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                  <CheckSquare className="h-4 w-4 text-gray-400" />
                </div>
                <p className="text-xs font-medium text-gray-900">All caught up!</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {visibleInboxItems.slice(0, 10).map((item) => (
                  <div
                    key={item.id}
                    className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                    onClick={() => onInboxItemClick(item)}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 h-7 w-7 rounded-lg flex items-center justify-center shrink-0 bg-blue-50">
                        {item.type === "overdue" && <AlertCircle className="h-3.5 w-3.5 text-[#2563EB]" />}
                        {item.type === "due_soon" && <Clock className="h-3.5 w-3.5 text-[#2563EB]" />}
                        {item.type === "deadline_reminder" && <Clock className="h-3.5 w-3.5 text-[#2563EB]" />}
                        {item.type === "incomplete_checklist" && <CheckSquare className="h-3.5 w-3.5 text-[#2563EB]" />}
                        {item.type === "needs_review" && <Eye className="h-3.5 w-3.5 text-[#2563EB]" />}
                        {item.type === "new_comment" && <MessageSquare className="h-3.5 w-3.5 text-[#2563EB]" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-gray-500 truncate">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* My Tasks */}
        <div className="flex-1 min-h-0">
          <MyTasksWidget tasks={tasks} onAdd={addTask} onToggle={toggleTask} onDelete={deleteTask} onEdit={editTask} members={members} currentUserId={userId ?? ""} />
        </div>
      </div>

      {/* Card detail modal */}
      {selectedVideoId && (
        <VideoDetailModal
          open={!!selectedVideoId}
          onOpenChange={(open) => { if (!open) setSelectedVideoId(null); }}
          projectId={projectId}
          videoId={selectedVideoId}
          onSuccess={() => { setSelectedVideoId(null); onRefresh?.(); }}
          onOpenInBoard={() => {
            const vid = selectedVideoId;
            const video = kanbanVideos.find((v) => v.id === vid);
            setSelectedVideoId(null);
            const params = new URLSearchParams();
            if (vid) params.set("video", vid);
            if (video?.board_id) params.set("board", video.board_id);
            router.push(`/dashboard/board?${params.toString()}`);
          }}
        />
      )}
    </div>
  );
}
