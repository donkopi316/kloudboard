"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { TrendingUp, TrendingDown, DollarSign, Calendar } from "lucide-react";

type ChartType = "area" | "line";
type Granularity = "day" | "week" | "month";
type ComparisonMode = "off" | "previous";

interface FinancialGraphWidgetProps {
  income: any[];
  expenses: any[];
  timePeriod: string;
}

export function FinancialGraphWidget({
  income,
  expenses,
  timePeriod,
}: FinancialGraphWidgetProps) {
  const [chartType, setChartType] = useState<ChartType>("area");
  const [granularity, setGranularity] = useState<Granularity>("day");
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>("off");

  const { currentPeriodData, previousPeriodData } = useMemo(() => {
    if (comparisonMode === "off") {
      return { currentPeriodData: [...income, ...expenses], previousPeriodData: [] };
    }

    const allDates = [...income, ...expenses].map(t => new Date(t.date).getTime());
    if (allDates.length === 0) return { currentPeriodData: [], previousPeriodData: [] };

    const maxDate = new Date(Math.max(...allDates));
    const minDate = new Date(Math.min(...allDates));
    const periodLength = maxDate.getTime() - minDate.getTime();
    const midPoint = new Date(minDate.getTime() + periodLength / 2);

    const currentIncome = income.filter(i => new Date(i.date) >= midPoint);
    const currentExpenses = expenses.filter(e => new Date(e.date) >= midPoint);
    const previousIncome = income.filter(i => new Date(i.date) < midPoint);
    const previousExpenses = expenses.filter(e => new Date(e.date) < midPoint);

    return {
      currentPeriodData: [...currentIncome, ...currentExpenses],
      previousPeriodData: [...previousIncome, ...previousExpenses],
    };
  }, [income, expenses, comparisonMode]);

  const chartData = useMemo(() => {
    const dataToUse = comparisonMode === "off" 
      ? [...income, ...expenses]
      : currentPeriodData;

    const allTransactions = dataToUse
      .map(t => ({
        date: t.date,
        amount: t.amount,
        type: income.some(i => i.id === t.id) ? 'income' as const : 'expense' as const,
      }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    if (allTransactions.length === 0) return [];

    const grouped = new Map<string, { income: number; expenses: number }>();
    
    allTransactions.forEach(transaction => {
      const date = new Date(transaction.date);
      let key: string;

      switch (granularity) {
        case "day":
          key = date.toISOString().split('T')[0];
          break;
        case "week":
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
          break;
        case "month":
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          break;
      }

      if (!grouped.has(key)) {
        grouped.set(key, { income: 0, expenses: 0 });
      }

      const group = grouped.get(key)!;
      if (transaction.type === 'income') {
        group.income += transaction.amount;
      } else {
        group.expenses += transaction.amount;
      }
    });

    return Array.from(grouped.entries())
      .map(([date, data]) => ({
        date,
        income: data.income,
        expenses: data.expenses,
        profit: data.income - data.expenses,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [income, expenses, granularity, comparisonMode, currentPeriodData]);

  const previousChartData = useMemo(() => {
    if (comparisonMode === "off" || previousPeriodData.length === 0) return [];

    const allTransactions = previousPeriodData
      .map(t => ({
        date: t.date,
        amount: t.amount,
        type: income.some(i => i.id === t.id) ? 'income' as const : 'expense' as const,
      }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    if (allTransactions.length === 0) return [];

    const grouped = new Map<string, { income: number; expenses: number }>();
    
    allTransactions.forEach(transaction => {
      const date = new Date(transaction.date);
      let key: string;

      switch (granularity) {
        case "day":
          key = date.toISOString().split('T')[0];
          break;
        case "week":
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
          break;
        case "month":
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          break;
      }

      if (!grouped.has(key)) {
        grouped.set(key, { income: 0, expenses: 0 });
      }

      const group = grouped.get(key)!;
      if (transaction.type === 'income') {
        group.income += transaction.amount;
      } else {
        group.expenses += transaction.amount;
      }
    });

    return Array.from(grouped.entries())
      .map(([date, data]) => ({
        date,
        income: data.income,
        expenses: data.expenses,
        profit: data.income - data.expenses,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [previousPeriodData, granularity, income, comparisonMode]);

  const comparisonStats = useMemo(() => {
    if (comparisonMode === "off" || previousChartData.length === 0) {
      return null;
    }

    const previousIncome = previousChartData.reduce((sum, d) => sum + d.income, 0);
    const previousExpenses = previousChartData.reduce((sum, d) => sum + d.expenses, 0);
    const previousProfit = previousIncome - previousExpenses;

    const currentIncome = chartData.reduce((sum, d) => sum + d.income, 0);
    const currentExpenses = chartData.reduce((sum, d) => sum + d.expenses, 0);
    const currentProfit = currentIncome - currentExpenses;

    const incomeChange = previousIncome > 0 ? ((currentIncome - previousIncome) / previousIncome) * 100 : 0;
    const expensesChange = previousExpenses > 0 ? ((currentExpenses - previousExpenses) / previousExpenses) * 100 : 0;
    const profitChange = previousProfit !== 0 ? ((currentProfit - previousProfit) / Math.abs(previousProfit)) * 100 : 0;

    return {
      previousIncome,
      previousExpenses,
      previousProfit,
      currentIncome,
      currentExpenses,
      currentProfit,
      incomeChange,
      expensesChange,
      profitChange,
    };
  }, [chartData, previousChartData, comparisonMode]);

  const stats = useMemo(() => {
    const totalIncome = income.reduce((sum, i) => sum + i.amount, 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = totalIncome - totalExpenses;
    const profitMargin = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;

    const midpoint = Math.floor(chartData.length / 2);
    const firstHalf = chartData.slice(0, midpoint);
    const secondHalf = chartData.slice(midpoint);

    const firstHalfProfit = firstHalf.reduce((sum, d) => sum + d.profit, 0);
    const secondHalfProfit = secondHalf.reduce((sum, d) => sum + d.profit, 0);
    const trend = firstHalfProfit > 0 
      ? ((secondHalfProfit - firstHalfProfit) / Math.abs(firstHalfProfit)) * 100 
      : 0;

    return {
      totalIncome,
      totalExpenses,
      netProfit,
      profitMargin,
      trend,
    };
  }, [income, expenses, chartData, comparisonMode, comparisonStats]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    switch (granularity) {
      case "day":
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      case "week":
        return `Week of ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
      case "month":
        return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-4 min-w-[200px]">
          <p className="font-semibold text-gray-900 mb-2">{formatDate(label)}</p>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-blue-600 flex items-center gap-1">
                <TrendingUp className="h-3 w-3" />
                Income
              </span>
              <span className="text-sm font-semibold text-blue-600">
                {formatCurrency(payload[0].value)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-pink-600 flex items-center gap-1">
                <TrendingDown className="h-3 w-3" />
                Expenses
              </span>
              <span className="text-sm font-semibold text-pink-600">
                {formatCurrency(payload[1].value)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 pt-2 border-t">
              <span className="text-sm text-green-600 font-medium flex items-center gap-1">
                <DollarSign className="h-3 w-3" />
                Profit
              </span>
              <span className="text-sm font-bold text-green-600">
                {formatCurrency(payload[2].value)}
              </span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  if (chartData.length === 0) {
    return (
      <Card className="border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] rounded-xl bg-white">
        <CardHeader>
          <CardTitle className="text-lg font-bold text-gray-900">Financial Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-[300px] text-muted-foreground">
            <p>No financial data available for this period</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] rounded-xl bg-white overflow-hidden">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-lg font-bold text-gray-900 mb-1">
              Financial Overview
            </CardTitle>
            <p className="text-sm text-gray-500">
              Track income, expenses, and profit over time
            </p>
          </div>
          
          {}
          <div className="flex flex-wrap items-center gap-2">
<Select value={granularity} onValueChange={(value) => setGranularity(value as Granularity)}>
              <SelectTrigger className="w-[110px] h-9 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="day">Daily</SelectItem>
                <SelectItem value="week">Weekly</SelectItem>
                <SelectItem value="month">Monthly</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant={comparisonMode === "previous" ? "default" : "outline"}
              size="sm"
              className="h-9 px-3 text-xs"
              onClick={() => setComparisonMode(comparisonMode === "off" ? "previous" : "off")}
            >
              {comparisonMode === "previous" ? "Hide" : "Compare"} Previous
            </Button>

            <div className="flex rounded-lg border border-gray-200 overflow-hidden">
              <Button
                variant={chartType === "area" ? "default" : "ghost"}
                size="sm"
                className="h-9 px-3 text-xs rounded-none"
                onClick={() => setChartType("area")}
              >
                Area
              </Button>
              <Button
                variant={chartType === "line" ? "default" : "ghost"}
                size="sm"
                className="h-9 px-3 text-xs rounded-none border-l"
                onClick={() => setChartType("line")}
              >
                Line
              </Button>
            </div>
          </div>
        </div>

        {}
        {comparisonMode === "off" ? (
          <div className="grid grid-cols-3 gap-4 mt-4 pt-4 border-t border-gray-100">
            <div>
              <p className="text-xs text-gray-500 mb-1">Net Profit</p>
              <p className={`text-lg font-bold ${stats.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {formatCurrency(stats.netProfit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">Profit Margin</p>
              <p className={`text-lg font-bold ${stats.profitMargin >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {stats.profitMargin.toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">Trend</p>
              <p className={`text-lg font-bold flex items-center gap-1 ${stats.trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {stats.trend >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                {Math.abs(stats.trend).toFixed(1)}%
              </p>
            </div>
          </div>
        ) : comparisonStats ? (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <div className="grid grid-cols-3 gap-4">
              {}
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-blue-700">Income</p>
                  <div className={`flex items-center gap-1 text-xs font-semibold ${
                    comparisonStats.incomeChange >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {comparisonStats.incomeChange >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {Math.abs(comparisonStats.incomeChange).toFixed(1)}%
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-blue-600">Current:</span>
                    <span className="text-sm font-bold text-blue-900">
                      {formatCurrency(comparisonStats.currentIncome)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-blue-500/70">Previous:</span>
                    <span className="text-xs text-blue-700">
                      {formatCurrency(comparisonStats.previousIncome)}
                    </span>
                  </div>
                </div>
              </div>

              {}
              <div className="bg-pink-50 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-pink-700">Expenses</p>
                  <div className={`flex items-center gap-1 text-xs font-semibold ${
                    comparisonStats.expensesChange <= 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {comparisonStats.expensesChange >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {Math.abs(comparisonStats.expensesChange).toFixed(1)}%
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-pink-600">Current:</span>
                    <span className="text-sm font-bold text-pink-900">
                      {formatCurrency(comparisonStats.currentExpenses)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-pink-500/70">Previous:</span>
                    <span className="text-xs text-pink-700">
                      {formatCurrency(comparisonStats.previousExpenses)}
                    </span>
                  </div>
                </div>
              </div>

              {}
              <div className="bg-green-50 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-green-700">Net Profit</p>
                  <div className={`flex items-center gap-1 text-xs font-semibold ${
                    comparisonStats.profitChange >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {comparisonStats.profitChange >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {Math.abs(comparisonStats.profitChange).toFixed(1)}%
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-green-600">Current:</span>
                    <span className="text-sm font-bold text-green-900">
                      {formatCurrency(comparisonStats.currentProfit)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-green-500/70">Previous:</span>
                    <span className="text-xs text-green-700">
                      {formatCurrency(comparisonStats.previousProfit)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="p-6 pt-0">
        <ResponsiveContainer width="100%" height={350}>
          {chartType === "area" ? (
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="expensesGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EC4899" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#EC4899" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="profitGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatDate}
                stroke="#9CA3AF"
                fontSize={12}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
              />
              <YAxis
                tickFormatter={(value: number) => {
                  const abs = Math.abs(value);
                  const sign = value < 0 ? "-" : "";
                  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
                  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(0)}K`;
                  return `${sign}$${abs}`;
                }}
                stroke="#9CA3AF"
                fontSize={12}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
                width={60}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend 
                wrapperStyle={{ paddingTop: '20px' }}
                iconType="circle"
                formatter={(value: string) => <span className="text-sm text-gray-600">{value}</span>}
              />
              <Area
                type="monotone"
                dataKey="income"
                stroke="#3B82F6"
                strokeWidth={2}
                fill="url(#incomeGradient)"
                name="Income"
              />
              <Area
                type="monotone"
                dataKey="expenses"
                stroke="#EC4899"
                strokeWidth={2}
                fill="url(#expensesGradient)"
                name="Expenses"
              />
              <Area
                type="monotone"
                dataKey="profit"
                stroke="#10B981"
                strokeWidth={2}
                fill="url(#profitGradient)"
                name="Net Profit"
              />
            </AreaChart>
          ) : (
            <LineChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatDate}
                stroke="#9CA3AF"
                fontSize={12}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
              />
              <YAxis
                tickFormatter={(value: number) => {
                  const abs = Math.abs(value);
                  const sign = value < 0 ? "-" : "";
                  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
                  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(0)}K`;
                  return `${sign}$${abs}`;
                }}
                stroke="#9CA3AF"
                fontSize={12}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
                width={60}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend 
                wrapperStyle={{ paddingTop: '20px' }}
                iconType="circle"
                formatter={(value: string) => <span className="text-sm text-gray-600">{value}</span>}
              />
              <Line
                type="monotone"
                dataKey="income"
                stroke="#3B82F6"
                strokeWidth={3}
                dot={{ fill: '#3B82F6', r: 4 }}
                activeDot={{ r: 6 }}
                name="Income"
              />
              <Line
                type="monotone"
                dataKey="expenses"
                stroke="#EC4899"
                strokeWidth={3}
                dot={{ fill: '#EC4899', r: 4 }}
                activeDot={{ r: 6 }}
                name="Expenses"
              />
              <Line
                type="monotone"
                dataKey="profit"
                stroke="#10B981"
                strokeWidth={3}
                dot={{ fill: '#10B981', r: 4 }}
                activeDot={{ r: 6 }}
                name="Net Profit"
              />
            </LineChart>
          )}
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
