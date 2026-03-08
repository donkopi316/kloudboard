"use client";

import { useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  TrendingUp,
  AlertCircle,
  Calendar,
  Inbox,
  Clock,
  CheckSquare,
  Eye,
  MessageSquare,
  LayoutGrid,
} from "lucide-react";
import { MyTasksWidget } from "@/components/tasks/my-tasks-widget";
import { useTasks } from "@/hooks/use-tasks";
import { apiFetch } from "@/lib/api-client";
import type { TaskListMember } from "@/components/tasks/task-list";

interface KanbanVideo {
  id: string;
  title: string;
  status: string;
  is_completed?: boolean;
  is_archived?: boolean;
  due_date?: string;
  checklist_stats?: { total: number; completed: number };
  comment_count?: number;
  assignees?: Array<{
    user_id: string;
    user?: { email: string; full_name?: string; avatar_url?: string };
  }>;
}

interface InboxItem {
  id: string;
  type: "overdue" | "due_soon" | "incomplete_checklist" | "needs_review" | "new_comment" | "deadline_reminder";
  title: string;
  subtitle: string;
  videoId: string;
  priority: number;
}

interface FreelancerHomeViewProps {
  userId?: string;
  projectId: string;
  kanbanVideos: KanbanVideo[];
  completedVideos: KanbanVideo[];
  kanbanLoading: boolean;
  inboxItems: InboxItem[];
  onInboxItemClick: (item: InboxItem) => void;
  dismissedInboxIds: Set<string>;
}

export function FreelancerHomeView({
  userId,
  projectId,
  kanbanVideos,
  completedVideos,
  kanbanLoading,
  inboxItems,
  onInboxItemClick,
  dismissedInboxIds,
}: FreelancerHomeViewProps) {
  const router = useRouter();
  const { tasks, addTask, toggleTask, deleteTask, editTask } = useTasks(userId ?? "");
  const [members, setMembers] = useState<TaskListMember[]>([]);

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

  // Filter cards assigned to current user
  const myCards = useMemo(() => {
    if (!userId) return kanbanVideos;
    return kanbanVideos.filter((v) =>
      v.assignees?.some((a) => a.user_id === userId),
    );
  }, [kanbanVideos, userId]);

  // Completed cards this month assigned to current user
  const completedThisMonth = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const userCompleted = userId
      ? completedVideos.filter((v) =>
          v.assignees?.some((a) => a.user_id === userId),
        )
      : completedVideos;

    return userCompleted.filter((v) => {
      const d = new Date((v as any).completed_at || (v as any).updated_at);
      return d >= monthStart && d <= monthEnd;
    });
  }, [completedVideos, userId]);

  // On-time percentage: completed cards with a due_date that were completed on or before it
  const onTimePercent = useMemo(() => {
    const withDueDate = completedThisMonth.filter((v) => v.due_date);
    if (withDueDate.length === 0) return null;
    const onTime = withDueDate.filter((v) => {
      const completedAt = new Date((v as any).completed_at || (v as any).updated_at);
      const dueDate = new Date(v.due_date!);
      return completedAt <= dueDate;
    });
    return Math.round((onTime.length / withDueDate.length) * 100);
  }, [completedThisMonth]);

  // Overdue count: active assigned cards past due_date
  const overdueCount = useMemo(() => {
    const now = new Date();
    return myCards.filter((v) => v.due_date && new Date(v.due_date) < now).length;
  }, [myCards]);

  // Visible inbox items (not dismissed)
  const visibleInboxItems = useMemo(
    () => inboxItems.filter((item) => !dismissedInboxIds.has(item.id)),
    [inboxItems, dismissedInboxIds],
  );

  return (
    <div className="h-full flex flex-col gap-4">
      {/* Top row: Stat Cards (3/4) + Inbox (1/4) */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 shrink-0">
        {/* Stat Cards */}
        <div className="lg:col-span-3">
          {kanbanLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-xl p-6 shadow-sm border border-gray-200 animate-pulse"
                >
                  <div className="h-4 bg-gray-200 rounded w-24 mb-3"></div>
                  <div className="h-8 bg-gray-200 rounded w-20"></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                      Active Cards
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                      {myCards.length}
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                    <LayoutGrid size={16} className="text-muted-foreground" />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                      Completed This Month
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                      {completedThisMonth.length}
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                    <CheckCircle2 size={16} className="text-muted-foreground" />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                      On Time
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                      {onTimePercent !== null ? `${onTimePercent}%` : "—"}
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                    <TrendingUp size={16} className="text-muted-foreground" />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                      Overdue
                    </p>
                    <p className="text-2xl font-bold text-foreground">
                      {overdueCount}
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                    <AlertCircle size={16} className="text-muted-foreground" />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Inbox - top of right column */}
        <div>
          {kanbanLoading ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100">
                <div className="h-4 bg-gray-200 rounded w-20 animate-pulse"></div>
              </div>
              <div className="p-4">
                <div className="space-y-3">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="h-12 bg-gray-100 rounded animate-pulse"></div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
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
              <div className="max-h-[200px] overflow-y-auto">
                {visibleInboxItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-6 px-4">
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
          )}
        </div>
      </div>

      {/* Main content row: My Cards (3/4) + My Tasks (1/4) — fills remaining height */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Left: My Cards + Recently Completed */}
        <div className="lg:col-span-3 flex flex-col gap-4 min-h-0">
          {/* My Cards (fills available space) */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col flex-1 min-h-0">
            <div className="px-5 py-4 border-b border-gray-100 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="h-4 w-4 text-gray-500" />
                  <h3 className="text-sm font-semibold">My Cards</h3>
                </div>
                {myCards.length > 0 && (
                  <span className="text-xs font-medium text-white bg-gray-900 px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                    {myCards.length}
                  </span>
                )}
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

                    return (
                      <div
                        key={video.id}
                        className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => router.push(`/board?video=${video.id}`)}
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {video.title}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-700">
                                {video.status}
                              </span>
                              {video.due_date && (
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] ${
                                    isOverdue ? "text-red-600" : "text-gray-500"
                                  }`}
                                >
                                  <Calendar className="h-3 w-3" />
                                  {new Date(video.due_date).toLocaleDateString("en-US", {
                                    month: "short",
                                    day: "numeric",
                                  })}
                                </span>
                              )}
                            </div>
                            {checklistProgress !== null && (
                              <div className="mt-2 flex items-center gap-2">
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
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Recently Completed */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden shrink-0">
            <div className="px-5 py-4 border-b border-gray-100 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-gray-500" />
                  <h3 className="text-sm font-semibold">Recently Completed</h3>
                </div>
                {completedThisMonth.length > 0 && (
                  <span className="text-xs text-gray-500">
                    {completedThisMonth.length} this month
                  </span>
                )}
              </div>
            </div>
            <div>
              {completedThisMonth.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-6 px-4">
                  <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                    <CheckCircle2 className="h-4 w-4 text-gray-400" />
                  </div>
                  <p className="text-xs font-medium text-gray-900">No completed cards</p>
                  <p className="text-[11px] text-gray-500 text-center">
                    Completed cards this month will appear here
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {completedThisMonth.slice(0, 10).map((video) => (
                    <div
                      key={video.id}
                      className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                      onClick={() => router.push(`/board?video=${video.id}`)}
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
              )}
            </div>
          </div>
        </div>

        {/* Right: My Tasks (fills remaining height) */}
        <div className="min-h-0">
          <MyTasksWidget tasks={tasks} onAdd={addTask} onToggle={toggleTask} onDelete={deleteTask} onEdit={editTask} members={members} currentUserId={userId ?? ""} />
        </div>
      </div>
    </div>
  );
}
