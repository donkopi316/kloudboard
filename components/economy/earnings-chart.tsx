"use client";

import { useMemo } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { LineChart } from "lucide-react";
import { PayoutLineWithDetails } from "@/lib/types/economy.types";

export interface FallbackTaskEarning {
  completedAt: string;
  amount: number;
  status?: string;
}

interface EarningsChartProps {
  payoutLines: PayoutLineWithDetails[];
  /** When payout lines are empty, use these to show earned amounts by month (e.g. from completed videos API). */
  fallbackTaskEarnings?: FallbackTaskEarning[];
}

export function EarningsChart({ payoutLines, fallbackTaskEarnings = [] }: EarningsChartProps) {
  const chartData = useMemo(() => {
    const monthlyData: Record<string, { earned: number; pending: number }> = {};

    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      monthlyData[key] = { earned: 0, pending: 0 };
    }

    payoutLines.forEach((line) => {
      // Bucket by: paid_at (when paid), else completed_at, else created_at so every line is counted
      const dateStr = line.paid_at || line.completed_at || line.created_at;
      if (!dateStr) return;
      const date = new Date(dateStr);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      if (!monthlyData[key]) return;

      if (line.status === "paid") {
        monthlyData[key].earned += Number(line.amount);
      } else if (line.status === "pending_approval" || line.status === "approved_unpaid" || line.status === "pending_payout" || line.status === "link_sent") {
        monthlyData[key].pending += Number(line.amount);
      }
    });

    // When payout lines are empty or chart would be all zeros, fill from completed tasks
    // using their payout status so the chart matches the wallet stats.
    const hasAnyFromLines = Object.values(monthlyData).some((d) => d.earned > 0 || d.pending > 0);
    if (!hasAnyFromLines && fallbackTaskEarnings.length > 0) {
      fallbackTaskEarnings.forEach((task) => {
        if (!task.amount || !task.completedAt) return;
        const date = new Date(task.completedAt);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        if (!monthlyData[key]) return;

        const status = task.status;
        if (!status || status === "paid") {
          // Default or explicit "paid" → earned
          monthlyData[key].earned += Number(task.amount);
        } else if (
          status === "pending_approval" ||
          status === "approved_unpaid" ||
          status === "pending_payout" ||
          status === "link_sent"
        ) {
          // Any non-paid payout state → pending
          monthlyData[key].pending += Number(task.amount);
        }
      });
    }

    return Object.entries(monthlyData).map(([key, data]) => {
      const [year, month] = key.split("-");
      const date = new Date(parseInt(year), parseInt(month) - 1);
      return {
        date: date.toLocaleDateString("en-US", {
          month: "short",
          year: "2-digit",
        }),
        earned: data.earned,
        pending: data.pending,
      };
    });
  }, [payoutLines, fallbackTaskEarnings]);

  const formatCurrency = (value: number) => {
    if (value >= 1000) {
      return `$${(value / 1000).toFixed(1)}k`;
    }
    return `$${value.toFixed(0)}`;
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border border-gray-100 rounded-xl shadow-lg p-4">
          <p className="font-semibold text-sm mb-2">{label}</p>
          {payload.map((entry: any, index: number) => (
            <p key={index} className="text-sm flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="text-muted-foreground">{entry.name}:</span>
              <span className="font-medium">${entry.value.toLocaleString()}</span>
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
      <div className="px-5 py-3.5 flex items-center justify-between border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
            <LineChart size={16} className="text-muted-foreground" />
          </div>
          <div>
            <h3 className="text-base font-semibold">Earnings Overview</h3>
            <p className="text-xs text-muted-foreground">Last 12 months</p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#2563EB]" />
            <span className="text-sm text-muted-foreground">Earned</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-gray-300" />
            <span className="text-sm text-muted-foreground">Pending</span>
          </div>
        </div>
      </div>
      <div className="p-6">
        <div className="h-[280px] min-h-[200px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
            <AreaChart
              data={chartData}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
            >
              <defs>
                <linearGradient id="earnedGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563EB" stopOpacity={0.12} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="pendingGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#9CA3AF" stopOpacity={0.1} />
                  <stop offset="95%" stopColor="#9CA3AF" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: "#a1a1aa" }}
                tickLine={false}
                axisLine={false}
                dy={10}
              />
              <YAxis
                tickFormatter={formatCurrency}
                tick={{ fontSize: 11, fill: "#a1a1aa" }}
                tickLine={false}
                axisLine={false}
                dx={-10}
              />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="earned"
                name="Earned"
                stroke="#2563EB"
                fill="url(#earnedGradient)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="pending"
                name="Pending"
                stroke="#9CA3AF"
                fill="url(#pendingGradient)"
                strokeWidth={2}
                strokeDasharray="5 5"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
