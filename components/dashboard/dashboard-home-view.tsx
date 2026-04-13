"use client";

import { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Clock,
  CheckSquare,
  Eye,
  MessageSquare,
  BarChart3,
  Plus,
  Settings,
  CheckCircle2,
  TrendingUp,
  LayoutGrid,
  Calendar,
  ArrowRight,
} from "lucide-react";
import dynamic from "next/dynamic";
import { apiFetch } from "@/lib/api-client";
import { MyTasksWidget } from "@/components/tasks/my-tasks-widget";
import { useTasks } from "@/hooks/use-tasks";
import type { TaskListMember } from "@/components/tasks/task-list";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { PlatformAnalyticsChart, PLATFORM_COLORS, type PlatformStat } from "@/components/dashboard/platform-analytics-chart";
import { SocialPlatform, SocialConnection, SocialChannelStats, PLATFORM_CONFIGS, formatNumber, formatRevenue, ALL_PLATFORMS } from "@/lib/types/social.types";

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
  // Platform analytics
  chartStats?: PlatformStat[];
  connectedPlatforms?: SocialPlatform[];
  socialLoading?: boolean;
  hasAdminView?: boolean;
  // Full analytics data
  connections?: SocialConnection[];
  stats?: Record<string, SocialChannelStats>;
  onConnectPlatform?: () => void;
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
  chartStats = [],
  connectedPlatforms = [],
  socialLoading = false,
  hasAdminView = false,
  connections = [],
  stats = {},
  onConnectPlatform,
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
      .catch(() => { });
    return () => { cancelled = true; };
  }, [projectId]);



  // Visible inbox items
  const visibleInboxItems = useMemo(
    () => (inboxItems ?? []).filter((item) => !dismissedInboxIds.has(item.id)),
    [inboxItems, dismissedInboxIds],
  );

  // ── Member view computations ──
  const myCards = useMemo(() => {
    if (hasAdminView) return [];
    if (!userId) return kanbanVideos;
    return kanbanVideos.filter((v) =>
      v.assignees?.some((a) => a.user_id === userId),
    );
  }, [kanbanVideos, userId, hasAdminView]);

  const completedThisMonth = useMemo(() => {
    if (hasAdminView) return [];
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    const userCompleted = userId
      ? completedVideos.filter((v) => v.assignees?.some((a) => a.user_id === userId))
      : completedVideos;
    return userCompleted.filter((v) => {
      const d = new Date((v as any).completed_at || (v as any).updated_at);
      return d >= monthStart && d <= monthEnd;
    });
  }, [completedVideos, userId, hasAdminView]);

  const onTimePercent = useMemo(() => {
    if (hasAdminView) return null;
    const withDueDate = completedThisMonth.filter((v) => v.due_date);
    if (withDueDate.length === 0) return null;
    const onTime = withDueDate.filter((v) => {
      const completedAt = new Date((v as any).completed_at || (v as any).updated_at);
      const dueDate = new Date(v.due_date!);
      return completedAt <= dueDate;
    });
    return Math.round((onTime.length / withDueDate.length) * 100);
  }, [completedThisMonth, hasAdminView]);

  const overdueCount = useMemo(() => {
    if (hasAdminView) return 0;
    const now = new Date();
    return myCards.filter((v) => v.due_date && new Date(v.due_date) < now).length;
  }, [myCards, hasAdminView]);

  const platformNames: Record<SocialPlatform, string> = {
    youtube: "YouTube",
    instagram: "Instagram",
    tiktok: "TikTok",
    facebook: "Facebook",
    twitter: "X (Twitter)",
  };

  const hasConnections = connections.length > 0;


  return (
    <div className="flex flex-col gap-4 min-h-full">
      {/* ═══ Admin: Analytics Card ═══ */}
      {hasAdminView && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
          {socialLoading ? (
            <div className="px-5 pt-3">
              <div className="flex items-center gap-2 mb-4">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-7 w-20 rounded-md" />
                ))}
              </div>
              <Skeleton className="h-[320px] w-full rounded-lg" />
            </div>
          ) : !hasConnections ? (
            <div className="flex flex-col items-center justify-center py-16">
              <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                <BarChart3 className="h-6 w-6 text-gray-400" />
              </div>
              <p className="text-sm font-medium text-gray-900 mb-1">No channels connected</p>
              <p className="text-xs text-gray-500 text-center mb-4 max-w-xs">
                Connect your social accounts to track performance metrics and audience growth.
              </p>
              {onConnectPlatform && (
                <Button
                  size="sm"
                  className="gap-2 bg-gray-900 hover:bg-gray-800 text-white text-xs"
                  onClick={onConnectPlatform}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Connect Platform
                </Button>
              )}
            </div>
          ) : (
            <div className="h-[400px]">
              <PlatformAnalyticsChart
                stats={chartStats}
                allPlatforms={ALL_PLATFORMS}
                connectedPlatforms={connectedPlatforms}
                socialConnections={connections}
                latestStatsByConnection={stats}
                toolbarActions={
                  <>
                    {onConnectPlatform && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1.5 text-xs text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                        onClick={onConnectPlatform}
                      >
                        <Settings className="h-3.5 w-3.5" />
                        Manage
                      </Button>
                    )}
                    <Link
                      href="/analytics"
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                    >
                      View all
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                    <span className="mx-1 h-4 w-px bg-gray-200" aria-hidden />
                  </>
                }
              />
            </div>
          )}

          {/* Channel Breakdown */}
          {hasConnections && !socialLoading && connections.length > 0 && (
            <div className="border-t border-gray-100 bg-gray-50/40">
              <div className="px-5 pt-3 pb-2 flex items-center gap-2">
                <h3 className="text-[11px] font-semibold text-gray-500 uppercase tracking-[0.08em]">
                  Channel Breakdown
                </h3>
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-gray-200/70 text-[10px] font-semibold text-gray-600 tabular-nums">
                  {connections.length}
                </span>
              </div>

              {/* Column headers */}
              <div className="px-5 pb-1.5 flex items-center gap-4">
                <div className="w-[200px] shrink-0">
                  <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">Channel</span>
                </div>
                <div className="flex-1 grid grid-cols-4 gap-4">
                  {(["Followers", "Content", "Views", "Revenue"]).map((label) => (
                    <span key={label} className="text-[10px] font-medium text-gray-400 uppercase tracking-wider text-right">
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="px-3 pb-3 space-y-0.5">
                {connections.map((connection) => {
                  const stat = stats[connection.id];
                  const platform = connection.platform as SocialPlatform;
                  const platformColor = PLATFORM_COLORS[platform];
                  return (
                    <div
                      key={connection.id}
                      className="group px-3 py-2.5 flex items-center gap-4 rounded-lg hover:bg-white hover:shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0 w-[200px] shrink-0">
                        <div className="relative shrink-0">
                          {connection.platform_avatar_url ? (
                            <img
                              src={connection.platform_avatar_url}
                              alt={connection.platform_username || platformNames[platform]}
                              width={32}
                              height={32}
                              className="h-8 w-8 rounded-full object-cover ring-1 ring-gray-200/80"
                            />
                          ) : (
                            <div
                              className="h-8 w-8 rounded-full flex items-center justify-center text-white text-[11px] font-semibold ring-1 ring-gray-200/80"
                              style={{ backgroundColor: platformColor }}
                            >
                              {platformNames[platform]?.[0] || "?"}
                            </div>
                          )}
                          <span
                            className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-gray-50 group-hover:ring-white transition-colors"
                            style={{ backgroundColor: platformColor }}
                            aria-hidden
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-gray-900 truncate leading-tight">
                            {connection.platform_username || platformNames[platform]}
                          </p>
                          <p className="text-[11px] text-gray-400 leading-tight mt-0.5">{platformNames[platform]}</p>
                        </div>
                      </div>
                      <div className="flex-1 grid grid-cols-4 gap-4">
                        <p className="text-sm font-semibold text-gray-900 text-right tabular-nums">
                          {formatNumber(stat?.subscribers_count || 0)}
                        </p>
                        <p className="text-sm font-semibold text-gray-900 text-right tabular-nums">
                          {formatNumber(stat?.total_videos || 0)}
                        </p>
                        <p className="text-sm font-semibold text-gray-900 text-right tabular-nums">
                          {PLATFORM_CONFIGS[platform]?.hasViews !== false
                            ? formatNumber(stat?.total_views || 0)
                            : platform === "tiktok"
                              ? formatNumber(stat?.likes_count || 0)
                              : "—"}
                        </p>
                        <div className="text-right">
                          {PLATFORM_CONFIGS[platform]?.revenueIsEstimated ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <p className="text-sm font-semibold text-gray-900 cursor-help underline decoration-dotted decoration-gray-300 tabular-nums">
                                  {formatRevenue(stat?.estimated_revenue || 0)}
                                </p>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p className="text-xs">Estimated (not provided by platform)</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <p className="text-sm font-semibold text-gray-900 tabular-nums">
                              {formatRevenue(stat?.estimated_revenue || 0)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ Member: Stat Cards ═══ */}
      {!hasAdminView && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {kanbanLoading ? (
            [...Array(4)].map((_, i) => (
              <div key={i} className="bg-white rounded-lg p-3 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <Skeleton className="h-3 w-20 mb-3" />
                <Skeleton className="h-7 w-14" />
              </div>
            ))
          ) : (
            <>
              <div className="bg-white rounded-lg p-3 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Active Cards</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{myCards.length}</p>
                  </div>
                  <div className="h-7 w-7 rounded-lg bg-gray-50 flex items-center justify-center">
                    <LayoutGrid size={13} className="text-gray-400" />
                  </div>
                </div>
              </div>
              <div className="bg-white rounded-lg p-3 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Completed This Month</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{completedThisMonth.length}</p>
                  </div>
                  <div className="h-7 w-7 rounded-lg bg-gray-50 flex items-center justify-center">
                    <CheckCircle2 size={13} className="text-gray-400" />
                  </div>
                </div>
              </div>
              <div className="bg-white rounded-lg p-3 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">On Time</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{onTimePercent !== null ? `${onTimePercent}%` : "—"}</p>
                  </div>
                  <div className="h-7 w-7 rounded-lg bg-gray-50 flex items-center justify-center">
                    <TrendingUp size={13} className="text-gray-400" />
                  </div>
                </div>
              </div>
              <div className="bg-white rounded-lg p-3 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Overdue</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{overdueCount}</p>
                  </div>
                  <div className="h-7 w-7 rounded-lg bg-gray-50 flex items-center justify-center">
                    <AlertCircle size={13} className="text-gray-400" />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══ Member: My Cards + Inbox + Tasks (3-col) ═══ */}
      {!hasAdminView && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[400px]">
          {/* My Cards */}
          <div className="lg:col-span-2 min-h-0 flex flex-col bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-gray-100 shrink-0 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LayoutGrid className="h-4 w-4 text-gray-500" />
                <h3 className="text-sm font-semibold text-gray-900">My Cards</h3>
              </div>
              {myCards.length > 0 && (
                <span className="text-xs font-medium text-white bg-gray-900 px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                  {myCards.length}
                </span>
              )}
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
                  <p className="text-xs text-gray-500 text-center">Board cards assigned to you will appear here</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {myCards.map((video) => {
                    const isOverdue = video.due_date && new Date(video.due_date) < new Date();
                    const checklistProgress =
                      video.checklist_stats && video.checklist_stats.total > 0
                        ? Math.round((video.checklist_stats.completed / video.checklist_stats.total) * 100)
                        : null;
                    return (
                      <div
                        key={video.id}
                        className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => router.push(`/board?video=${video.id}`)}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{video.title}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                              {video.status}
                            </span>
                            {video.due_date && (
                              <span className={`inline-flex items-center gap-1 text-xs ${isOverdue ? "text-red-600" : "text-gray-500"}`}>
                                <Calendar className="h-3 w-3" />
                                {new Date(video.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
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
                              <span className="text-xs text-gray-500 shrink-0">
                                {video.checklist_stats!.completed}/{video.checklist_stats!.total}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right column: Inbox + Tasks stacked */}
          <div className="flex flex-col gap-4 min-h-0">
            {/* Inbox */}
            <div className="flex flex-col bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden max-h-[240px]">
              <div className="px-4 py-2.5 border-b border-gray-100 shrink-0 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900">Inbox</h3>
                {visibleInboxItems.length > 0 && (
                  <span className="text-xs font-bold text-white bg-[#2563EB] px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                    {visibleInboxItems.length}
                  </span>
                )}
              </div>
              <div className="flex-1 overflow-y-auto min-h-0">
                {kanbanLoading ? (
                  <div className="divide-y divide-gray-100">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="px-5 py-3 flex items-start gap-2.5">
                        <Skeleton className="h-6 w-6 rounded-lg shrink-0 mt-0.5" />
                        <div className="flex-1 space-y-1.5">
                          <Skeleton className="h-3 w-3/4" />
                          <Skeleton className="h-2.5 w-1/2" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : visibleInboxItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-6">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                      <CheckSquare className="h-4 w-4 text-gray-400" />
                    </div>
                    <p className="text-xs font-medium text-gray-500">All caught up</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {visibleInboxItems.slice(0, 8).map((item) => (
                      <div
                        key={item.id}
                        className="px-5 py-2.5 hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => onInboxItemClick(item)}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 h-6 w-6 rounded-lg flex items-center justify-center shrink-0 bg-blue-50">
                            {item.type === "overdue" && <AlertCircle className="h-3 w-3 text-[#2563EB]" />}
                            {item.type === "due_soon" && <Clock className="h-3 w-3 text-[#2563EB]" />}
                            {item.type === "deadline_reminder" && <Clock className="h-3 w-3 text-[#2563EB]" />}
                            {item.type === "incomplete_checklist" && <CheckSquare className="h-3 w-3 text-[#2563EB]" />}
                            {item.type === "needs_review" && <Eye className="h-3 w-3 text-[#2563EB]" />}
                            {item.type === "new_comment" && <MessageSquare className="h-3 w-3 text-[#2563EB]" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-gray-900 truncate">{item.title}</p>
                            <p className="text-xs text-gray-500 truncate mt-0.5">{item.subtitle}</p>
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
        </div>
      )}

      {/* ═══ Admin: Inbox + My Tasks (50/50) ═══ */}
      {hasAdminView && (
        <div className="grid grid-cols-2 gap-4 min-h-[360px]">
          {/* Inbox */}
          <div className="min-h-0 flex flex-col bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-gray-100 shrink-0 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">Inbox</h3>
              {visibleInboxItems.length > 0 && (
                <span className="text-xs font-bold text-white bg-[#2563EB] px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                  {visibleInboxItems.length}
                </span>
              )}
            </div>
            <div className="flex-1 overflow-y-auto min-h-0">
              {kanbanLoading ? (
                <div className="divide-y divide-gray-100">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="px-5 py-3 flex items-start gap-2.5">
                      <Skeleton className="h-6 w-6 rounded-lg shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-3 w-3/4" />
                        <Skeleton className="h-2.5 w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : visibleInboxItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full py-8">
                  <div className="h-7 w-7 rounded-lg bg-gray-50 flex items-center justify-center mb-2">
                    <CheckSquare className="h-4 w-4 text-gray-400" />
                  </div>
                  <p className="text-xs font-medium text-gray-500">All caught up</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {visibleInboxItems.slice(0, 12).map((item) => (
                    <div
                      key={item.id}
                      className="px-5 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                      onClick={() => onInboxItemClick(item)}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 h-6 w-6 rounded-lg flex items-center justify-center shrink-0 bg-blue-50">
                          {item.type === "overdue" && <AlertCircle className="h-3 w-3 text-[#2563EB]" />}
                          {item.type === "due_soon" && <Clock className="h-3 w-3 text-[#2563EB]" />}
                          {item.type === "deadline_reminder" && <Clock className="h-3 w-3 text-[#2563EB]" />}
                          {item.type === "incomplete_checklist" && <CheckSquare className="h-3 w-3 text-[#2563EB]" />}
                          {item.type === "needs_review" && <Eye className="h-3 w-3 text-[#2563EB]" />}
                          {item.type === "new_comment" && <MessageSquare className="h-3 w-3 text-[#2563EB]" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-gray-900 truncate">{item.title}</p>
                          <p className="text-xs text-gray-500 truncate mt-0.5">{item.subtitle}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* My Tasks */}
          <div className="min-h-0">
            <MyTasksWidget tasks={tasks} onAdd={addTask} onToggle={toggleTask} onDelete={deleteTask} onEdit={editTask} members={members} currentUserId={userId ?? ""} />
          </div>
        </div>
      )}

      {/* Card detail modal */}
      {selectedVideoId && (
        <VideoDetailModal
          open={!!selectedVideoId}
          onOpenChange={(open) => { if (!open) setSelectedVideoId(null); }}
          projectId={projectId}
          videoId={selectedVideoId}
          boardId={kanbanVideos.find((v) => v.id === selectedVideoId)?.board_id}
          initialVideo={kanbanVideos.find((v) => v.id === selectedVideoId) as any}
          onSuccess={() => { setSelectedVideoId(null); onRefresh?.(); }}
          onOpenInBoard={() => {
            const vid = selectedVideoId;
            const video = kanbanVideos.find((v) => v.id === vid);
            setSelectedVideoId(null);
            const params = new URLSearchParams();
            if (vid) params.set("video", vid);
            if (video?.board_id) params.set("board", video.board_id);
            router.push(`/board?${params.toString()}`);
          }}
        />
      )}
    </div>
  );
}
