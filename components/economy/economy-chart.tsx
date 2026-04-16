"use client";

import { useEffect, useMemo, ReactNode, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import { BarChart3, LineChart } from "lucide-react";
import { type TimeFilter, getDateRange } from "./time-filter-select";
import { calendarMonthKey, calendarDayKey } from "@/lib/economy/recurring";

interface ChartDataPoint {
  date: string;
  income: number;
  expenses: number;
  net: number;
}

interface Income {
  id: string;
  amount: number;
  date: string;
}

interface Expense {
  id: string;
  amount: number;
  date: string;
}

interface EconomyChartProps {
  income: Income[];
  expenses: Expense[];
  chartType?: "area" | "bar";
  onChartTypeChange?: (type: "area" | "bar") => void;
  headerAction?: ReactNode;
  timeFilter?: TimeFilter;
}

export function EconomyChart({
  income,
  expenses,
  chartType = "area",
  onChartTypeChange,
  headerAction,
  timeFilter,
}: EconomyChartProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);
  const chartData = useMemo(() => {
    const now = new Date();

    const useDailyBuckets =
      timeFilter === "today" ||
      timeFilter === "last_7_days" ||
      timeFilter === "last_30_days";

    if (useDailyBuckets && timeFilter) {
      const { start, end } = getDateRange(timeFilter);
      const dailyData: Record<string, { income: number; expenses: number }> = {};
      const dayOrder: string[] = [];
      const cursor = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate(),
      );
      const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
      while (cursor <= endDay) {
        const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
        dailyData[key] = { income: 0, expenses: 0 };
        dayOrder.push(key);
        cursor.setDate(cursor.getDate() + 1);
      }

      income.forEach((item) => {
        const key = calendarDayKey(item.date);
        if (dailyData[key]) {
          dailyData[key].income += Number(item.amount);
        }
      });

      expenses.forEach((item) => {
        const key = calendarDayKey(item.date);
        if (dailyData[key]) {
          dailyData[key].expenses += Number(item.amount);
        }
      });

      return dayOrder.map((key) => {
        const data = dailyData[key];
        const [y, m, d] = key.split("-").map((x) => parseInt(x, 10));
        const date = new Date(y, m - 1, d);
        return {
          date: date.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          income: data.income,
          expenses: data.expenses,
          net: data.income - data.expenses,
        };
      });
    }

    const monthlyData: Record<string, { income: number; expenses: number }> = {};

    let monthCount = 12;
    if (timeFilter === "this_month" || timeFilter === "last_month") {
      monthCount = 1;
    } else if (timeFilter === "this_quarter") {
      monthCount = 3;
    } else if (timeFilter === "this_year") {
      monthCount = now.getMonth() + 1;
    }

    for (let i = monthCount - 1; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      monthlyData[key] = { income: 0, expenses: 0 };
    }

    income.forEach((item) => {
      const key = calendarMonthKey(item.date);
      if (monthlyData[key]) {
        monthlyData[key].income += Number(item.amount);
      }
    });

    expenses.forEach((item) => {
      const key = calendarMonthKey(item.date);
      if (monthlyData[key]) {
        monthlyData[key].expenses += Number(item.amount);
      }
    });

    return Object.entries(monthlyData).map(([key, data]) => {
      const [year, month] = key.split("-");
      const date = new Date(parseInt(year), parseInt(month) - 1);
      return {
        date: date.toLocaleDateString("en-US", {
          month: "short",
          year: "2-digit",
        }),
        income: data.income,
        expenses: data.expenses,
        net: data.income - data.expenses,
      };
    });
  }, [income, expenses, timeFilter]);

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

  if (!ready) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-gray-100">
          <div className="h-6 w-32 rounded-full bg-gray-100 animate-pulse" />
          <div className="h-8 w-24 rounded-full bg-gray-100 animate-pulse" />
        </div>
        <div className="p-6">
          <div className="h-[280px] w-full rounded-xl bg-gray-50 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
      <div className="px-5 py-3.5 flex items-center justify-between border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
            <LineChart size={16} className="text-muted-foreground" />
          </div>
          <div>
            <h3 className="text-base font-semibold">Financial Overview</h3>
            <p className="text-xs text-muted-foreground">Financial Overview</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {headerAction}
          {onChartTypeChange && (
            <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => onChartTypeChange("area")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${chartType === "area"
                    ? "bg-white text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                <LineChart size={14} />
                Area
              </button>
              <button
                onClick={() => onChartTypeChange("bar")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${chartType === "bar"
                    ? "bg-white text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                <BarChart3 size={14} />
                Bar
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="p-6">
        {/* Legend */}
        <div className="flex items-center gap-6 mb-6">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#2563EB]" />
            <span className="text-sm text-muted-foreground">Income</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-blue-200" />
            <span className="text-sm text-muted-foreground">Expenses</span>
          </div>
        </div>
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === "area" ? (
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 28, left: 12, bottom: 12 }}
              >
                <defs>
                  <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#93c5fd" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#93c5fd" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
                <XAxis
                  dataKey="date"
                  padding={{ left: 4, right: 20 }}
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
                  width={72}
                  tickMargin={8}
                />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke="#2563EB"
                  fill="url(#incomeGradient)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses"
                  stroke="#93c5fd"
                  fill="url(#expenseGradient)"
                  strokeWidth={2}
                />
              </AreaChart>
            ) : (
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 28, left: 12, bottom: 12 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
                <XAxis
                  dataKey="date"
                  padding={{ left: 4, right: 20 }}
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
                  width={72}
                  tickMargin={8}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar
                  dataKey="income"
                  name="Income"
                  fill="#2563EB"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="expenses"
                  name="Expenses"
                  fill="#bfdbfe"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
