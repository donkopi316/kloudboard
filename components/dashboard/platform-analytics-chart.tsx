"use client";

import { useMemo, useState, useEffect } from "react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart as RechartsLineChart,
  Line,
  Area,
  AreaChart,
} from "recharts";
import { BarChart3, LineChart, TrendingUp, ChevronDown, Calendar as CalendarIcon, AlertCircle } from "lucide-react";
import { SocialPlatform } from "@/lib/types/social.types";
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
import { format } from "date-fns";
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

export type ChartMetric = "followers" | "views" | "engagements" | "watch_hours";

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

interface TimePeriodConfig {
  label: string;
  shortLabel: string;
  days: number;
  group: "recent" | "months" | "other";
}

export const TIME_PERIOD_CONFIG: Record<TimePeriod, TimePeriodConfig> = {
  "7d": { label: "Last 7 days", shortLabel: "7 days", days: 7, group: "recent" },
  "14d": { label: "Last 14 days", shortLabel: "14 days", days: 14, group: "recent" },
  "30d": { label: "Last 30 days", shortLabel: "30 days", days: 30, group: "recent" },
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
  views: "Views",
  engagements: "Likes",
  watch_hours: "Watch Hours",
};

// Metric descriptions for clarity
const METRIC_DESCRIPTIONS: Record<ChartMetric, string> = {
  followers: "Total follower count over time",
  views: "Total views accumulated",
  engagements: "Likes, comments & shares",
  watch_hours: "Hours watched",
};

interface PlatformStat {
  connection_id: string;
  platform: SocialPlatform;
  subscribers_count: number;
  total_views: number;
  likes_count?: number;
  total_watch_hours?: number;
  period_date?: string;
  period_start?: string;
}

interface PlatformAnalyticsChartProps {
  stats: PlatformStat[];
  allPlatforms: SocialPlatform[];
  connectedPlatforms: SocialPlatform[];
  onPlatformSelectionChange?: (platforms: SocialPlatform[]) => void;
  onTimePeriodChange?: (period: TimePeriod) => void;
}

export function PlatformAnalyticsChart({
  stats,
  allPlatforms,
  connectedPlatforms,
  onPlatformSelectionChange,
  onTimePeriodChange,
}: PlatformAnalyticsChartProps) {
  const [chartType, setChartType] = useState<"line" | "bar">("line");
  const [metric, setMetric] = useState<ChartMetric>("followers");
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("12m");
  const [selectedPlatforms, setSelectedPlatforms] = useState<Set<SocialPlatform>>(
    new Set(connectedPlatforms)
  );
  const [customRange, setCustomRange] = useState<DateRange | undefined>();
  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    onPlatformSelectionChange?.(Array.from(selectedPlatforms));
  }, [selectedPlatforms, onPlatformSelectionChange]);

  useEffect(() => {
    onTimePeriodChange?.(timePeriod);
  }, [timePeriod, onTimePeriodChange]);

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
      case "views":
        return stat.total_views || 0;
      case "engagements":
        return stat.likes_count || 0;
      case "watch_hours":
        return stat.total_watch_hours || 0;
      default:
        return 0;
    }
  };

  const platforms = Array.from(selectedPlatforms);
  const periodConfig = TIME_PERIOD_CONFIG[timePeriod];

  // Get date range
  const getDateRange = () => {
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
  };

  const getTimePeriodLabel = () => {
    if (timePeriod === "custom" && customRange?.from) {
      const from = format(customRange.from, "MMM d");
      const to = customRange.to ? format(customRange.to, "MMM d") : "Now";
      return `${from} – ${to}`;
    }
    return TIME_PERIOD_CONFIG[timePeriod].shortLabel;
  };

  // Process and prepare chart data
  const { chartData, hasData, dataPoints } = useMemo(() => {
    const { start: periodStart, end: periodEnd } = getDateRange();

    // Filter stats within date range and for selected platforms
    const relevantStats = stats.filter((stat) => {
      if (!selectedPlatforms.has(stat.platform)) return false;
      const dateStr = stat.period_date || stat.period_start;
      if (!dateStr) return false;
      const date = new Date(dateStr);
      return date >= periodStart && date <= periodEnd;
    });

    if (relevantStats.length === 0) {
      return { chartData: [], hasData: false, dataPoints: 0 };
    }

    // Group stats by platform and date
    const statsByPlatformDate: Record<string, Record<string, PlatformStat>> = {};

    relevantStats.forEach((stat) => {
      const dateStr = stat.period_date || stat.period_start;
      if (!dateStr) return;

      const date = new Date(dateStr);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

      if (!statsByPlatformDate[stat.platform]) {
        statsByPlatformDate[stat.platform] = {};
      }

      // Keep the stat with the highest value for this period
      const existing = statsByPlatformDate[stat.platform][key];
      if (!existing || getMetricValue(stat) > getMetricValue(existing)) {
        statsByPlatformDate[stat.platform][key] = stat;
      }
    });

    // Get all unique months that have data
    const allMonths = new Set<string>();
    Object.values(statsByPlatformDate).forEach((platformStats) => {
      Object.keys(platformStats).forEach((month) => allMonths.add(month));
    });

    // Sort months chronologically
    const sortedMonths = Array.from(allMonths).sort();

    // Build chart data
    const data = sortedMonths.map((monthKey) => {
      const [year, month] = monthKey.split("-");
      const date = new Date(parseInt(year), parseInt(month) - 1);

      const dataPoint: Record<string, any> = {
        date: date.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
        fullDate: date.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      };

      platforms.forEach((platform) => {
        const stat = statsByPlatformDate[platform]?.[monthKey];
        dataPoint[platform] = stat ? getMetricValue(stat) : null;
      });

      return dataPoint;
    });

    // Filter out data points where all platforms have null values
    const filteredData = data.filter((point) =>
      platforms.some((p) => point[p] !== null && point[p] > 0)
    );

    return {
      chartData: filteredData,
      hasData: filteredData.length > 0,
      dataPoints: filteredData.length
    };
  }, [stats, platforms, metric, timePeriod, selectedPlatforms]);

  const formatValue = (value: number) => {
    if (value === null || value === undefined) return "-";
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
    return value.toLocaleString();
  };

  const formatYAxisValue = (value: number) => {
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(0)}K`;
    return value.toString();
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0]?.payload;
      return (
        <div className="bg-white border border-gray-200 rounded-xl shadow-lg p-4 min-w-[180px]">
          <p className="font-semibold text-sm mb-3 text-gray-900">
            {dataPoint?.fullDate || label}
          </p>
          <div className="space-y-2">
            {payload.map((entry: any, index: number) => {
              if (entry.value === null) return null;
              return (
                <div key={index} className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="text-sm text-gray-600">
                      {PLATFORM_LABELS[entry.dataKey as SocialPlatform]}
                    </span>
                  </div>
                  <span className="text-sm font-semibold text-gray-900">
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
        if (val !== null && val > maxValue) {
          maxValue = val;
        }
      });
    });

    // Add 10% padding to max
    const paddedMax = maxValue * 1.1;

    // Round to nice numbers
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
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
              <TrendingUp size={16} className="text-muted-foreground" />
            </div>
            <div>
              <h3 className="text-base font-semibold">Analytics</h3>
              <p className="text-xs text-muted-foreground">
                {METRIC_DESCRIPTIONS[metric]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {showDatePicker ? (
              <Popover open={showDatePicker} onOpenChange={setShowDatePicker}>
                <PopoverTrigger asChild>
                  <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-gray-200 transition-colors">
                    <CalendarIcon size={12} className="text-muted-foreground" />
                    {getTimePeriodLabel()}
                    <ChevronDown size={12} />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end" sideOffset={8}>
                  <div className="p-3">
                    <Calendar
                      mode="range"
                      selected={customRange}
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
                          onClick={() => { setCustomRange(undefined); setShowDatePicker(false); }}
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
                <DropdownMenuTrigger className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-gray-200 transition-colors">
                  <CalendarIcon size={12} className="text-muted-foreground" />
                  {getTimePeriodLabel()}
                  <ChevronDown size={12} />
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
                    onSelect={() => setShowDatePicker(true)}
                    className={cn("text-sm", timePeriod === "custom" && "bg-gray-100 font-medium")}
                  >
                    <CalendarIcon size={14} className="mr-2" />
                    Custom range...
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <div className="flex items-center bg-gray-100 rounded-lg p-0.5">
              <button
                onClick={() => setChartType("line")}
                className={cn(
                  "p-1.5 rounded-md transition-all",
                  chartType === "line" ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <LineChart size={14} />
              </button>
              <button
                onClick={() => setChartType("bar")}
                className={cn(
                  "p-1.5 rounded-md transition-all",
                  chartType === "bar" ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <BarChart3 size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Filters Row */}
      <div className="px-6 py-3 border-b border-gray-100 bg-gray-50/50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            {(Object.keys(METRIC_LABELS) as ChartMetric[]).map((m) => (
              <button
                key={m}
                onClick={() => setMetric(m)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-medium transition-all",
                  metric === m ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-200"
                )}
              >
                {METRIC_LABELS[m]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {connectedPlatforms.map((platform) => {
              const isSelected = selectedPlatforms.has(platform);
              return (
                <button
                  key={platform}
                  onClick={() => togglePlatform(platform)}
                  className={cn(
                    "flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-all border",
                    isSelected
                      ? "bg-white border-gray-200 shadow-sm"
                      : "bg-transparent border-transparent text-gray-400 hover:bg-gray-100"
                  )}
                >
                  <span
                    className={cn(
                      "h-3 w-3 rounded-sm flex items-center justify-center text-white",
                      isSelected ? "" : "border border-gray-300"
                    )}
                    style={{ backgroundColor: isSelected ? PLATFORM_COLORS[platform] : "transparent" }}
                  >
                    {isSelected && (
                      <svg className="h-2 w-2" viewBox="0 0 12 12" fill="none">
                        <path d="M10 3L4.5 8.5L2 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </span>
                  {PLATFORM_LABELS[platform]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="p-6">
        {!hasData ? (
          // Empty state
          <div className="h-[280px] flex flex-col items-center justify-center text-center">
            <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
              <AlertCircle className="h-6 w-6 text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-900 mb-1">No data available</p>
            <p className="text-xs text-gray-500 max-w-[280px]">
              There's no {METRIC_LABELS[metric].toLowerCase()} data for the selected platforms in {TIME_PERIOD_CONFIG[timePeriod].label.toLowerCase()}.
            </p>
          </div>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {/* Use bars when there are few data points, otherwise use selected chart type */}
              {(chartType === "bar" || dataPoints <= 2) ? (
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                  barCategoryGap={dataPoints <= 2 ? "20%" : "10%"}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "#a1a1aa" }}
                    tickLine={false}
                    axisLine={false}
                    dy={10}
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
                    <Bar
                      key={platform}
                      dataKey={platform}
                      name={PLATFORM_LABELS[platform]}
                      fill={PLATFORM_COLORS[platform]}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={dataPoints <= 2 ? 80 : 40}
                    />
                  ))}
                </BarChart>
              ) : (
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    {platforms.map((platform) => (
                      <linearGradient key={`gradient-${platform}`} id={`gradient-${platform}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={PLATFORM_COLORS[platform]} stopOpacity={0.1} />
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
                    dy={10}
                    interval={dataPoints > 12 ? Math.floor(dataPoints / 6) : 0}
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
              )}
            </ResponsiveContainer>
          </div>
        )}

        {/* Data info footer */}
        {hasData && (
          <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between">
            <p className="text-xs text-gray-500">
              Showing {dataPoints} data point{dataPoints !== 1 ? "s" : ""} · {TIME_PERIOD_CONFIG[timePeriod].label}
            </p>
            <p className="text-xs text-gray-400">
              {dataPoints <= 2 && chartType === "line" ? "Bar chart used for limited data" : "Data aggregated monthly"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}