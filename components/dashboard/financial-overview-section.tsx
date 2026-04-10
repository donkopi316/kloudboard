"use client";

import { useMemo, useState, useCallback } from "react";
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  Receipt,
  Wallet,
  Percent,
  BarChart3,
  LineChart,
  Filter,
  X,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";

import { cn } from "@/lib/utils";

// ── Types ──────────────────────────────────────────────────────────────

type TimeFilter = "this_month" | "last_month" | "this_quarter" | "this_year" | "all_time";
type Granularity = "day" | "week" | "month";
type ChartType = "area" | "bar";
type FinancialMetric = "income" | "expenses" | "profit" | "margin";

interface Income {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  payment_source?: string;
}

interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  payment_source?: string;
}

interface FinancialOverviewSectionProps {
  income: Income[];
  expenses: Expense[];
  loading?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────

const TIME_FILTER_LABELS: Record<TimeFilter, string> = {
  this_month: "This Month",
  last_month: "Last Month",
  this_quarter: "This Quarter",
  this_year: "This Year",
  all_time: "All Time",
};

const GRANULARITY_LABELS: Record<Granularity, string> = {
  day: "Daily",
  week: "Weekly",
  month: "Monthly",
};

function getDateRange(filter: TimeFilter): { start: Date; end: Date } {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  let start: Date;

  switch (filter) {
    case "this_month":
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "last_month":
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      end.setTime(new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59).getTime());
      break;
    case "this_quarter": {
      const quarter = Math.floor(now.getMonth() / 3);
      start = new Date(now.getFullYear(), quarter * 3, 1);
      break;
    }
    case "this_year":
      start = new Date(now.getFullYear(), 0, 1);
      break;
    case "all_time":
    default:
      start = new Date(2000, 0, 1);
      break;
  }
  return { start, end };
}

function getPreviousDateRange(filter: TimeFilter): { start: Date; end: Date } {
  const { start, end } = getDateRange(filter);
  const duration = end.getTime() - start.getTime();
  return {
    start: new Date(start.getTime() - duration),
    end: new Date(start.getTime() - 1),
  };
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}$${(abs / 1_000_000_000).toFixed(1)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  }
  return `${sign}$${abs.toFixed(0)}`;
}

// ── Component ──────────────────────────────────────────────────────────

export function FinancialOverviewSection({
  income,
  expenses,
  loading = false,
}: FinancialOverviewSectionProps) {
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("this_year");
  const [granularity, setGranularity] = useState<Granularity>("month");
  const [chartType, setChartType] = useState<ChartType>("area");
  const [activeMetric, setActiveMetric] = useState<FinancialMetric>("profit");
  const [showRecurringOnly, setShowRecurringOnly] = useState(false);
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  // Get unique payment sources for filtering
  const paymentSources = useMemo(() => {
    const sources = new Set<string>();
    income.forEach((i) => i.payment_source && sources.add(i.payment_source));
    expenses.forEach((e) => e.payment_source && sources.add(e.payment_source));
    return Array.from(sources).sort();
  }, [income, expenses]);

  // Filter data by time period, recurring, and source
  const { filteredIncome, filteredExpenses } = useMemo(() => {
    const { start, end } = getDateRange(timeFilter);

    let incomeFiltered = income.filter((i) => {
      const d = new Date(i.date);
      return d >= start && d <= end;
    });

    let expensesFiltered = expenses.filter((e) => {
      const d = new Date(e.date);
      return d >= start && d <= end;
    });

    if (showRecurringOnly) {
      incomeFiltered = incomeFiltered.filter((i) => i.is_recurring);
      expensesFiltered = expensesFiltered.filter((e) => e.is_recurring);
    }

    if (selectedSources.length > 0) {
      incomeFiltered = incomeFiltered.filter(
        (i) => i.payment_source && selectedSources.includes(i.payment_source),
      );
      expensesFiltered = expensesFiltered.filter(
        (e) => e.payment_source && selectedSources.includes(e.payment_source),
      );
    }

    return { filteredIncome: incomeFiltered, filteredExpenses: expensesFiltered };
  }, [income, expenses, timeFilter, showRecurringOnly, selectedSources]);

  // Previous period data for comparison
  const { prevIncome, prevExpenses } = useMemo(() => {
    const { start, end } = getPreviousDateRange(timeFilter);
    return {
      prevIncome: income.filter((i) => {
        const d = new Date(i.date);
        return d >= start && d <= end;
      }),
      prevExpenses: expenses.filter((e) => {
        const d = new Date(e.date);
        return d >= start && d <= end;
      }),
    };
  }, [income, expenses, timeFilter]);

  // KPI calculations
  const kpis = useMemo(() => {
    const totalIncome = filteredIncome.reduce((sum, i) => sum + Number(i.amount), 0);
    const totalExpenses = filteredExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const netProfit = totalIncome - totalExpenses;
    const profitMargin = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;

    const prevTotalIncome = prevIncome.reduce((sum, i) => sum + Number(i.amount), 0);
    const prevTotalExpenses = prevExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const prevNetProfit = prevTotalIncome - prevTotalExpenses;
    const prevProfitMargin = prevTotalIncome > 0 ? (prevNetProfit / prevTotalIncome) * 100 : 0;

    const incomeChange = prevTotalIncome > 0 ? ((totalIncome - prevTotalIncome) / prevTotalIncome) * 100 : null;
    const expenseChange = prevTotalExpenses > 0 ? ((totalExpenses - prevTotalExpenses) / prevTotalExpenses) * 100 : null;
    const profitChange = prevNetProfit !== 0 ? ((netProfit - prevNetProfit) / Math.abs(prevNetProfit)) * 100 : null;
    const marginChange = prevProfitMargin !== 0 ? profitMargin - prevProfitMargin : null;

    return [
      {
        key: "income" as const,
        label: "Total Income",
        icon: <Wallet size={14} />,
        value: totalIncome,
        formattedValue: formatCompact(totalIncome),
        pctChange: incomeChange,
        positiveIsGood: true,
      },
      {
        key: "expenses" as const,
        label: "Total Expenses",
        icon: <Receipt size={14} />,
        value: totalExpenses,
        formattedValue: formatCompact(totalExpenses),
        pctChange: expenseChange,
        positiveIsGood: false,
      },
      {
        key: "profit" as const,
        label: "Net Profit",
        icon: <DollarSign size={14} />,
        value: netProfit,
        formattedValue: formatCompact(netProfit),
        pctChange: profitChange,
        positiveIsGood: true,
      },
      {
        key: "margin" as const,
        label: "Profit Margin",
        icon: <Percent size={14} />,
        value: profitMargin,
        formattedValue: `${profitMargin.toFixed(1)}%`,
        pctChange: marginChange,
        positiveIsGood: true,
      },
    ];
  }, [filteredIncome, filteredExpenses, prevIncome, prevExpenses]);

  // Chart data aggregated by granularity
  const chartData = useMemo(() => {
    const grouped = new Map<string, { income: number; expenses: number }>();

    const addToGroup = (date: string, type: "income" | "expenses", amount: number) => {
      const d = new Date(date);
      let key: string;

      switch (granularity) {
        case "day":
          key = d.toISOString().split("T")[0];
          break;
        case "week": {
          const weekStart = new Date(d);
          weekStart.setDate(d.getDate() - d.getDay());
          key = weekStart.toISOString().split("T")[0];
          break;
        }
        case "month":
          key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
          break;
      }

      if (!grouped.has(key)) {
        grouped.set(key, { income: 0, expenses: 0 });
      }
      grouped.get(key)![type] += Number(amount);
    };

    filteredIncome.forEach((i) => addToGroup(i.date, "income", i.amount));
    filteredExpenses.forEach((e) => addToGroup(e.date, "expenses", e.amount));

    return Array.from(grouped.entries())
      .map(([key, data]) => ({
        date: key,
        income: data.income,
        expenses: data.expenses,
        profit: data.income - data.expenses,
        margin: data.income > 0 ? ((data.income - data.expenses) / data.income) * 100 : 0,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredIncome, filteredExpenses, granularity]);

  const formatDateLabel = useCallback(
    (dateString: string) => {
      const date = new Date(dateString);
      switch (granularity) {
        case "day":
          return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        case "week":
          return `W ${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
        case "month":
          return date.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
      }
    },
    [granularity],
  );

  const toggleSource = (source: string) => {
    setSelectedSources((prev) =>
      prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source],
    );
  };

  const activeFiltersCount =
    (showRecurringOnly ? 1 : 0) + (selectedSources.length > 0 ? 1 : 0);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border border-gray-100 rounded-xl shadow-lg p-3 min-w-[180px]">
          <p className="font-semibold text-xs text-gray-900 mb-2">{formatDateLabel(label)}</p>
          <div className="space-y-1.5">
            {payload.map((entry: any, index: number) => (
              <div key={index} className="flex items-center justify-between gap-4">
                <span className="text-[11px] text-gray-500 flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                  {entry.name}
                </span>
                <span className="text-xs font-semibold text-gray-900">
                  {entry.name === "Margin" ? `${entry.value.toFixed(1)}%` : formatCurrency(entry.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }
    return null;
  };

  // Skeleton loading
  if (loading) {
    return (
      <div className="flex gap-3 h-full">
        <div className="w-[200px] shrink-0 flex flex-col gap-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 px-4 py-3">
              <div className="h-4 bg-gray-100 rounded animate-pulse w-20 mb-2" />
              <div className="h-7 bg-gray-100 rounded animate-pulse w-24" />
            </div>
          ))}
        </div>
        <div className="flex-1 bg-white rounded-xl border border-gray-200 p-6">
          <div className="h-6 bg-gray-100 rounded animate-pulse w-48 mb-4" />
          <div className="h-[280px] bg-gray-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  const hasData = income.length > 0 || expenses.length > 0;

  if (!hasData) {
    return (
      <div className="flex items-center justify-center h-full bg-white rounded-xl border border-gray-200 px-6">
        <div className="text-center">
          <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mb-3 mx-auto">
            <DollarSign className="h-6 w-6 text-gray-400" />
          </div>
          <p className="text-sm font-medium text-gray-900 mb-1">No financial data</p>
          <p className="text-xs text-gray-500 max-w-xs">
            Add income and expense entries in the Economy section to see your financial overview here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 h-full">
      {/* Left — KPI cards */}
      <div className="w-[200px] shrink-0 flex flex-col gap-2">
        {kpis.map((kpi) => {
          const isActive = activeMetric === kpi.key;
          const isPositive = kpi.pctChange !== null && kpi.pctChange >= 0;
          const isGood = kpi.positiveIsGood ? isPositive : !isPositive;
          return (
            <button
              key={kpi.key}
              onClick={() => setActiveMetric(kpi.key)}
              className={cn(
                "bg-white rounded-xl border px-4 py-3 text-left transition-all hover:shadow-sm",
                isActive
                  ? "border-gray-900 ring-1 ring-gray-900/10 shadow-sm"
                  : "border-gray-200 hover:border-gray-300",
              )}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <span className={cn("text-gray-400", isActive && "text-gray-600")}>{kpi.icon}</span>
                <span className="text-[11px] font-medium text-gray-500">{kpi.label}</span>
              </div>
              <div className="flex items-end justify-between gap-1">
                <span
                  className={cn(
                    "text-xl font-bold leading-none",
                    kpi.key === "profit" && kpi.value < 0 ? "text-red-600" : "text-gray-900",
                  )}
                >
                  {kpi.formattedValue}
                </span>
                {kpi.pctChange !== null && (
                  <span
                    className={cn(
                      "text-[10px] font-medium flex items-center gap-0.5 leading-none mb-0.5",
                      isGood ? "text-emerald-600" : "text-red-500",
                    )}
                  >
                    {isPositive ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
                    {Math.abs(kpi.pctChange).toFixed(1)}%
                  </span>
                )}
              </div>
              <p className="text-[10px] text-gray-400 mt-1">vs previous period</p>
            </button>
          );
        })}
      </div>

      {/* Right — Chart with filters */}
      <div className="flex-1 min-w-0 bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col">
        {/* Chart header with filters */}
        <div className="px-5 py-3 border-b border-gray-100 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2.5">
              <LineChart size={14} className="text-gray-500" />
              <h3 className="text-xs font-semibold text-gray-900">Financial Overview</h3>
            </div>
            <div className="flex items-center gap-1.5">
              {/* Filter toggle */}
              <button
                onClick={() => setShowFilters(!showFilters)}
                className={cn(
                  "flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors",
                  showFilters || activeFiltersCount > 0
                    ? "bg-gray-900 text-white"
                    : "text-gray-500 hover:text-gray-700 hover:bg-gray-100",
                )}
              >
                <Filter size={12} />
                Filters
                {activeFiltersCount > 0 && (
                  <span className="bg-white text-gray-900 text-[9px] font-bold px-1 rounded-full min-w-[14px] text-center">
                    {activeFiltersCount}
                  </span>
                )}
              </button>

              {/* Chart type toggle */}
              <div className="flex items-center gap-0.5 bg-gray-100 rounded-md p-0.5">
                <button
                  onClick={() => setChartType("area")}
                  className={cn(
                    "px-2 py-1 rounded text-[11px] font-medium transition-all",
                    chartType === "area" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700",
                  )}
                >
                  <LineChart size={12} />
                </button>
                <button
                  onClick={() => setChartType("bar")}
                  className={cn(
                    "px-2 py-1 rounded text-[11px] font-medium transition-all",
                    chartType === "bar" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700",
                  )}
                >
                  <BarChart3 size={12} />
                </button>
              </div>
            </div>
          </div>

          {/* Filter row 1: Time period + Granularity */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Time period pills */}
            {(Object.keys(TIME_FILTER_LABELS) as TimeFilter[]).map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeFilter(tf)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors",
                  timeFilter === tf
                    ? "bg-gray-900 text-white"
                    : "text-gray-500 hover:text-gray-700 hover:bg-gray-100",
                )}
              >
                {TIME_FILTER_LABELS[tf]}
              </button>
            ))}

            <span className="w-px h-4 bg-gray-200 mx-1" />

            {/* Granularity pills */}
            {(Object.keys(GRANULARITY_LABELS) as Granularity[]).map((g) => (
              <button
                key={g}
                onClick={() => setGranularity(g)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors",
                  granularity === g
                    ? "bg-gray-200 text-gray-900"
                    : "text-gray-500 hover:text-gray-700 hover:bg-gray-100",
                )}
              >
                {GRANULARITY_LABELS[g]}
              </button>
            ))}
          </div>

          {/* Filter row 2: Advanced filters (collapsible) */}
          {showFilters && (
            <div className="mt-2.5 pt-2.5 border-t border-gray-100 space-y-2">
              {/* Recurring toggle */}
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showRecurringOnly}
                    onChange={(e) => setShowRecurringOnly(e.target.checked)}
                    className="rounded border-gray-300 text-gray-900 focus:ring-gray-900/20 h-3.5 w-3.5"
                  />
                  <span className="text-[11px] font-medium text-gray-600">Recurring only</span>
                </label>
              </div>

              {/* Payment source filter */}
              {paymentSources.length > 0 && (
                <div>
                  <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wider mb-1.5">
                    Payment Source
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {paymentSources.map((source) => (
                      <button
                        key={source}
                        onClick={() => toggleSource(source)}
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors border",
                          selectedSources.includes(source)
                            ? "bg-gray-900 text-white border-gray-900"
                            : "text-gray-500 border-gray-200 hover:border-gray-300",
                        )}
                      >
                        {source}
                      </button>
                    ))}
                    {selectedSources.length > 0 && (
                      <button
                        onClick={() => setSelectedSources([])}
                        className="px-2 py-0.5 rounded-full text-[10px] font-medium text-red-500 hover:bg-red-50 transition-colors flex items-center gap-0.5"
                      >
                        <X size={10} />
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Legend */}
        <div className="px-5 pt-3 flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
            <span className="text-[11px] text-gray-500">Income</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#93c5fd]" />
            <span className="text-[11px] text-gray-500">Expenses</span>
          </div>
          {(activeMetric === "profit" || activeMetric === "margin") && (
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span className="text-[11px] text-gray-500">
                {activeMetric === "profit" ? "Net Profit" : "Margin"}
              </span>
            </div>
          )}
        </div>

        {/* Chart */}
        <div className="flex-1 min-h-0 px-5 pb-4 pt-2">
          {chartData.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-xs text-gray-400">No data for selected filters</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {chartType === "area" ? (
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#93c5fd" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#93c5fd" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashProfitGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatDateLabel}
                    tick={{ fontSize: 11, fill: "#a1a1aa" }}
                    tickLine={false}
                    axisLine={false}
                    dy={10}
                  />
                  <YAxis
                    tickFormatter={activeMetric === "margin" ? (v: number) => `${v.toFixed(0)}%` : formatCompact}
                    tick={{ fontSize: 11, fill: "#a1a1aa" }}
                    tickLine={false}
                    axisLine={false}
                    dx={-10}
                  />
                  <RechartsTooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Income"
                    stroke="#2563EB"
                    fill="url(#dashIncomeGrad)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#93c5fd"
                    fill="url(#dashExpenseGrad)"
                    strokeWidth={2}
                  />
                  {activeMetric === "profit" && (
                    <Area
                      type="monotone"
                      dataKey="profit"
                      name="Net Profit"
                      stroke="#10B981"
                      fill="url(#dashProfitGrad)"
                      strokeWidth={2}
                    />
                  )}
                  {activeMetric === "margin" && (
                    <Area
                      type="monotone"
                      dataKey="margin"
                      name="Margin"
                      stroke="#10B981"
                      fill="url(#dashProfitGrad)"
                      strokeWidth={2}
                    />
                  )}
                </AreaChart>
              ) : (
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatDateLabel}
                    tick={{ fontSize: 11, fill: "#a1a1aa" }}
                    tickLine={false}
                    axisLine={false}
                    dy={10}
                  />
                  <YAxis
                    tickFormatter={activeMetric === "margin" ? (v: number) => `${v.toFixed(0)}%` : formatCompact}
                    tick={{ fontSize: 11, fill: "#a1a1aa" }}
                    tickLine={false}
                    axisLine={false}
                    dx={-10}
                  />
                  <RechartsTooltip content={<CustomTooltip />} />
                  <Bar dataKey="income" name="Income" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#bfdbfe" radius={[4, 4, 0, 0]} />
                  {activeMetric === "profit" && (
                    <Bar dataKey="profit" name="Net Profit" fill="#10B981" radius={[4, 4, 0, 0]} />
                  )}
                </BarChart>
              )}
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
