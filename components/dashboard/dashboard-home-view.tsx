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
  ArrowUpRight,
  ArrowDownRight,
  BarChart3,
  ChevronRight,
} from "lucide-react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Area,
  AreaChart,
  Tooltip as RechartsTooltip,
} from "recharts";
import dynamic from "next/dynamic";

import { apiFetch } from "@/lib/api-client";
import { MyTasksWidget } from "@/components/tasks/my-tasks-widget";
import { useTasks } from "@/hooks/use-tasks";
import type { TaskListMember } from "@/components/tasks/task-list";

import { AvatarImage } from "@/components/ui/avatar-image";
import { type PlatformStat, PLATFORM_COLORS, PLATFORM_LABELS } from "@/components/dashboard/platform-analytics-chart";
import { SocialPlatform } from "@/lib/types/social.types";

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
  onInboxItemClick: (item: InboxItem) => void;
  onRefresh?: () => void;
  // Platform analytics
  chartStats?: PlatformStat[];
  connectedPlatforms?: SocialPlatform[];
  socialLoading?: boolean;
  hasAdminView?: boolean;
}

/** Simple analytics preview for the dashboard — shows the chart + "View all" link */
function AnalyticsPreviewCard({
  stats,
  connectedPlatforms,
  loading,
}: {
  stats: PlatformStat[];
  connectedPlatforms: SocialPlatform[];
  loading: boolean;
}) {
  const router = useRouter();

  // Build chart data from historical stats.
  // The backend stores monthly rows (period_start set) and snapshot rows (period_start null).
  // We bucket by month and only show months that have real data — no fabricated growth.
  const { chartData, headlineValue, percentChange, platforms } = useMemo(() => {
    if (!stats.length || !connectedPlatforms.length) {
      return { chartData: [], headlineValue: 0, percentChange: null, platforms: connectedPlatforms };
    }

    const now = new Date();
    const yearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);

    // Separate historical rows (period_start set) from snapshots
    const historical = stats.filter(
      (s) => connectedPlatforms.includes(s.platform) && s.period_start && new Date(s.period_start) >= yearAgo
    );

    // Bucket by month — keep highest value per platform per month
    const buckets: Record<string, Record<string, number>> = {};
    historical.forEach((s) => {
      const d = new Date(s.period_start!);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!buckets[key]) buckets[key] = {};
      const val = s.subscribers_count || 0;
      if (!buckets[key][s.platform] || val > buckets[key][s.platform]) {
        buckets[key][s.platform] = val;
      }
    });

    const sortedKeys = Object.keys(buckets).sort();
    const hasHistory = sortedKeys.length >= 1;

    // Generate full range from first data point (or 12 months ago) to now
    let monthKeys: string[] = [];
    if (hasHistory) {
      const firstKey = sortedKeys[0];
      const [fy, fm] = firstKey.split("-").map(Number);
      const start = new Date(fy, fm - 1, 1);
      const cursor = new Date(start);
      while (cursor <= now) {
        monthKeys.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`);
        cursor.setMonth(cursor.getMonth() + 1);
      }
    }

    // Build chart points — interpolate nulls between known values for smooth lines
    const data = monthKeys.map((key) => {
      const [year, month] = key.split("-");
      const d = new Date(parseInt(year), parseInt(month) - 1);
      const label = d.toLocaleDateString("en-US", { month: "short" });
      const point: Record<string, any> = { date: label };
      connectedPlatforms.forEach((p) => {
        point[p] = buckets[key]?.[p] ?? null;
      });
      return point;
    });

    // Headline: latest known value per platform
    let latestSum = 0;
    let earliestSum = 0;
    connectedPlatforms.forEach((p) => {
      // Latest: scan from end
      for (let i = data.length - 1; i >= 0; i--) {
        if (data[i][p] != null) { latestSum += data[i][p]; break; }
      }
      // Earliest: scan from start
      for (let i = 0; i < data.length; i++) {
        if (data[i][p] != null) { earliestSum += data[i][p]; break; }
      }
    });

    // Also check all stats (including snapshots) for headline if no historical
    if (latestSum === 0) {
      connectedPlatforms.forEach((p) => {
        let best = 0;
        stats.filter((s) => s.platform === p).forEach((s) => {
          const val = s.subscribers_count || 0;
          if (val > best) best = val;
        });
        latestSum += best;
      });
    }

    const pct = earliestSum > 0 && earliestSum !== latestSum
      ? ((latestSum - earliestSum) / earliestSum) * 100
      : null;

    return { chartData: data, headlineValue: latestSum, percentChange: pct, platforms: connectedPlatforms };
  }, [stats, connectedPlatforms]);

  const formatValue = (value: number) => {
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
    return value.toLocaleString();
  };

  if (loading) {
    return (
      <div className="basis-1/2 min-h-0 bg-white rounded-xl shadow-sm border border-gray-200 flex items-center justify-center">
        <div className="space-y-3 w-full px-6">
          <div className="h-6 bg-gray-100 rounded animate-pulse w-1/3" />
          <div className="h-[180px] bg-gray-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (!connectedPlatforms.length) {
    return (
      <div className="basis-1/2 min-h-0 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col items-center justify-center px-4">
        <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mb-2">
          <BarChart3 className="h-5 w-5 text-gray-400" />
        </div>
        <p className="text-sm font-medium text-gray-900 mb-0.5">No channels connected</p>
        <p className="text-xs text-gray-500 text-center mb-3">Connect your social accounts to see analytics here.</p>
        <button
          onClick={() => router.push("/analytics")}
          className="text-xs font-medium text-[#2563EB] hover:underline"
        >
          Go to Analytics
        </button>
      </div>
    );
  }

  return (
    <div className="basis-1/2 min-h-0 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
      {/* Header */}
      <div className="flex items-center px-4 py-2.5 border-b border-gray-100 shrink-0">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-3.5 w-3.5 text-gray-500" />
          <h3 className="text-[11px] font-semibold">Channel Analytics</h3>
        </div>
      </div>

      {/* Headline + legend */}
      <div className="px-4 pt-3 pb-1">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-semibold text-gray-900 tracking-tight">
            {chartData.length > 0 ? formatValue(headlineValue) : "-"}
          </span>
          <span className="text-[10px] text-gray-400 font-medium">Followers</span>
          {percentChange !== null && (
            <span className={`inline-flex items-center gap-0.5 text-[10px] font-medium px-1 py-0.5 rounded ${percentChange >= 0 ? "text-emerald-700 bg-emerald-50" : "text-red-700 bg-red-50"
              }`}>
              {percentChange >= 0 ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
              {Math.abs(percentChange).toFixed(1)}%
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 mt-1.5">
          {platforms.map((platform) => (
            <div key={platform} className="flex items-center gap-1.5 text-[10px] text-gray-500">
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: PLATFORM_COLORS[platform] }}
              />
              {PLATFORM_LABELS[platform]}
            </div>
          ))}
        </div>
      </div>

      {/* Chart */}
      <div className="flex-1 min-h-0 px-2 pb-0">
        {chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <p className="text-xs text-gray-400">No data yet</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 4, right: 16, left: -20, bottom: 0 }}>
              <defs>
                {platforms.map((platform) => (
                  <linearGradient key={`g-${platform}`} id={`preview-gradient-${platform}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={PLATFORM_COLORS[platform]} stopOpacity={0.15} />
                    <stop offset="95%" stopColor={PLATFORM_COLORS[platform]} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: "#a1a1aa" }}
                tickLine={false}
                axisLine={false}
                dy={4}
                interval={chartData.length > 8 ? Math.floor(chartData.length / 5) : 0}
              />
              <YAxis
                domain={[0, (dataMax: number) => {
                  const padded = dataMax * 1.1;
                  if (padded >= 1000000) return Math.ceil(padded / 100000) * 100000;
                  if (padded >= 1000) return Math.ceil(padded / 1000) * 1000;
                  return Math.max(10, Math.ceil(padded));
                }]}
                tickFormatter={(v: number) => {
                  if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
                  if (v >= 1000) return `${(v / 1000).toFixed(0)}K`;
                  return `${v}`;
                }}
                tick={{ fontSize: 10, fill: "#a1a1aa" }}
                tickLine={false}
                axisLine={false}
                width={40}
              />
              <RechartsTooltip
                content={({ active, payload, label }: any) => {
                  if (!active || !payload?.length) return null;
                  const entries = payload.filter((e: any) => e.value !== null);
                  return (
                    <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-2 min-w-[140px]">
                      <p className="text-[10px] font-medium text-gray-500 mb-1">{label}</p>
                      {entries.map((entry: any, i: number) => (
                        <div key={i} className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: entry.color }} />
                            <span className="text-[10px] text-gray-600">{PLATFORM_LABELS[entry.dataKey as SocialPlatform]}</span>
                          </div>
                          <span className="text-[10px] font-semibold text-gray-900">{formatValue(entry.value)}</span>
                        </div>
                      ))}
                    </div>
                  );
                }}
              />
              {platforms.map((platform) => (
                <Area
                  key={platform}
                  type="monotone"
                  dataKey={platform}
                  stroke={PLATFORM_COLORS[platform]}
                  strokeWidth={1.5}
                  fill={`url(#preview-gradient-${platform})`}
                  connectNulls
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Footer — View All */}
      <button
        onClick={() => router.push("/analytics")}
        className="shrink-0 flex items-center justify-center gap-1.5 px-4 py-2.5 border-t border-gray-100 text-xs font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors"
      >
        View All
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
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
  onInboxItemClick,
  onRefresh,
  chartStats = [],
  connectedPlatforms = [],
  socialLoading = false,
  hasAdminView = false,
}: DashboardHomeViewProps) {
  const router = useRouter();
  const { tasks, addTask, toggleTask, deleteTask, editTask } = useTasks(userId ?? "");
  const [members, setMembers] = useState<TaskListMember[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [dismissedInboxIds, setDismissedInboxIds] = useState<Set<string>>(() => new Set());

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

  // Filter cards assigned to current user; if none are assigned, fall back to all cards
  const myCards = useMemo(() => {
    if (!userId) return kanbanVideos;
    const assigned = kanbanVideos.filter((v) =>
      v.assignees?.some((a) => a.user_id === userId),
    );
    return assigned.length > 0 ? assigned : kanbanVideos;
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

  // Overdue count: active assigned cards past due_date
  const overdueCount = useMemo(() => {
    const now = new Date();
    return myCards.filter((v) => v.due_date && new Date(v.due_date) < now).length;
  }, [myCards]);

  // Active tasks count
  const activeTaskCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);

  // Build Inbox items directly from the same cards shown in My Cards (or all cards if none assigned).
  const inboxItems: InboxItem[] = useMemo(() => {
    const items: InboxItem[] = [];
    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const sourceVideos = myCards.length > 0 ? myCards : kanbanVideos;

    sourceVideos.forEach((video) => {
      if ((video as any).is_archived || (video as any).is_completed) return;

      if (video.due_date) {
        const dueDate = new Date(video.due_date);
        if (dueDate < now) {
          items.push({
            id: `overdue-${video.id}`,
            type: "overdue",
            title: video.title,
            subtitle: `Overdue by ${Math.ceil((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24))} days`,
            videoId: video.id,
            priority: 1,
          });
        } else if (dueDate <= threeDaysFromNow) {
          items.push({
            id: `due-soon-${video.id}`,
            type: "due_soon",
            title: video.title,
            subtitle: `Due ${dueDate.toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}`,
            videoId: video.id,
            priority: 2,
          });
        }
      }

      if (video.checklist_stats && video.checklist_stats.total > 0) {
        const incomplete = video.checklist_stats.total - video.checklist_stats.completed;
        if (incomplete > 0) {
          items.push({
            id: `checklist-${video.id}`,
            type: "incomplete_checklist",
            title: video.title,
            subtitle: `${incomplete} of ${video.checklist_stats.total} tasks remaining`,
            videoId: video.id,
            priority: 3,
          });
        }
      }

      if (video.status?.toLowerCase().includes("review")) {
        items.push({
          id: `review-${video.id}`,
          type: "needs_review",
          title: video.title,
          subtitle: "Waiting for review",
          videoId: video.id,
          priority: 4,
        });
      }
    });

    return items.sort((a, b) => a.priority - b.priority);
  }, [myCards, kanbanVideos]);

  // Visible inbox items (not dismissed)
  const visibleInboxItems = useMemo(
    () => inboxItems.filter((item) => !dismissedInboxIds.has(item.id)),
    [inboxItems, dismissedInboxIds],
  );

  const [showCompleted, setShowCompleted] = useState(false);

  // Upcoming deadlines (next 7 days)
  const upcomingDeadlines = useMemo(() => {
    const now = new Date();
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    return myCards
      .filter((v) => v.due_date && new Date(v.due_date) >= now && new Date(v.due_date) <= weekFromNow)
      .sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime());
  }, [myCards]);


  return (
    <div className="flex flex-col gap-3 h-[calc(100vh-6rem)]">
      {/* Stats row — matches content column widths */}
      <div className="grid grid-cols-[1fr_360px] gap-3 shrink-0">
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-xl border border-gray-200 px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-1">
              <LayoutGrid className="h-3 w-3 text-gray-400" />
              <span className="text-[10px] text-gray-500 font-medium">Active Cards</span>
            </div>
            <p className="text-xl font-bold text-gray-900">{kanbanLoading ? "–" : myCards.length}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-1">
              <AlertTriangle className="h-3 w-3 text-gray-400" />
              <span className="text-[10px] text-gray-500 font-medium">Overdue</span>
            </div>
            <p className={`text-xl font-bold ${overdueCount > 0 ? "text-red-600" : "text-gray-900"}`}>
              {kanbanLoading ? "–" : overdueCount}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-1">
              <CheckCircle2 className="h-3 w-3 text-gray-400" />
              <span className="text-[10px] text-gray-500 font-medium">Completed</span>
            </div>
            <p className="text-xl font-bold text-gray-900">{kanbanLoading ? "–" : completedThisMonth.length}</p>
            <p className="text-[9px] text-gray-400">this month</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 px-3 py-2.5">
          <div className="flex items-center gap-1.5 mb-1">
            <CheckSquare className="h-3 w-3 text-gray-400" />
            <span className="text-[10px] text-gray-500 font-medium">Open Tasks</span>
          </div>
          <p className="text-xl font-bold text-gray-900">{activeTaskCount}</p>
        </div>
      </div>

      {/* Main content — two columns */}
      <div className="grid grid-cols-[1fr_360px] gap-3 flex-1 min-h-0">
        {/* ── Left column ── */}
        <div className="flex flex-col gap-3 min-h-0">
          {/* My Cards — 50% height when analytics visible, full height otherwise */}
          <div className={`${hasAdminView ? "basis-1/2" : "flex-1"} min-h-0 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col`}>
            <div className="px-3 py-2 border-b border-gray-100 shrink-0">
              <div className="flex items-center gap-2">
                <LayoutGrid className="h-3 w-3 text-gray-500" />
                <h3 className="text-[11px] font-semibold">My Cards</h3>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto min-h-0">
              {kanbanLoading ? (
                <div className="p-4 space-y-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-14 bg-gray-100 rounded animate-pulse" />
                  ))}
                </div>
              ) : myCards.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full py-6 px-4">
                  <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                    <CheckCircle2 className="h-4 w-4 text-gray-400" />
                  </div>
                  <p className="text-xs font-medium text-gray-900 mb-0.5">No cards assigned</p>
                  <p className="text-[10px] text-gray-500 text-center">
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
                        className="px-3 py-2.5 hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => setSelectedVideoId(video.id)}
                      >
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-medium text-gray-900 truncate flex-1 min-w-0">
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
                        {video.description && (
                          <p className="text-[10px] text-gray-500 line-clamp-1 mt-0.5">{video.description}</p>
                        )}
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium bg-gray-100 text-gray-600">
                            {video.status}
                          </span>
                          {statusDuration && (
                            <span className="text-[10px] text-gray-400">{statusDuration} in stage</span>
                          )}
                          {video.due_date && (
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] ${isOverdue ? "text-red-600 font-medium" : "text-gray-500"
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
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${video.priority === "urgent" ? "bg-red-50 text-red-600" :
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
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Platform Analytics Preview — 50% height */}
          {hasAdminView && (
            <AnalyticsPreviewCard
              stats={chartStats}
              connectedPlatforms={connectedPlatforms}
              loading={socialLoading}
            />
          )}
        </div>

        {/* ── Right column ── */}
        <div className="flex flex-col gap-3 min-h-0">
          {/* Inbox */}
          <div className="flex-1 min-h-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-3 py-2 border-b border-gray-100 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Inbox className="h-3 w-3 text-gray-500" />
                  <h3 className="text-[11px] font-semibold">Inbox</h3>
                </div>
                {visibleInboxItems.length > 0 ? (
                  <span className="text-[10px] font-bold text-white bg-[#2563EB] px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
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
                      className="px-3 py-2.5 hover:bg-gray-50 cursor-pointer transition-colors"
                      onClick={() => {
                        setDismissedInboxIds((prev) => {
                          const next = new Set(prev);
                          next.add(item.id);
                          return next;
                        });
                        onInboxItemClick(item);
                      }}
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
                          <p className="text-xs font-medium text-gray-900 truncate">
                            {item.title}
                          </p>
                          <p className="text-[10px] text-gray-500 truncate mt-0.5">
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
            router.push(`/board?${params.toString()}`);
          }}
        />
      )}
    </div>
  );
}
