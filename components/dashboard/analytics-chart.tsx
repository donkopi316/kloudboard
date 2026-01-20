"use client";

import { useState } from "react";
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { SocialChannelStats, SocialPlatform } from "@/lib/types/social.types";
import { format } from "date-fns";

interface AnalyticsChartProps {
    data: any[];
    platforms: SocialPlatform[];
    colors: Record<SocialPlatform, string>;
    icons: Record<SocialPlatform, React.ReactNode>;
}

const METRICS = [
    { label: "Views", value: "views", key: "total_views" },
    { label: "Subscribers", value: "subscribers", key: "subscribers_count" },
    { label: "Revenue", value: "revenue", key: "estimated_revenue", prefix: "$" },
    { label: "Watch Hours", value: "watch_hours", key: "total_watch_hours" },
];

export function AnalyticsChart({ data, platforms, colors, icons }: AnalyticsChartProps) {
    const [metric, setMetric] = useState(METRICS[0]);

    const formatDate = (dateStr: string) => {
        if (!dateStr) return "";
        const date = new Date(dateStr);
        return format(date, "MMM d");
    };

    const CustomTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-popover/95 backdrop-blur-sm border border-border/50 rounded-xl shadow-xl p-4 min-w-[200px]">
                    <p className="text-sm font-medium mb-3 text-foreground/80 border-b border-border/50 pb-2">
                        {format(new Date(label), "MMM d, yyyy")}
                    </p>
                    <div className="space-y-2">
                        {payload.map((entry: any) => (
                            <div key={entry.name} className="flex items-center justify-between gap-4 text-sm">
                                <div className="flex items-center gap-2">
                                    <div
                                        className="w-2 h-2 rounded-full ring-2 ring-white/10"
                                        style={{ backgroundColor: entry.color }}
                                    />
                                    <span className="text-muted-foreground capitalize">{entry.name}</span>
                                </div>
                                <span className="font-mono font-medium text-foreground">
                                    {metric.prefix}{entry.value.toLocaleString()}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            );
        }
        return null;
    };

    return (
        <Card className="border-border/50 bg-card/50 backdrop-blur-sm shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-7">
                <div className="space-y-1">
                    <CardTitle className="text-xl font-semibold tracking-tight">Analytics Overview</CardTitle>
                    <CardDescription>
                        Performance trends over time
                    </CardDescription>
                </div>
                <Select
                    value={metric.value}
                    onValueChange={(val) => setMetric(METRICS.find((m) => m.value === val) || METRICS[0])}
                >
                    <SelectTrigger className="w-[180px] bg-background/50 backdrop-blur-sm">
                        <SelectValue placeholder="Select metric" />
                    </SelectTrigger>
                    <SelectContent>
                        {METRICS.map((m) => (
                            <SelectItem key={m.value} value={m.value}>
                                {m.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </CardHeader>
            <CardContent>
                <div className="h-[400px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                            data={data}
                            margin={{
                                top: 5,
                                right: 10,
                                left: 10,
                                bottom: 0,
                            }}
                        >
                            <defs>
                                {platforms.map((platform) => (
                                    <linearGradient key={platform} id={`gradient-${platform}`} x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor={colors[platform]} stopOpacity={0.3} />
                                        <stop offset="95%" stopColor={colors[platform]} stopOpacity={0} />
                                    </linearGradient>
                                ))}
                            </defs>
                            <CartesianGrid
                                strokeDasharray="3 3"
                                vertical={false}
                                stroke="hsl(var(--border))"
                                opacity={0.4}
                            />
                            <XAxis
                                dataKey="date"
                                tickFormatter={formatDate}
                                stroke="hsl(var(--muted-foreground))"
                                fontSize={12}
                                tickLine={false}
                                axisLine={false}
                                dy={10}
                                minTickGap={30}
                            />
                            <YAxis
                                stroke="hsl(var(--muted-foreground))"
                                fontSize={12}
                                tickLine={false}
                                axisLine={false}
                                dx={-10}
                                tickFormatter={(value) =>
                                    `${metric.prefix || ""}${Intl.NumberFormat('en-US', { notation: "compact", compactDisplay: "short" }).format(value)}`
                                }
                            />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'hsl(var(--muted-foreground))', strokeWidth: 1, strokeDasharray: '4 4', opacity: 0.5 }} />
                            <Legend
                                verticalAlign="top"
                                height={36}
                                iconType="circle"
                                wrapperStyle={{ paddingBottom: '20px' }}
                                content={({ payload }) => {
                                    if (!payload) return null;

                                    return (
                                        <div className="flex flex-wrap items-center justify-center gap-6 pb-4">
                                            {payload.map((entry: any, index: number) => {
                                                const platform = entry.value as SocialPlatform;
                                                const color = entry.color;

                                                return (
                                                    <div key={`legend-${index}`} className="flex items-center gap-2">
                                                        <div className="flex items-center justify-center">
                                                            {icons[platform]}
                                                        </div>
                                                        <span className="text-sm font-medium capitalize text-muted-foreground">
                                                            {platform}
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    );
                                }}
                            />
                            {platforms.map((platform) => (
                                <Line
                                    key={platform}
                                    type="monotone"
                                    dataKey={`${platform}.${metric.key}`}
                                    name={platform}
                                    stroke={colors[platform]}
                                    strokeWidth={3}
                                    dot={false}
                                    activeDot={{ r: 6, strokeWidth: 0, fill: colors[platform] }}
                                    fill={`url(#gradient-${platform})`}
                                />
                            ))}
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </CardContent>
        </Card>
    );
}
