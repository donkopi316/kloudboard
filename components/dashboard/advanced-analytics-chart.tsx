"use client";

import { useState, useMemo, useCallback } from "react";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceLine,
  Brush,
} from "recharts";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { SocialPlatform } from "@/lib/types/social.types";
import { cn } from "@/lib/utils";
import { format, subDays, startOfDay, endOfDay, isWithinInterval, differenceInDays } from "date-fns";
import {
  BarChart3,
  LineChartIcon,
  AreaChartIcon,
  Calendar as CalendarIcon,
  Download,
  Settings2,
  TrendingUp,
  TrendingDown,
  Minus,
  Layers,
  Eye,
  EyeOff,
  Maximize2,
  RotateCcw,
  ChevronDown,
} from "lucide-react";

type ChartType = "line" | "area" | "bar";
type DatePreset = "7d" | "14d" | "30d" | "90d" | "365d" | "custom";

interface MetricConfig {
  label: string;
  value: string;
  key: string;
  prefix?: string;
  suffix?: string;
  color: string;
  description: string;
}

const METRICS: MetricConfig[] = [
  { label: "Views", value: "views", key: "total_views", color: "#3B82F6", description: "Total video/post views" },
  { label: "Subscribers", value: "subscribers", key: "subscribers_count", color: "#10B981", description: "Total followers/subscribers" },
  { label: "Revenue", value: "revenue", key: "estimated_revenue", prefix: "$", color: "#F59E0B", description: "Estimated ad revenue" },
  { label: "Watch Hours", value: "watch_hours", key: "total_watch_hours", suffix: " hrs", color: "#8B5CF6", description: "Total watch time" },
  { label: "Likes", value: "likes", key: "likes_count", color: "#EC4899", description: "Total likes received" },
  { label: "Comments", value: "comments", key: "comments_count", color: "#06B6D4", description: "Total comments" },
  { label: "Shares", value: "shares", key: "shares_count", color: "#84CC16", description: "Total shares" },
];

interface AdvancedAnalyticsChartProps {
  data: any[];
  platforms: SocialPlatform[];
  colors: Record<SocialPlatform, string>;
  icons: Record<SocialPlatform, React.ReactNode>;
  allHistoricalData?: any[];
}

export function AdvancedAnalyticsChart({
  data,
  platforms,
  colors,
}: AdvancedAnalyticsChartProps) {
  const [chartType, setChartType] = useState<ChartType>("area");
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>(["views"]);
  const [datePreset, setDatePreset] = useState<DatePreset>("30d");
  const [dateRange, setDateRange] = useState<{ from: Date; to: Date }>({
    from: subDays(new Date(), 30),
    to: new Date(),
  });
  const [showComparison, setShowComparison] = useState(false);
  const [showDataPoints, setShowDataPoints] = useState(false);
  const [showBrush, setShowBrush] = useState(false);
  const [stackedMode, setStackedMode] = useState(false);
  const [smoothCurve, setSmoothCurve] = useState(true);
  const [showAverage, setShowAverage] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleDatePresetChange = useCallback((preset: DatePreset) => {
    setDatePreset(preset);
    const now = new Date();
    switch (preset) {
      case "7d":
        setDateRange({ from: subDays(now, 7), to: now });
        break;
      case "14d":
        setDateRange({ from: subDays(now, 14), to: now });
        break;
      case "30d":
        setDateRange({ from: subDays(now, 30), to: now });
        break;
      case "90d":
        setDateRange({ from: subDays(now, 90), to: now });
        break;
      case "365d":
        setDateRange({ from: subDays(now, 365), to: now });
        break;
    }
  }, []);

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      const itemDate = new Date(item.date);
      return isWithinInterval(itemDate, {
        start: startOfDay(dateRange.from),
        end: endOfDay(dateRange.to),
      });
    });
  }, [data, dateRange]);

  const comparisonData = useMemo(() => {
    if (!showComparison) return [];
    const daysDiff = differenceInDays(dateRange.to, dateRange.from);
    const prevStart = subDays(dateRange.from, daysDiff + 1);
    const prevEnd = subDays(dateRange.from, 1);
    
    return data.filter((item) => {
      const itemDate = new Date(item.date);
      return isWithinInterval(itemDate, {
        start: startOfDay(prevStart),
        end: endOfDay(prevEnd),
      });
    });
  }, [data, dateRange, showComparison]);

  const stats = useMemo(() => {
    const result: Record<string, { current: number; previous: number; change: number; avg: number }> = {};
    
    selectedMetrics.forEach((metricValue) => {
      const metric = METRICS.find((m) => m.value === metricValue);
      if (!metric) return;

      let currentTotal = 0;
      let previousTotal = 0;

      filteredData.forEach((item) => {
        platforms.forEach((platform) => {
          if (item[platform]?.[metric.key]) {
            currentTotal += item[platform][metric.key];
          }
        });
      });

      if (showComparison) {
        comparisonData.forEach((item) => {
          platforms.forEach((platform) => {
            if (item[platform]?.[metric.key]) {
              previousTotal += item[platform][metric.key];
            }
          });
        });
      }

      const change = previousTotal > 0 ? ((currentTotal - previousTotal) / previousTotal) * 100 : 0;
      const avg = filteredData.length > 0 ? currentTotal / filteredData.length : 0;

      result[metricValue] = { current: currentTotal, previous: previousTotal, change, avg };
    });

    return result;
  }, [filteredData, comparisonData, selectedMetrics, platforms, showComparison]);

  const toggleMetric = (metricValue: string) => {
    setSelectedMetrics((prev) => {
      if (prev.includes(metricValue)) {
        return prev.length > 1 ? prev.filter((m) => m !== metricValue) : prev;
      }
      return [...prev, metricValue];
    });
  };

  const formatValue = (value: number, metricValue: string) => {
    const metric = METRICS.find((m) => m.value === metricValue);
    const prefix = metric?.prefix || "";
    const suffix = metric?.suffix || "";
    
    if (value >= 1_000_000) {
      return `${prefix}${(value / 1_000_000).toFixed(1)}M${suffix}`;
    }
    if (value >= 1_000) {
      return `${prefix}${(value / 1_000).toFixed(1)}K${suffix}`;
    }
    return `${prefix}${value.toFixed(0)}${suffix}`;
  };

  const exportData = () => {
    const headers = ["Date", ...platforms.flatMap((p) => selectedMetrics.map((m) => `${p}_${m}`))];
    const rows = filteredData.map((item) => {
      const row = [item.date];
      platforms.forEach((platform) => {
        selectedMetrics.forEach((metricValue) => {
          const metric = METRICS.find((m) => m.value === metricValue);
          row.push(item[platform]?.[metric?.key || ""] || 0);
        });
      });
      return row.join(",");
    });
    
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `analytics-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-popover/95 backdrop-blur-sm border border-border/50 rounded-xl shadow-xl p-4 min-w-[240px]">
          <p className="text-sm font-medium mb-3 text-foreground/80 border-b border-border/50 pb-2">
            {format(new Date(label), "EEEE, MMM d, yyyy")}
          </p>
          <div className="space-y-2">
            {payload.map((entry: any, index: number) => {
              const metricValue = entry.dataKey.split(".").pop() || "views";
              const metric = METRICS.find((m) => m.key === metricValue);
              return (
                <div key={index} className="flex items-center justify-between gap-4 text-sm">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="text-muted-foreground capitalize">
                      {entry.name?.replace(".", " - ") || metricValue}
                    </span>
                  </div>
                  <span className="font-mono font-medium text-foreground">
                    {metric?.prefix}{entry.value?.toLocaleString()}{metric?.suffix}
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

  const renderChart = () => {
    const commonProps = {
      data: filteredData,
      margin: { top: 10, right: 10, left: 10, bottom: showBrush ? 40 : 0 },
    };

    const renderLines = () =>
      platforms.flatMap((platform) =>
        selectedMetrics.map((metricValue) => {
          const metric = METRICS.find((m) => m.value === metricValue);
          if (!metric) return null;
          const dataKey = `${platform}.${metric.key}`;
          const color = selectedMetrics.length > 1 ? metric.color : colors[platform];

          if (chartType === "bar") {
            return (
              <Bar
                key={dataKey}
                dataKey={dataKey}
                name={`${platform} ${metric.label}`}
                fill={color}
                radius={[4, 4, 0, 0]}
                stackId={stackedMode ? "stack" : undefined}
              />
            );
          }

          if (chartType === "area") {
            return (
              <Area
                key={dataKey}
                type={smoothCurve ? "monotone" : "linear"}
                dataKey={dataKey}
                name={`${platform} ${metric.label}`}
                stroke={color}
                strokeWidth={2}
                fill={color}
                fillOpacity={0.1}
                dot={showDataPoints ? { r: 3, fill: color } : false}
                activeDot={{ r: 6, strokeWidth: 0 }}
                stackId={stackedMode ? "stack" : undefined}
              />
            );
          }

          return (
            <Line
              key={dataKey}
              type={smoothCurve ? "monotone" : "linear"}
              dataKey={dataKey}
              name={`${platform} ${metric.label}`}
              stroke={color}
              strokeWidth={2}
              dot={showDataPoints ? { r: 3, fill: color } : false}
              activeDot={{ r: 6, strokeWidth: 0 }}
            />
          );
        })
      );

    const ChartComponent = chartType === "bar" ? BarChart : chartType === "area" ? AreaChart : LineChart;

    return (
      <ResponsiveContainer width="100%" height={isFullscreen ? 600 : 400}>
        <ChartComponent {...commonProps}>
          <defs>
            {platforms.map((platform) => (
              <linearGradient key={platform} id={`gradient-${platform}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={colors[platform]} stopOpacity={0.3} />
                <stop offset="95%" stopColor={colors[platform]} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.4} />
          <XAxis
            dataKey="date"
            tickFormatter={(d) => format(new Date(d), "MMM d")}
            stroke="hsl(var(--muted-foreground))"
            fontSize={12}
            tickLine={false}
            axisLine={false}
            minTickGap={30}
          />
          <YAxis
            stroke="hsl(var(--muted-foreground))"
            fontSize={12}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => formatValue(v, selectedMetrics[0])}
            width={70}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend
            verticalAlign="top"
            height={36}
            iconType="circle"
            content={({ payload }) => (
              <div className="flex flex-wrap items-center justify-center gap-4 pb-4">
                {payload?.map((entry: any, index: number) => (
                  <div key={index} className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: entry.color }} />
                    <span className="text-sm text-muted-foreground">{entry.value}</span>
                  </div>
                ))}
              </div>
            )}
          />
          {showAverage && selectedMetrics.length === 1 && (
            <ReferenceLine
              y={stats[selectedMetrics[0]]?.avg || 0}
              stroke="hsl(var(--muted-foreground))"
              strokeDasharray="5 5"
              label={{ value: "Avg", position: "right", fill: "hsl(var(--muted-foreground))" }}
            />
          )}
          {renderLines()}
          {showBrush && <Brush dataKey="date" height={30} stroke="hsl(var(--primary))" />}
        </ChartComponent>
      </ResponsiveContainer>
    );
  };

  return (
    <div className="mb-12">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-xl font-light text-gray-900 tracking-tight">Analytics</h2>
        <div className="text-sm text-gray-400 font-medium tracking-wide">
          LAST 30 DAYS
        </div>
      </div>

      <div className="h-[240px] mb-6">
        {filteredData.length > 0 ? (
          renderChart()
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="text-gray-400 font-light">No data available</p>
          </div>
        )}
      </div>
    </div>
  );
}
