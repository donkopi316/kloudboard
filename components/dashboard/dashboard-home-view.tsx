"use client";

import { useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  Inbox,
  Clock,
  CheckSquare,
  Eye,
  MessageSquare,
  LayoutGrid,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  BarChart3,
  Users,
  Heart,
  DollarSign,
  Plus,
  Settings,
  Calendar,
  Zap,
  Target,
  TrendingUp,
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
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { PlatformAnalyticsChart, PLATFORM_COLORS, PLATFORM_LABELS, type PlatformStat, type ChartMetric, type TimePeriod, TIME_PERIOD_CONFIG, METRIC_LABELS } from "@/components/dashboard/platform-analytics-chart";
import { SocialPlatform, SocialConnection, SocialChannelStats, PLATFORM_CONFIGS, formatNumber, formatRevenue, ALL_PLATFORMS } from "@/lib/types/social.types";
import { FinancialOverviewSection } from "@/components/dashboard/financial-overview-section";
import { useEconomyData } from "@/hooks/use-economy-data";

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
  allHistoricalStats?: SocialChannelStats[];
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
  allHistoricalStats = [],
  onConnectPlatform,
}: DashboardHomeViewProps) {
  const router = useRouter();
  const { tasks, addTask, toggleTask, deleteTask, editTask } = useTasks(userId ?? "");
  const [members, setMembers] = useState<TaskListMember[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);

  // Economy data for financial overview
  const {
    income: economyIncome,
    expenses: economyExpenses,
    loading: economyLoading,
  } = useEconomyData(projectId, userId);

  // Analytics state
  const [activeMetric, setActiveMetric] = useState<ChartMetric>("followers");
  const [activeTimePeriod, setActiveTimePeriod] = useState<TimePeriod>("12m");
  const [selectedPlatformsForStats, setSelectedPlatformsForStats] = useState<SocialPlatform[]>([]);

  useEffect(() => {
    if (selectedPlatformsForStats.length === 0 && connectedPlatforms.length > 0) {
      setSelectedPlatformsForStats([...connectedPlatforms]);
    }
  }, [connectedPlatforms, selectedPlatformsForStats.length]);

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

  // Filter cards assigned to current user (for future "My cards" views)
  const myCards = useMemo(() => {
    if (!userId) return kanbanVideos;
    return kanbanVideos.filter((v) =>
      v.assignees?.some((a) => a.user_id === userId),
    );
  }, [kanbanVideos, userId]);

  // Project-wide cards for summary widgets — same scope as Inbox so numbers match
  const summaryCards = kanbanVideos;
  const summaryCompletedThisMonth = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    return completedVideos.filter((v) => {
      const d = new Date((v as any).completed_at || (v as any).updated_at);
      return d >= monthStart && d <= monthEnd;
    });
  }, [completedVideos]);
  const summaryRecentCompletions = useMemo(() => {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    return completedVideos
      .filter((v) => {
        const d = new Date((v as any).completed_at || (v as any).updated_at);
        return d >= weekAgo;
      })
      .slice(0, 5);
  }, [completedVideos]);
  const summaryOverdueCount = useMemo(() => {
    const now = new Date();
    return summaryCards.filter((v) => v.due_date && new Date(v.due_date) < now).length;
  }, [summaryCards]);
  const summaryProgressPercent = useMemo(() => {
    const total = summaryCards.length + summaryCompletedThisMonth.length;
    if (total === 0) return 0;
    return Math.round((summaryCompletedThisMonth.length / total) * 100);
  }, [summaryCards.length, summaryCompletedThisMonth.length]);
  const summaryUpcomingCards = useMemo(() => {
    const now = new Date();
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    return summaryCards
      .filter((v) => v.due_date && new Date(v.due_date) >= now && new Date(v.due_date) <= weekFromNow)
      .sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime());
  }, [summaryCards]);
  const summaryHighPriorityCards = useMemo(
    () => summaryCards.filter((v) => v.priority === "high" || v.priority === "urgent"),
    [summaryCards],
  );

  // Completed cards this month (user-scoped for other uses)
  const completedThisMonth = useMemo(() => {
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
  }, [completedVideos, userId]);

  // Overdue count
  const overdueCount = useMemo(() => {
    const now = new Date();
    return myCards.filter((v) => v.due_date && new Date(v.due_date) < now).length;
  }, [myCards]);

  // Active tasks count
  const activeTaskCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);

  // Visible inbox items
  const visibleInboxItems = useMemo(
    () => (inboxItems ?? []).filter((item) => !dismissedInboxIds.has(item.id)),
    [inboxItems, dismissedInboxIds],
  );

  // Platform analytics KPI data
  const filteredConnectionsForStats = connections.filter((c) =>
    selectedPlatformsForStats.includes(c.platform as SocialPlatform)
  );

  const platformKpiData = useMemo(() => {
    const metrics: { key: ChartMetric; icon: React.ReactNode; getValue: (stat: SocialChannelStats) => number; format: (v: number) => string }[] = [
      { key: "followers", icon: <Users size={14} />, getValue: (s) => s.subscribers_count || 0, format: formatNumber },
      { key: "views", icon: <Eye size={14} />, getValue: (s) => s.total_views || 0, format: formatNumber },
      { key: "engagements", icon: <Heart size={14} />, getValue: (s) => s.likes_count || 0, format: formatNumber },
      { key: "watch_hours", icon: <Clock size={14} />, getValue: (s) => s.total_watch_hours || 0, format: formatNumber },
      { key: "revenue", icon: <DollarSign size={14} />, getValue: (s) => s.estimated_revenue || 0, format: (v) => formatRevenue(v) },
    ];

    const periodDays = TIME_PERIOD_CONFIG[activeTimePeriod]?.days || 365;
    const now = new Date();
    const periodStart = new Date(now.getTime() - periodDays * 24 * 60 * 60 * 1000);
    const prevPeriodStart = new Date(periodStart.getTime() - periodDays * 24 * 60 * 60 * 1000);

    const filteredHistorical = allHistoricalStats.filter((s) => {
      const conn = connections.find((c) => c.id === s.connection_id);
      return conn && selectedPlatformsForStats.includes(conn.platform as SocialPlatform);
    });

    return metrics.map(({ key, icon, getValue, format: formatFn }) => {
      const currentTotal = filteredConnectionsForStats.reduce((acc, connection) => {
        const stat = stats[connection.id];
        return acc + (stat ? getValue(stat) : 0);
      }, 0);

      const prevStats = filteredHistorical.filter((stat) => {
        const dateStr = stat.period_start ?? stat.fetched_at;
        if (!dateStr) return false;
        const d = new Date(dateStr);
        return d >= prevPeriodStart && d < periodStart;
      });

      const prevByConnection: Record<string, number> = {};
      prevStats.forEach((stat) => {
        const val = getValue(stat);
        if (!prevByConnection[stat.connection_id] || val > prevByConnection[stat.connection_id]) {
          prevByConnection[stat.connection_id] = val;
        }
      });
      const prevTotal = Object.values(prevByConnection).reduce((a, b) => a + b, 0);

      const pctChange = prevTotal > 0
        ? ((currentTotal - prevTotal) / prevTotal) * 100
        : null;

      return {
        key,
        label: METRIC_LABELS[key],
        icon,
        value: currentTotal,
        formattedValue: formatFn(currentTotal),
        pctChange,
        isNew: prevTotal === 0 && currentTotal > 0,
      };
    });
  }, [allHistoricalStats, connections, filteredConnectionsForStats, stats, selectedPlatformsForStats, activeTimePeriod]);

  const platformIcons: Record<SocialPlatform, React.ReactNode> = {
    youtube: <span className="h-4 w-4 text-red-600 flex items-center justify-center text-[11px] font-bold">YT</span>,
    instagram: <span className="h-4 w-4 text-pink-600 flex items-center justify-center text-[11px] font-bold">IG</span>,
    tiktok: <span className="h-4 w-4 flex items-center justify-center text-[11px] font-bold">TT</span>,
    facebook: <span className="h-4 w-4 text-blue-600 flex items-center justify-center text-[11px] font-bold">FB</span>,
    twitter: <span className="h-4 w-4 flex items-center justify-center text-[11px] font-bold">X</span>,
  };

  const platformNames: Record<SocialPlatform, string> = {
    youtube: "YouTube",
    instagram: "Instagram",
    tiktok: "TikTok",
    facebook: "Facebook",
    twitter: "X (Twitter)",
  };

  const hasConnections = connections.length > 0;

  // Team member view data (when no analytics access)
  const upcomingCards = useMemo(() => {
    const now = new Date();
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    return myCards
      .filter((v) => v.due_date && new Date(v.due_date) >= now && new Date(v.due_date) <= weekFromNow)
      .sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime());
  }, [myCards]);

  const highPriorityCards = useMemo(
    () => myCards.filter((v) => v.priority === "high" || v.priority === "urgent"),
    [myCards],
  );

  const recentCompletions = useMemo(() => {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const userCompleted = userId
      ? completedVideos.filter((v) => v.assignees?.some((a) => a.user_id === userId))
      : completedVideos;
    return userCompleted
      .filter((v) => {
        const d = new Date((v as any).completed_at || (v as any).updated_at);
        return d >= weekAgo;
      })
      .slice(0, 5);
  }, [completedVideos, userId]);

  const progressPercent = useMemo(() => {
    const total = myCards.length + completedThisMonth.length;
    if (total === 0) return 0;
    return Math.round((completedThisMonth.length / total) * 100);
  }, [myCards.length, completedThisMonth.length]);

  return (
    <div className="flex flex-col gap-3 min-h-full">
      {/* ═══ TOP HALF — Channel Analytics (admin) or Team Focus (member) ═══ */}
      {!hasAdminView && (
        <div className="min-h-[380px] flex gap-3">
          {/* Left — Progress & Priority */}
          <div className="w-[45%] shrink-0 min-h-0 flex flex-col gap-3">
            {/* Progress card */}
            <div className="bg-white rounded-xl border border-gray-200 px-5 py-4">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="h-8 w-8 rounded-lg bg-gray-100 flex items-center justify-center">
                  <Target className="h-4 w-4 text-gray-500" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">Monthly Progress</h3>
                  <p className="text-[11px] text-gray-400">{summaryCompletedThisMonth.length} completed this month</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gray-900 rounded-full transition-all"
                    style={{ width: `${summaryProgressPercent}%` }}
                  />
                </div>
                <span className="text-xs font-semibold text-gray-700 tabular-nums">{summaryProgressPercent}%</span>
              </div>
              <div className="grid grid-cols-3 gap-3 mt-4">
                <div className="text-center">
                  <p className="text-lg font-bold text-gray-900">{summaryCards.length}</p>
                  <p className="text-[10px] text-gray-500">Active</p>
                </div>
                <div className="text-center">
                  <p className="text-lg font-bold text-gray-900">{summaryCompletedThisMonth.length}</p>
                  <p className="text-[10px] text-gray-500">Done</p>
                </div>
                <div className="text-center">
                  <p className={`text-lg font-bold ${summaryOverdueCount > 0 ? "text-red-600" : "text-gray-900"}`}>{summaryOverdueCount}</p>
                  <p className="text-[10px] text-gray-500">Overdue</p>
                </div>
              </div>
            </div>

            {/* High priority cards */}
            <div className="flex-1 min-h-0 bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-gray-100 shrink-0 flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-gray-500" />
                <h3 className="text-xs font-semibold text-gray-900">High Priority</h3>
                {summaryHighPriorityCards.length > 0 && (
                  <span className="text-[10px] font-bold text-white bg-red-500 px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                    {summaryHighPriorityCards.length}
                  </span>
                )}
              </div>
              <div className="flex-1 overflow-y-auto min-h-0">
                {summaryHighPriorityCards.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full py-6 px-4">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                      <CheckCircle2 className="h-4 w-4 text-gray-400" />
                    </div>
                    <p className="text-xs font-medium text-gray-900">No high priority items</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">You&apos;re all clear</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {summaryHighPriorityCards.map((card) => (
                      <button
                        key={card.id}
                        onClick={() => router.push(`/board?video=${card.id}`)}
                        className="w-full px-4 py-2.5 hover:bg-gray-50 transition-colors text-left flex items-center gap-2.5"
                      >
                        <div className={`h-1.5 w-1.5 rounded-full shrink-0 ${card.priority === "urgent" ? "bg-red-500" : "bg-orange-400"}`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-gray-900 truncate">{card.title}</p>
                          {card.due_date && (
                            <p className="text-[10px] text-gray-400 mt-0.5">
                              Due {new Date(card.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                            </p>
                          )}
                        </div>
                        <ArrowRight className="h-3 w-3 text-gray-300 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right — Upcoming deadlines + Recent completions */}
          <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
            {/* Upcoming this week */}
            <div className="flex-1 min-h-0 bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-gray-100 shrink-0 flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-gray-500" />
                <h3 className="text-xs font-semibold text-gray-900">Due This Week</h3>
                {summaryUpcomingCards.length > 0 && (
                  <span className="inline-block h-[18px] w-[18px] shrink-0 rounded-full bg-gray-900 text-center text-[10px] font-bold leading-[18px] tabular-nums text-white">
                    {summaryUpcomingCards.length}
                  </span>
                )}
              </div>
              <div className="flex-1 overflow-y-auto min-h-0">
                {summaryUpcomingCards.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full py-6 px-4">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                      <Calendar className="h-4 w-4 text-gray-400" />
                    </div>
                    <p className="text-xs font-medium text-gray-900">Nothing due this week</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">Enjoy the breathing room</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {summaryUpcomingCards.map((card) => {
                      const dueDate = new Date(card.due_date!);
                      const isToday = dueDate.toDateString() === new Date().toDateString();
                      const isTomorrow = dueDate.toDateString() === new Date(Date.now() + 86400000).toDateString();
                      const dateLabel = isToday ? "Today" : isTomorrow ? "Tomorrow" : dueDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
                      return (
                        <button
                          key={card.id}
                          onClick={() => router.push(`/board?video=${card.id}`)}
                          className="w-full px-4 py-2.5 hover:bg-gray-50 transition-colors text-left flex items-center gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-gray-900 truncate">{card.title}</p>
                            <p className={`text-[10px] mt-0.5 ${isToday ? "text-red-500 font-medium" : "text-gray-400"}`}>
                              {dateLabel}
                            </p>
                          </div>
                          <ArrowRight className="h-3 w-3 text-gray-300 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Recently completed */}
            <div className="flex-1 min-h-0 bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-gray-100 shrink-0 flex items-center gap-2">
                <TrendingUp className="h-3.5 w-3.5 text-gray-500" />
                <h3 className="text-xs font-semibold text-gray-900">Recently Completed</h3>
              </div>
              <div className="flex-1 overflow-y-auto min-h-0">
                {summaryRecentCompletions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full py-6 px-4">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                      <CheckCircle2 className="h-4 w-4 text-gray-400" />
                    </div>
                    <p className="text-xs font-medium text-gray-900">No completions yet</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">Complete cards to see them here</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {summaryRecentCompletions.map((card) => (
                      <div
                        key={card.id}
                        className="px-4 py-2.5 flex items-center gap-2.5"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-gray-900 truncate">{card.title}</p>
                          <p className="text-[10px] text-gray-400 mt-0.5">
                            {new Date((card as any).completed_at || (card as any).updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {hasAdminView && (
        <div className="min-h-[380px] flex gap-3">
          {/* Left — Chart (narrower) */}
          <div className="w-[45%] shrink-0">
            {socialLoading ? (
              <div className="h-full bg-white rounded-xl shadow-sm border border-gray-200 flex items-center justify-center">
                <div className="space-y-3 w-full px-6">
                  <div className="h-6 bg-gray-100 rounded animate-pulse w-1/3" />
                  <div className="h-[200px] bg-gray-100 rounded animate-pulse" />
                </div>
              </div>
            ) : !hasConnections ? (
              <div className="h-full bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col items-center justify-center px-6">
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
              <div className="h-full">
                <PlatformAnalyticsChart
                  stats={chartStats}
                  allPlatforms={ALL_PLATFORMS}
                  connectedPlatforms={connectedPlatforms}
                  onPlatformSelectionChange={setSelectedPlatformsForStats}
                  onTimePeriodChange={setActiveTimePeriod}
                  initialMetric={activeMetric}
                  onMetricChange={setActiveMetric}
                />
              </div>
            )}
          </div>

          {/* Right — KPI cards + Platform Performance (wider, more prominent) */}
          <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
            {/* KPI metric cards — 5 across */}
            {hasConnections && !socialLoading && (
              <div className="grid grid-cols-5 gap-2 shrink-0">
                {platformKpiData.map((kpi) => {
                  const isActive = activeMetric === kpi.key;
                  const isPositive = kpi.pctChange !== null && kpi.pctChange >= 0;
                  return (
                    <button
                      key={kpi.key}
                      onClick={() => setActiveMetric(kpi.key)}
                      className={`bg-white rounded-xl border px-3 py-3 text-left transition-all hover:shadow-sm ${isActive
                        ? "border-gray-900 ring-1 ring-gray-900/10 shadow-sm"
                        : "border-gray-200 hover:border-gray-300"
                        }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className={`text-gray-400 ${isActive ? "text-gray-600" : ""}`}>
                          {kpi.icon}
                        </span>
                        <span className="text-[11px] font-medium text-gray-500">{kpi.label}</span>
                      </div>
                      <div className="flex items-end justify-between gap-1">
                        <span className="text-xl font-bold text-gray-900 leading-none">
                          {kpi.formattedValue}
                        </span>
                        {kpi.pctChange !== null && (
                          <span className={`text-[10px] font-medium flex items-center gap-0.5 leading-none mb-0.5 ${isPositive ? "text-emerald-600" : "text-red-500"
                            }`}>
                            {isPositive ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
                            {Math.abs(kpi.pctChange).toFixed(1)}%
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Platform Performance list */}
            {hasConnections && !socialLoading && (
              <div className="flex-1 min-h-0 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="px-5 py-3 border-b border-gray-100 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <ArrowUpRight size={14} className="text-gray-500" />
                    <h3 className="text-xs font-semibold text-gray-900">Platform Performance</h3>
                  </div>
                  {onConnectPlatform && (
                    <button
                      onClick={onConnectPlatform}
                      className="p-1 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                    >
                      <Settings size={14} />
                    </button>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-gray-100">
                  {connections.map((connection) => {
                    const stat = stats[connection.id];
                    const platform = connection.platform as SocialPlatform;
                    return (
                      <div
                        key={connection.id}
                        className="px-5 py-3.5 hover:bg-gray-50 transition-colors flex items-center gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0 w-[180px] shrink-0">
                          <div className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: `${PLATFORM_COLORS[platform]}12` }}>
                            <span
                              className="h-2.5 w-2.5 rounded-full block"
                              style={{ backgroundColor: PLATFORM_COLORS[platform] }}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {connection.platform_username || platformNames[platform]}
                            </p>
                            <p className="text-[11px] text-gray-400">{platformNames[platform]}</p>
                          </div>
                        </div>
                        <div className="flex-1 grid grid-cols-4 gap-4">
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{formatNumber(stat?.subscribers_count || 0)}</p>
                            <p className="text-[10px] text-gray-400">Followers</p>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{formatNumber(stat?.total_videos || 0)}</p>
                            <p className="text-[10px] text-gray-400">Contents</p>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{formatNumber(stat?.total_views || 0)}</p>
                            <p className="text-[10px] text-gray-400">Views</p>
                          </div>
                          <div>
                            {PLATFORM_CONFIGS[platform]?.revenueIsEstimated ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <p className="text-sm font-semibold text-gray-900 cursor-help underline decoration-dotted decoration-gray-300">
                                    {formatRevenue(stat?.estimated_revenue || 0)}
                                  </p>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p className="text-xs">Estimated (not provided by platform)</p>
                                </TooltipContent>
                              </Tooltip>
                            ) : (
                              <p className="text-sm font-semibold text-gray-900">
                                {formatRevenue(stat?.estimated_revenue || 0)}
                              </p>
                            )}
                            <p className="text-[10px] text-gray-400">Revenue</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* If no connections or loading, show placeholder */}
            {(!hasConnections || socialLoading) && (
              <div className="flex-1 min-h-0 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="px-5 py-3 border-b border-gray-100 shrink-0 flex items-center gap-2.5">
                  <ArrowUpRight size={14} className="text-gray-500" />
                  <h3 className="text-xs font-semibold text-gray-900">Platform Performance</h3>
                </div>
                <div className="flex-1 flex flex-col items-center justify-center px-6">
                  <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                    <TrendingUp className="h-5 w-5 text-gray-300" />
                  </div>
                  <p className="text-sm font-medium text-gray-900 mb-1">No platforms yet</p>
                  <p className="text-xs text-gray-400 text-center max-w-[220px]">
                    Connect a channel to see follower counts, views, and revenue here.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══ BOTTOM HALF — Stat cards (left) + Inbox & Tasks (right) ═══ */}
      <div className="min-h-[340px] flex-1 flex gap-3">
        {/* Left — Stat cards in single container (project-wide to match Inbox) */}
        <div className="w-[200px] shrink-0 bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col divide-y divide-gray-100">
          <div className="px-4 py-3 flex-1 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-1">
              <LayoutGrid className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-[11px] text-gray-500 font-medium">Active Cards</span>
            </div>
            <p className="text-2xl font-bold text-gray-900">{kanbanLoading ? "–" : summaryCards.length}</p>
          </div>
          <div className="px-4 py-3 flex-1 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-[11px] text-gray-500 font-medium">Overdue</span>
            </div>
            <p className={`text-2xl font-bold ${summaryOverdueCount > 0 ? "text-red-600" : "text-gray-900"}`}>
              {kanbanLoading ? "–" : summaryOverdueCount}
            </p>
          </div>
          <div className="px-4 py-3 flex-1 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-[11px] text-gray-500 font-medium">Completed</span>
            </div>
            <p className="text-2xl font-bold text-gray-900">{kanbanLoading ? "–" : summaryCompletedThisMonth.length}</p>
            <p className="text-[10px] text-gray-400 mt-0.5">this month</p>
          </div>
          <div className="px-4 py-3 flex-1 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-1">
              <CheckSquare className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-[11px] text-gray-500 font-medium">Open Tasks</span>
            </div>
            <p className="text-2xl font-bold text-gray-900">{activeTaskCount}</p>
          </div>
          <div className="px-4 py-3 flex-1 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-1">
              <Inbox className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-[11px] text-gray-500 font-medium">Inbox</span>
            </div>
            <p className={`text-2xl font-bold ${visibleInboxItems.length > 0 ? "text-[#2563EB]" : "text-gray-900"}`}>
              {visibleInboxItems.length}
            </p>
          </div>
        </div>

        {/* Right — Inbox + My Tasks side by side */}
        <div className="flex-1 min-w-0 grid grid-cols-2 gap-3 min-h-0">
          {/* Inbox */}
          <div className="min-h-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-gray-100 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Inbox className="h-3.5 w-3.5 text-gray-500" />
                  <h3 className="text-xs font-semibold">Inbox</h3>
                </div>
                {visibleInboxItems.length > 0 && (
                  <span className="text-[10px] font-bold text-white bg-[#2563EB] px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                    {visibleInboxItems.length}
                  </span>
                )}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto min-h-0">
              {kanbanLoading ? (
                <div className="p-4 space-y-3">
                  {[...Array(3)].map((_, i) => (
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
                  {visibleInboxItems.slice(0, 12).map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-2.5 hover:bg-gray-50 cursor-pointer transition-colors"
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
          <div className="min-h-0">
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
