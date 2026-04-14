"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  AreaChart,
} from "recharts";
import { ChevronDown, Calendar as CalendarIcon, AlertCircle, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { SocialPlatform, PLATFORM_CONFIGS, type SocialChannelStats } from "@/lib/types/social.types";
import { augmentRelevantStatsWithSnapshotFallback } from "@/lib/social/chart-snapshot-fallback";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { format, parseISO, startOfWeek, differenceInDays, addDays, addWeeks, addMonths } from "date-fns";
import type { DateRange } from "react-day-picker";

// Platform colors
export const PLATFORM_COLORS: Record<SocialPlatform, string> = {
  youtube: "#dc2626",
  instagram: "#db2777",
  tiktok: "#000000",
  facebook: "#2563eb",
  twitter: "#000000",
};

export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
  twitter: "X (Twitter)",
};

export type ChartMetric = "followers" | "videos" | "engagements" | "revenue";

export type TimePeriod =
  | "7d"
  | "14d"
  | "30d"
  | "3m"
  | "6m"
  | "12m"
  | "ytd"
  | "all"
  | "custom";

export type Granularity = "daily" | "weekly" | "monthly";

interface TimePeriodConfig {
  label: string;
  shortLabel: string;
  days: number;
  group: "recent" | "months" | "other";
}

export const TIME_PERIOD_CONFIG: Record<TimePeriod, TimePeriodConfig> = {
  "7d": { label: "Last 7 days", shortLabel: "7 days", days: 7, group: "recent" },
  "14d": { label: "Last 14 days", shortLabel: "14 days", days: 14, group: "recent" },
  "30d": { label: "Last 30 days", shortLabel: "Last 30 days", days: 30, group: "recent" },
  "3m": { label: "Last 3 months", shortLabel: "3 months", days: 90, group: "months" },
  "6m": { label: "Last 6 months", shortLabel: "6 months", days: 180, group: "months" },
  "12m": { label: "Last 12 months", shortLabel: "12 months", days: 365, group: "months" },
  ytd: { label: "Year to date", shortLabel: "YTD", days: 365, group: "other" },
  all: { label: "All time", shortLabel: "All time", days: 3650, group: "other" },
  custom: { label: "Custom range", shortLabel: "Custom", days: 0, group: "other" },
};

const TIME_PERIOD_ORDER: TimePeriod[] = ["7d", "14d", "30d", "3m", "6m", "12m", "ytd", "all"];

export const METRIC_LABELS: Record<ChartMetric, string> = {
  followers: "Followers",
  videos: "Videos",
  engagements: "Likes",
  revenue: "Revenue",
};

export interface PlatformStat {
  connection_id: string;
  platform: SocialPlatform;
  subscribers_count: number;
  total_views: number;
  total_videos?: number;
  likes_count?: number;
  total_watch_hours?: number;
  estimated_revenue?: number;
  ad_revenue?: number;
  period_start?: string;
  /** Daily bucket rows use end-of-day UTC; cumulative snapshot rows (period_start null) omit this. */
  period_end?: string | null;
  fetched_at?: string;
}

interface PlatformAnalyticsChartProps {
  stats: PlatformStat[];
  allPlatforms: SocialPlatform[];
  connectedPlatforms: SocialPlatform[];
  /** When daily rows are missing, use latest snapshot KPIs so the chart matches Channel Breakdown. */
  socialConnections?: Array<{ id: string; platform: SocialPlatform }>;
  latestStatsByConnection?: Record<string, SocialChannelStats>;
  onPlatformSelectionChange?: (platforms: SocialPlatform[]) => void;
  onTimePeriodChange?: (period: TimePeriod) => void;
  initialMetric?: ChartMetric;
  onMetricChange?: (metric: ChartMetric) => void;
  /** Extra controls rendered in the toolbar, left of the date picker. */
  toolbarActions?: React.ReactNode;
}

// --- Granularity helpers ---

function getAutoGranularity(daySpan: number): Granularity {
  if (daySpan <= 30) return "daily";
  if (daySpan <= 120) return "weekly";
  return "monthly";
}

const CONN_BUCKET_KEY_SEP = "\x1e";

function parseStatTime(iso?: string | null): number {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** One connection’s rows that fall in the same chart bucket. */
function mergeConnectionBucketRows(
  rows: PlatformStat[],
  platform: SocialPlatform,
  metric: ChartMetric,
): PlatformStat {
  const base = rows[0];
  if (metric === "followers") {
    if (platform === "youtube") {
      return rows.reduce(
        (acc, r) => ({
          ...acc,
          subscribers_count: (acc.subscribers_count || 0) + (r.subscribers_count || 0),
          total_views: (acc.total_views || 0) + (r.total_views || 0),
          total_videos: (acc.total_videos || 0) + (r.total_videos || 0),
          likes_count: (acc.likes_count || 0) + (r.likes_count || 0),
          total_watch_hours: (acc.total_watch_hours || 0) + (r.total_watch_hours || 0),
          estimated_revenue: (acc.estimated_revenue || 0) + (r.estimated_revenue || 0),
          ad_revenue: (acc.ad_revenue || 0) + (r.ad_revenue || 0),
        }),
        {
          ...base,
          subscribers_count: 0,
          total_views: 0,
          total_videos: 0,
          likes_count: 0,
          total_watch_hours: 0,
          estimated_revenue: 0,
          ad_revenue: 0,
        },
      );
    }
    const latest = rows.reduce((best, r) => {
      const rStart = parseStatTime(r.period_start);
      const bStart = parseStatTime(best.period_start);
      if (rStart > bStart) return r;
      if (rStart < bStart) return best;
      return parseStatTime(r.fetched_at) >= parseStatTime(best.fetched_at) ? r : best;
    });
    return { ...latest };
  }
  return rows.reduce(
    (acc, r) => ({
      ...acc,
      subscribers_count: (acc.subscribers_count || 0) + (r.subscribers_count || 0),
      total_views: (acc.total_views || 0) + (r.total_views || 0),
      total_videos: (acc.total_videos || 0) + (r.total_videos || 0),
      likes_count: (acc.likes_count || 0) + (r.likes_count || 0),
      total_watch_hours: (acc.total_watch_hours || 0) + (r.total_watch_hours || 0),
      estimated_revenue: (acc.estimated_revenue || 0) + (r.estimated_revenue || 0),
      ad_revenue: (acc.ad_revenue || 0) + (r.ad_revenue || 0),
    }),
    {
      ...base,
      subscribers_count: 0,
      total_views: 0,
      total_videos: 0,
      likes_count: 0,
      total_watch_hours: 0,
      estimated_revenue: 0,
      ad_revenue: 0,
    },
  );
}

function sumPlatformStatsAcrossConnections(a: PlatformStat, b: PlatformStat): PlatformStat {
  return {
    ...a,
    subscribers_count: (a.subscribers_count || 0) + (b.subscribers_count || 0),
    total_views: (a.total_views || 0) + (b.total_views || 0),
    total_videos: (a.total_videos || 0) + (b.total_videos || 0),
    likes_count: (a.likes_count || 0) + (b.likes_count || 0),
    total_watch_hours: (a.total_watch_hours || 0) + (b.total_watch_hours || 0),
    estimated_revenue: (a.estimated_revenue || 0) + (b.estimated_revenue || 0),
    ad_revenue: (a.ad_revenue || 0) + (b.ad_revenue || 0),
  };
}

function getBucketKey(date: Date, granularity: Granularity): string {
  switch (granularity) {
    case "daily":
      return format(date, "yyyy-MM-dd");
    case "weekly": {
      const weekStart = startOfWeek(date, { weekStartsOn: 1 });
      return format(weekStart, "yyyy-MM-dd");
    }
    case "monthly":
      return format(date, "yyyy-MM");
  }
}

function formatBucketLabel(key: string, granularity: Granularity): string {
  switch (granularity) {
    case "daily": {
      const d = parseISO(key);
      return format(d, "MMM d");
    }
    case "weekly": {
      const d = parseISO(key);
      return `W${format(d, "MMM d")}`;
    }
    case "monthly": {
      const [year, month] = key.split("-");
      const d = new Date(parseInt(year), parseInt(month) - 1);
      return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
    }
  }
}

function formatBucketFullDate(key: string, granularity: Granularity): string {
  switch (granularity) {
    case "daily": {
      const d = parseISO(key);
      return format(d, "MMMM d, yyyy");
    }
    case "weekly": {
      const d = parseISO(key);
      return `Week of ${format(d, "MMMM d, yyyy")}`;
    }
    case "monthly": {
      const [year, month] = key.split("-");
      const d = new Date(parseInt(year), parseInt(month) - 1);
      return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    }
  }
}

function extractDateKey(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (match) return match[1];
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return format(new Date(ms), "yyyy-MM-dd");
}

/** Generate all bucket keys that span the full time range, even if empty */
function generateAllBucketKeys(start: Date, end: Date, granularity: Granularity): string[] {
  const keys: string[] = [];
  let cursor = new Date(start);

  // Align cursor to the bucket boundary
  if (granularity === "weekly") {
    cursor = startOfWeek(cursor, { weekStartsOn: 1 });
  } else if (granularity === "monthly") {
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  }

  while (cursor <= end) {
    keys.push(getBucketKey(cursor, granularity));
    switch (granularity) {
      case "daily":
        cursor = addDays(cursor, 1);
        break;
      case "weekly":
        cursor = addWeeks(cursor, 1);
        break;
      case "monthly":
        cursor = addMonths(cursor, 1);
        break;
    }
  }

  return keys;
}

export function PlatformAnalyticsChart({
  stats,
  allPlatforms,
  connectedPlatforms,
  socialConnections,
  latestStatsByConnection,
  onPlatformSelectionChange,
  onTimePeriodChange,
  initialMetric,
  onMetricChange,
  toolbarActions,
}: PlatformAnalyticsChartProps) {
  const [metric, setMetric] = useState<ChartMetric>(initialMetric || "followers");
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("30d");
  const [selectedPlatforms, setSelectedPlatforms] = useState<Set<SocialPlatform>>(
    new Set(connectedPlatforms)
  );
  const [customRange, setCustomRange] = useState<DateRange | undefined>();
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Sync metric with initialMetric prop
  useEffect(() => {
    if (initialMetric) setMetric(initialMetric);
  }, [initialMetric]);

  // Sync when the set of connected platforms changes. Depend on a stable string — parent often
  // passes a new array reference each render; `[]` must not produce a new `Set()` every time.
  const connectedPlatformsKey = [...connectedPlatforms].sort().join("|");
  useEffect(() => {
    const platforms =
      connectedPlatformsKey === ""
        ? []
        : (connectedPlatformsKey.split("|") as SocialPlatform[]);
    setSelectedPlatforms((prev) => {
      if (platforms.length === 0) {
        if (prev.size === 0) return prev;
        return new Set<SocialPlatform>();
      }
      if (prev.size === 0) return new Set(platforms);
      const next = new Set(prev);
      let changed = false;
      for (const p of platforms) {
        if (!next.has(p)) {
          next.add(p);
          changed = true;
        }
      }
      const toRemove: SocialPlatform[] = [];
      for (const p of next) {
        if (!platforms.includes(p)) toRemove.push(p);
      }
      for (const p of toRemove) {
        next.delete(p);
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [connectedPlatformsKey]);

  useEffect(() => {
    onPlatformSelectionChange?.(Array.from(selectedPlatforms));
  }, [selectedPlatforms, onPlatformSelectionChange]);

  useEffect(() => {
    onTimePeriodChange?.(timePeriod);
  }, [timePeriod, onTimePeriodChange]);

  const handleMetricChange = useCallback((m: ChartMetric) => {
    setMetric(m);
    onMetricChange?.(m);
  }, [onMetricChange]);

  const togglePlatform = (platform: SocialPlatform) => {
    setSelectedPlatforms((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(platform)) {
        if (newSet.size === 1) return prev;
        newSet.delete(platform);
      } else {
        newSet.add(platform);
      }
      return newSet;
    });
  };

  const getMetricValue = (stat: PlatformStat): number => {
    switch (metric) {
      case "followers":
        return stat.subscribers_count || 0;
      case "videos":
        return stat.total_videos || 0;
      case "engagements":
        return stat.likes_count || 0;
      case "revenue":
        return stat.estimated_revenue || 0;
      default:
        return 0;
    }
  };

  const platforms = Array.from(selectedPlatforms);
  const periodConfig = TIME_PERIOD_CONFIG[timePeriod];

  // Get date range
  const getDateRange = useCallback(() => {
    if (timePeriod === "custom" && customRange?.from) {
      return {
        start: customRange.from,
        end: customRange.to || new Date(),
      };
    }

    const end = new Date();
    const start = new Date();

    if (timePeriod === "ytd") {
      start.setMonth(0, 1);
      start.setHours(0, 0, 0, 0);
    } else {
      start.setDate(start.getDate() - periodConfig.days);
    }

    return { start, end };
  }, [timePeriod, customRange, periodConfig.days]);

  const getTimePeriodLabel = () => {
    if (timePeriod === "custom" && customRange?.from) {
      const from = format(customRange.from, "MMM d");
      const to = customRange.to ? format(customRange.to, "MMM d") : "Now";
      return `${from} – ${to}`;
    }
    return TIME_PERIOD_CONFIG[timePeriod].shortLabel;
  };

  /**
   * Presets never populate `customRange`, so the range calendar had nothing to show.
   * Seed `customRange` from the same window `getDateRange()` uses for the chart, but keep
   * `timePeriod` on the preset until the user applies (so the chart does not jump early).
   */
  const openCustomDatePicker = useCallback(() => {
    const { start, end } = getDateRange();
    setCustomRange({ from: new Date(start), to: new Date(end) });
    setShowDatePicker(true);
  }, [getDateRange]);

  // Compute effective granularity (auto only)
  const effectiveGranularity = useMemo(() => {
    const { start, end } = getDateRange();
    const span = differenceInDays(end, start);
    return getAutoGranularity(span);
  }, [getDateRange]);

  // Process and prepare chart data with adaptive bucketing
  const { chartData, hasData, totalBuckets } = useMemo(() => {
    const { start: periodStart, end: periodEnd } = getDateRange();
    const periodStartKey = format(periodStart, "yyyy-MM-dd");
    const periodEndKey = format(periodEnd, "yyyy-MM-dd");

    let relevantStats = stats.filter((stat) => {
      if (!selectedPlatforms.has(stat.platform)) return false;
      const dateKey = extractDateKey(stat.period_start);
      if (!dateKey) return false;
      return dateKey >= periodStartKey && dateKey <= periodEndKey;
    });

    relevantStats = augmentRelevantStatsWithSnapshotFallback(
      relevantStats,
      socialConnections ?? [],
      latestStatsByConnection,
      selectedPlatforms,
      periodStart,
      periodEnd,
    );

    // Group by connection + bucket, then merge (followers: YouTube sums net deltas; other platforms use latest total in bucket).
    const byConnectionBucket = new Map<string, PlatformStat[]>();
    relevantStats.forEach((stat) => {
      const dateKey = extractDateKey(stat.period_start);
      if (!dateKey) return;
      const date = parseISO(dateKey);
      const bucketKey = getBucketKey(date, effectiveGranularity);
      const gk = `${stat.connection_id}${CONN_BUCKET_KEY_SEP}${bucketKey}`;
      const arr = byConnectionBucket.get(gk);
      if (arr) arr.push(stat);
      else byConnectionBucket.set(gk, [stat]);
    });

    const statsByPlatformBucket: Record<string, Record<string, PlatformStat>> = {};

    for (const [gk, rows] of byConnectionBucket) {
      const sepIdx = gk.indexOf(CONN_BUCKET_KEY_SEP);
      if (sepIdx < 0) continue;
      const bucketKey = gk.slice(sepIdx + CONN_BUCKET_KEY_SEP.length);
      const platform = rows[0].platform;
      const mergedConn = mergeConnectionBucketRows(rows, platform, metric);

      if (!statsByPlatformBucket[platform]) {
        statsByPlatformBucket[platform] = {};
      }
      const existing = statsByPlatformBucket[platform][bucketKey];
      statsByPlatformBucket[platform][bucketKey] = existing
        ? sumPlatformStatsAcrossConnections(existing, mergedConn)
        : mergedConn;
    }

    // Generate ALL bucket keys for the full time range (even empty ones)
    const sortedBuckets = generateAllBucketKeys(periodStart, periodEnd, effectiveGranularity);

    let filledBuckets = 0;

    const data = sortedBuckets.map((bucketKey) => {
      const dataPoint: Record<string, any> = {
        date: formatBucketLabel(bucketKey, effectiveGranularity),
        fullDate: formatBucketFullDate(bucketKey, effectiveGranularity),
        _bucketKey: bucketKey,
      };

      let hasValue = false;
      platforms.forEach((platform) => {
        const stat = statsByPlatformBucket[platform]?.[bucketKey];
        const hasConn = (socialConnections ?? []).some((c) => c.platform === platform);
        if (stat) {
          dataPoint[platform] = getMetricValue(stat);
          hasValue = true;
        } else if (hasConn) {
          // Connected account but no row for this bucket — show 0 so the series renders (Recharts
          // does not draw a line when every point is null). Matches Twitter-at-zero behavior.
          dataPoint[platform] = 0;
          hasValue = true;
        } else {
          dataPoint[platform] = null;
        }
      });
      if (hasValue) filledBuckets++;

      return dataPoint;
    });

    return {
      chartData: data,
      hasData: filledBuckets > 0,
      totalBuckets: sortedBuckets.length,
    };
  }, [
    stats,
    platforms,
    metric,
    timePeriod,
    selectedPlatforms,
    effectiveGranularity,
    getDateRange,
    socialConnections,
    latestStatsByConnection,
  ]);

  // When the chart is empty, show when we last received analytics data
  // for the currently selected platforms.
  const { start: activeRangeStart } = useMemo(() => getDateRange(), [getDateRange]);
  const latestSelectedPlatformsUpdate = useMemo(() => {
    let latestMs: number | null = null;
    stats.forEach((s) => {
      if (!selectedPlatforms.has(s.platform)) return;
      const dateKey = extractDateKey(s.period_start);
      if (!dateKey) return;
      const ms = new Date(`${dateKey}T00:00:00.000Z`).getTime();
      if (!Number.isFinite(ms)) return;
      if (latestMs === null || ms > latestMs) latestMs = ms;
    });
    return latestMs;
  }, [stats, selectedPlatforms]);

  // Headline value: for additive metrics (revenue, videos, engagements) sum ALL buckets
  // in the period; for snapshot metrics (followers) use the latest bucket value.
  const { headlineValue, percentChange } = useMemo(() => {
    if (!hasData || chartData.length === 0) return { headlineValue: 0, percentChange: null };

    const isAdditive = metric === "revenue" || metric === "videos" || metric === "engagements";

    if (isAdditive) {
      // Sum all buckets for the period total
      let totalSum = 0;
      let hasAny = false;
      chartData.forEach((point) => {
        platforms.forEach((p) => {
          const v = point[p];
          if (v !== null && v !== undefined && v !== 0) { totalSum += v; hasAny = true; }
        });
      });

      // For percent change, compare first half vs second half of the period
      const midpoint = Math.floor(chartData.length / 2);
      let firstHalf = 0, secondHalf = 0;
      let hasFirst = false, hasSecond = false;
      chartData.forEach((point, i) => {
        platforms.forEach((p) => {
          const v = point[p];
          if (v !== null && v !== undefined) {
            if (i < midpoint) { firstHalf += v; hasFirst = true; }
            else { secondHalf += v; hasSecond = true; }
          }
        });
      });

      const pct = hasFirst && hasSecond && firstHalf > 0
        ? ((secondHalf - firstHalf) / firstHalf) * 100
        : null;

      return { headlineValue: totalSum, percentChange: pct };
    }

    // Snapshot metrics (followers): use the cumulative totals from the
    // latest channel stats snapshot, not from chart buckets (which are daily deltas).
    let snapshotTotal = 0;
    let hasSnapshot = false;
    if (metric === "followers" && latestStatsByConnection && socialConnections) {
      for (const conn of socialConnections) {
        if (!selectedPlatforms.has(conn.platform)) continue;
        const snap = latestStatsByConnection[conn.id];
        if (!snap) continue;
        snapshotTotal += snap.subscribers_count || 0;
        hasSnapshot = true;
      }
    }

    if (hasSnapshot && snapshotTotal > 0) {
      // Percent change: compare earliest chart bucket to latest for trend
      let latestBucket = 0, earliestBucket = 0;
      let latestFound = false, earliestFound = false;
      for (let i = chartData.length - 1; i >= 0; i--) {
        let sum = 0; let hasVal = false;
        platforms.forEach((p) => { const v = chartData[i][p]; if (v !== null && v !== undefined) { sum += v; hasVal = true; } });
        if (hasVal) { latestBucket = sum; latestFound = true; break; }
      }
      for (let i = 0; i < chartData.length; i++) {
        let sum = 0; let hasVal = false;
        platforms.forEach((p) => { const v = chartData[i][p]; if (v !== null && v !== undefined) { sum += v; hasVal = true; } });
        if (hasVal) { earliestBucket = sum; earliestFound = true; break; }
      }
      const pct = latestFound && earliestFound && earliestBucket > 0
        ? ((latestBucket - earliestBucket) / earliestBucket) * 100
        : null;
      return { headlineValue: snapshotTotal, percentChange: pct };
    }

    // Fallback: latest bucket value
    let latestSum = 0;
    let latestFound = false;
    for (let i = chartData.length - 1; i >= 0; i--) {
      let sum = 0;
      let hasVal = false;
      platforms.forEach((p) => {
        const v = chartData[i][p];
        if (v !== null && v !== undefined) { sum += v; hasVal = true; }
      });
      if (hasVal) { latestSum = sum; latestFound = true; break; }
    }

    return { headlineValue: latestSum, percentChange: null };
  }, [chartData, hasData, platforms, metric, latestStatsByConnection, socialConnections, selectedPlatforms]);

  const formatValue = (value: number) => {
    if (value === null || value === undefined) return "-";
    if (metric === "revenue") {
      if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
      if (value >= 1000) return `$${(value / 1000).toFixed(1)}K`;
      return `$${value.toLocaleString()}`;
    }
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
    return value.toLocaleString();
  };

  const formatHeadlineValue = (value: number) => {
    if (metric === "revenue") {
      if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
      if (value >= 1000) return `$${(value / 1000).toFixed(1)}K`;
      return `$${value.toLocaleString()}`;
    }
    return value.toLocaleString();
  };

  const formatYAxisValue = (value: number) => {
    const prefix = metric === "revenue" ? "$" : "";
    if (value >= 1000000) return `${prefix}${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${prefix}${(value / 1000).toFixed(0)}K`;
    return `${prefix}${value}`;
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0]?.payload;
      const entries = payload.filter((e: any) => e.value !== null);

      return (
        <div className="bg-white border border-gray-200 rounded-xl shadow-lg p-3 min-w-[180px]">
          <p className="font-medium text-xs mb-2 text-gray-500">
            {dataPoint?.fullDate || label}
          </p>
          {metric === "followers" && (
            <p className="text-[10px] text-gray-400 mb-2 leading-snug">
              YouTube: net new subscribers in this period. Other platforms: follower total at the latest sync in the period.
            </p>
          )}
          <div className="space-y-1.5">
            {entries.map((entry: any, index: number) => {
              const platform = entry.dataKey as SocialPlatform;
              return (
                <div key={index} className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="text-xs text-gray-600">
                      {PLATFORM_LABELS[platform]}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-gray-900">
                    {formatValue(entry.value)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    return null;
  };

  const recentPeriods = TIME_PERIOD_ORDER.filter(p => TIME_PERIOD_CONFIG[p].group === "recent");
  const monthPeriods = TIME_PERIOD_ORDER.filter(p => TIME_PERIOD_CONFIG[p].group === "months");
  const otherPeriods = TIME_PERIOD_ORDER.filter(p => TIME_PERIOD_CONFIG[p].group === "other");

  // Calculate Y-axis domain
  const yAxisDomain = useMemo(() => {
    if (!hasData) return [0, 100];

    let maxValue = 0;
    chartData.forEach((point) => {
      platforms.forEach((platform) => {
        const val = point[platform];
        if (val !== null && val > maxValue) maxValue = val;
      });
    });

    const paddedMax = maxValue * 1.1;

    if (paddedMax >= 1000000) {
      return [0, Math.ceil(paddedMax / 100000) * 100000];
    } else if (paddedMax >= 1000) {
      return [0, Math.ceil(paddedMax / 1000) * 1000];
    } else if (paddedMax >= 100) {
      return [0, Math.ceil(paddedMax / 10) * 10];
    }
    return [0, Math.max(10, Math.ceil(paddedMax))];
  }, [chartData, hasData, platforms]);

  return (
    <div className="flex flex-col h-full">
      {/* Tab bar: metric tabs + period dropdown */}
      <div className="flex items-center justify-between px-5 py-2 border-b border-gray-100">
        <div className="flex items-center gap-0.5">
          {(Object.keys(METRIC_LABELS) as ChartMetric[]).map((m) => (
            <button
              key={m}
              onClick={() => handleMetricChange(m)}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                metric === m
                  ? "bg-gray-900 text-white"
                  : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
              )}
            >
              {METRIC_LABELS[m]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {toolbarActions}
        {showDatePicker ? (
          <Popover open={showDatePicker} onOpenChange={setShowDatePicker}>
            <PopoverTrigger asChild>
              <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-gray-200 transition-colors">
                <CalendarIcon size={12} className="text-gray-400" />
                {getTimePeriodLabel()}
                <ChevronDown size={12} className="text-gray-400" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end" sideOffset={8}>
              <div className="p-3">
                <Calendar
                  key={
                    customRange?.from && customRange?.to
                      ? `${customRange.from.getTime()}-${customRange.to.getTime()}`
                      : "range"
                  }
                  mode="range"
                  selected={customRange}
                  defaultMonth={customRange?.from ?? new Date()}
                  onSelect={(range) => {
                    setCustomRange(range);
                    if (range?.from && range?.to) {
                      setTimePeriod("custom");
                      setShowDatePicker(false);
                    }
                  }}
                  numberOfMonths={2}
                  disabled={{ after: new Date() }}
                />
                <div className="flex items-center justify-between pt-3 border-t mt-2">
                  <p className="text-xs text-gray-500">
                    {customRange?.from ? format(customRange.from, "MMM d, yyyy") : "Start date"} — {customRange?.to ? format(customRange.to, "MMM d, yyyy") : "End date"}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs"
                      onClick={() => {
                        setShowDatePicker(false);
                        if (timePeriod !== "custom") {
                          setCustomRange(undefined);
                        }
                      }}
                    >
                      Cancel
                    </Button>
                    {customRange?.from && customRange?.to && (
                      <Button
                        size="sm"
                        className="text-xs"
                        onClick={() => { setTimePeriod("custom"); setShowDatePicker(false); }}
                      >
                        Apply
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-100 transition-colors">
              <CalendarIcon size={12} className="text-gray-400" />
              {getTimePeriodLabel()}
              <ChevronDown size={12} className="text-gray-400" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {recentPeriods.map((period) => (
                <DropdownMenuItem
                  key={period}
                  onClick={() => setTimePeriod(period)}
                  className={cn("text-sm", timePeriod === period && "bg-gray-100 font-medium")}
                >
                  {TIME_PERIOD_CONFIG[period].label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              {monthPeriods.map((period) => (
                <DropdownMenuItem
                  key={period}
                  onClick={() => setTimePeriod(period)}
                  className={cn("text-sm", timePeriod === period && "bg-gray-100 font-medium")}
                >
                  {TIME_PERIOD_CONFIG[period].label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              {otherPeriods.map((period) => (
                <DropdownMenuItem
                  key={period}
                  onClick={() => setTimePeriod(period)}
                  className={cn("text-sm", timePeriod === period && "bg-gray-100 font-medium")}
                >
                  {TIME_PERIOD_CONFIG[period].label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={openCustomDatePicker}
                className={cn("text-sm", timePeriod === "custom" && "bg-gray-100 font-medium")}
              >
                <CalendarIcon size={14} className="mr-2" />
                Custom range...
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        </div>
      </div>

      {/* Headline number + platform legend */}
      <div className="px-5 pt-4 pb-2">
        <div className="flex items-baseline gap-3">
          <span className="text-3xl font-semibold text-gray-900 tracking-tight">
            {hasData ? formatHeadlineValue(headlineValue) : "-"}
          </span>
          {percentChange !== null && (
            <span className={cn(
              "inline-flex items-center gap-0.5 text-sm font-medium px-1.5 py-0.5 rounded-md",
              percentChange >= 0
                ? "text-emerald-700 bg-emerald-50"
                : "text-red-700 bg-red-50"
            )}>
              {percentChange >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
              {Math.abs(percentChange).toFixed(1)}%
            </span>
          )}
        </div>
        {metric === "followers" && (
          <p className="text-[11px] text-gray-500 mt-2 max-w-xl leading-snug">
            YouTube shows net new subscribers per period. Other platforms show follower total from the latest sync in each bucket.
          </p>
        )}
        <div className="flex items-center gap-3 mt-2">
          {connectedPlatforms.map((platform) => {
            const isSelected = selectedPlatforms.has(platform);
            return (
              <button
                key={platform}
                onClick={() => togglePlatform(platform)}
                className={cn(
                  "flex items-center gap-1.5 text-xs transition-colors",
                  isSelected ? "text-gray-700" : "text-gray-300 hover:text-gray-500"
                )}
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: isSelected ? PLATFORM_COLORS[platform] : "#d1d5db",
                  }}
                />
                {PLATFORM_LABELS[platform]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Area chart */}
      <div className="flex-1 min-h-0 px-3 pb-3">
        {!hasData ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center">
            <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mb-2">
              <AlertCircle className="h-5 w-5 text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-900 mb-0.5">No data available</p>
            <p className="text-xs text-gray-500 max-w-[260px]">
              No {METRIC_LABELS[metric].toLowerCase()} data for the selected period.
            </p>
            {latestSelectedPlatformsUpdate != null && latestSelectedPlatformsUpdate < activeRangeStart.getTime() && (
              <p className="text-[11px] text-gray-500 max-w-[260px] mt-1">
                Latest update: {format(new Date(latestSelectedPlatformsUpdate), "MMM d, yyyy")}
              </p>
            )}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
              <defs>
                {platforms.map((platform) => (
                  <linearGradient key={`gradient-${platform}`} id={`gradient-${platform}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={PLATFORM_COLORS[platform]} stopOpacity={0.15} />
                    <stop offset="95%" stopColor={PLATFORM_COLORS[platform]} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: "#a1a1aa" }}
                tickLine={false}
                axisLine={false}
                dy={8}
                interval={totalBuckets > 12 ? Math.floor(totalBuckets / 6) : 0}
              />
              <YAxis
                tickFormatter={formatYAxisValue}
                tick={{ fontSize: 11, fill: "#a1a1aa" }}
                tickLine={false}
                axisLine={false}
                width={50}
                domain={yAxisDomain}
              />
              <Tooltip content={<CustomTooltip />} />
              {platforms.map((platform) => (
                <Area
                  key={platform}
                  type="monotone"
                  dataKey={platform}
                  name={PLATFORM_LABELS[platform]}
                  stroke={PLATFORM_COLORS[platform]}
                  strokeWidth={2}
                  fill={`url(#gradient-${platform})`}
                  connectNulls
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
