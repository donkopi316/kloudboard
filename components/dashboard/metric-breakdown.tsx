"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { SocialPlatform, PLATFORM_CONFIGS, formatNumber, formatRevenue } from "@/lib/types/social.types";
import { cn } from "@/lib/utils";
import {
  Eye,
  Users,
  DollarSign,
  Clock,
  Heart,
  MessageCircle,
  Share2,
  TrendingUp,
  TrendingDown,
  BarChart3,
  PieChartIcon,
} from "lucide-react";
import { SiYoutube, SiInstagram, SiTiktok, SiFacebook, SiX } from "react-icons/si";

interface MetricBreakdownProps {
  data: any[];
  platforms: SocialPlatform[];
  colors: Record<SocialPlatform, string>;
}

const METRICS = [
  { id: "views", label: "Views", key: "total_views", icon: Eye, format: formatNumber },
  { id: "subscribers", label: "Followers", key: "subscribers_count", icon: Users, format: formatNumber },
  { id: "revenue", label: "Revenue", key: "estimated_revenue", icon: DollarSign, format: formatRevenue },
  { id: "watch_hours", label: "Watch Hours", key: "total_watch_hours", icon: Clock, format: (v: number) => `${formatNumber(v)} hrs` },
  { id: "likes", label: "Likes", key: "likes_count", icon: Heart, format: formatNumber },
  { id: "comments", label: "Comments", key: "comments_count", icon: MessageCircle, format: formatNumber },
  { id: "shares", label: "Shares", key: "shares_count", icon: Share2, format: formatNumber },
];

const platformIcons: Record<SocialPlatform, React.ReactNode> = {
  youtube: <SiYoutube className="h-5 w-5" />,
  instagram: <SiInstagram className="h-5 w-5" />,
  tiktok: <SiTiktok className="h-5 w-5" />,
  facebook: <SiFacebook className="h-5 w-5" />,
  twitter: <SiX className="h-5 w-5" />,
};

export function MetricBreakdown({ data, platforms, colors }: MetricBreakdownProps) {
  const [selectedMetric, setSelectedMetric] = useState("views");
  const [chartView, setChartView] = useState<"pie" | "bar">("pie");

  const breakdown = useMemo(() => {
    const metric = METRICS.find((m) => m.id === selectedMetric);
    if (!metric) return [];

    const totals: Record<SocialPlatform, number> = {} as Record<SocialPlatform, number>;
    platforms.forEach((p) => (totals[p] = 0));

    data.forEach((item) => {
      platforms.forEach((platform) => {
        if (item[platform]?.[metric.key]) {
          totals[platform] += item[platform][metric.key];
        }
      });
    });

    const total = Object.values(totals).reduce((sum, v) => sum + v, 0);

    return platforms
      .map((platform) => ({
        platform,
        name: PLATFORM_CONFIGS[platform]?.name || platform,
        value: totals[platform],
        percentage: total > 0 ? (totals[platform] / total) * 100 : 0,
        color: colors[platform],
      }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [data, platforms, selectedMetric, colors]);

  const growthRates = useMemo((): Record<SocialPlatform, number> => {
    if (data.length < 2) return {} as Record<SocialPlatform, number>;

    const midpoint = Math.floor(data.length / 2);
    const firstHalf = data.slice(0, midpoint);
    const secondHalf = data.slice(midpoint);

    const rates: Record<SocialPlatform, number> = {} as Record<SocialPlatform, number>;
    const metric = METRICS.find((m) => m.id === selectedMetric);
    if (!metric) return rates;

    platforms.forEach((platform) => {
      let firstTotal = 0;
      let secondTotal = 0;

      firstHalf.forEach((item) => {
        if (item[platform]?.[metric.key]) {
          firstTotal += item[platform][metric.key];
        }
      });

      secondHalf.forEach((item) => {
        if (item[platform]?.[metric.key]) {
          secondTotal += item[platform][metric.key];
        }
      });

      rates[platform] = firstTotal > 0 ? ((secondTotal - firstTotal) / firstTotal) * 100 : 0;
    });

    return rates;
  }, [data, platforms, selectedMetric]);

  const totalValue = breakdown.reduce((sum, item) => sum + item.value, 0);
  const currentMetric = METRICS.find((m) => m.id === selectedMetric);

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      return (
        <div className="bg-popover/95 backdrop-blur-sm border border-border/50 rounded-lg shadow-xl p-3 min-w-[160px]">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="font-medium">{item.name}</span>
          </div>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Value:</span>
              <span className="font-mono font-medium">{currentMetric?.format(item.value)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Share:</span>
              <span className="font-mono font-medium">{item.percentage.toFixed(1)}%</span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <Card className="border-border/50 bg-card/50 backdrop-blur-sm shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl font-semibold tracking-tight">Platform Breakdown</CardTitle>
            <CardDescription>
              Compare metrics across your connected platforms
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={chartView === "pie" ? "default" : "outline"}
              size="sm"
              className="gap-2"
              onClick={() => setChartView("pie")}
            >
              <PieChartIcon className="h-4 w-4" />
              Pie
            </Button>
            <Button
              variant={chartView === "bar" ? "default" : "outline"}
              size="sm"
              className="gap-2"
              onClick={() => setChartView("bar")}
            >
              <BarChart3 className="h-4 w-4" />
              Bar
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-4">
          {METRICS.map((metric) => {
            const Icon = metric.icon;
            const isSelected = selectedMetric === metric.id;
            return (
              <Button
                key={metric.id}
                variant={isSelected ? "default" : "outline"}
                size="sm"
                className={cn("gap-2", isSelected && "shadow-sm")}
                onClick={() => setSelectedMetric(metric.id)}
              >
                <Icon className="h-4 w-4" />
                {metric.label}
              </Button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="pt-0">
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-[300px]">
            {breakdown.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                {chartView === "pie" ? (
                  <PieChart>
                    <Pie
                      data={breakdown}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                      dataKey="value"
                    >
                      {breakdown.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                    <Legend
                      verticalAlign="bottom"
                      height={36}
                      content={({ payload }) => (
                        <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
                          {payload?.map((entry: any, index: number) => (
                            <div key={index} className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: entry.color }} />
                              <span className="text-sm text-muted-foreground">{entry.value}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    />
                  </PieChart>
                ) : (
                  <BarChart data={breakdown} layout="vertical" margin={{ left: 20, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} opacity={0.3} />
                    <XAxis type="number" tickFormatter={(v) => currentMetric?.format(v) || v} fontSize={12} />
                    <YAxis type="category" dataKey="name" width={80} fontSize={12} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                      {breakdown.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                No data available
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b">
              <span className="text-sm font-medium text-muted-foreground">Platform</span>
              <span className="text-sm font-medium text-muted-foreground">
                {currentMetric?.label} / Growth
              </span>
            </div>

            {breakdown.map((item) => {
              const growth = growthRates[item.platform as SocialPlatform] || 0;
              return (
                <div key={item.platform} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center"
                        style={{ backgroundColor: `${item.color}15` }}
                      >
                        <div style={{ color: item.color }}>
                          {platformIcons[item.platform as SocialPlatform]}
                        </div>
                      </div>
                      <div>
                        <p className="font-medium">{item.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.percentage.toFixed(1)}% of total
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-medium">{currentMetric?.format(item.value)}</p>
                      <div className={cn(
                        "text-xs flex items-center justify-end gap-1",
                        growth > 0 ? "text-green-600" : growth < 0 ? "text-red-600" : "text-muted-foreground"
                      )}>
                        {growth > 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : growth < 0 ? (
                          <TrendingDown className="h-3 w-3" />
                        ) : null}
                        {growth !== 0 ? `${Math.abs(growth).toFixed(1)}%` : "No change"}
                      </div>
                    </div>
                  </div>
                  <Progress value={item.percentage} className="h-2" />
                </div>
              );
            })}

            <div className="pt-4 border-t">
              <div className="flex items-center justify-between">
                <span className="font-medium">Total</span>
                <span className="font-mono font-bold text-lg">
                  {currentMetric?.format(totalValue)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
