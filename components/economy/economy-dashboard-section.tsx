"use client";

import { useMemo } from "react";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EconomyChart } from "./economy-chart";
import { ExportDataButton } from "./export-data-button";
import {
  TimeFilterSelect,
  getDateRange,
  type TimeFilter,
} from "./time-filter-select";
import { formatCurrency } from "@/lib/economy/wage-calculator";
import { EconomyOverview as EconomyOverviewType } from "@/lib/types/economy.types";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Clock,
  Sparkles,
} from "lucide-react";

export type { TimeFilter };

interface Income {
  id: string;
  name: string;
  amount: number;
  date: string;
  payment_source?: string;
  is_recurring: boolean;
}

interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  is_recurring: boolean;
  is_payout_expense?: boolean;
}

interface EconomyDashboardSectionProps {
  overview: EconomyOverviewType | null;
  income: Income[];
  expenses: Expense[];
  timeFilter: TimeFilter;
  onTimeFilterChange: (filter: TimeFilter) => void;
}

export function EconomyDashboardSection({
  overview,
  income,
  expenses,
  timeFilter,
  onTimeFilterChange,
}: EconomyDashboardSectionProps) {
  const filteredIncome = useMemo(() => {
    const { start, end } = getDateRange(timeFilter);
    return income.filter(
      (i) => new Date(i.date) >= start && new Date(i.date) <= end,
    );
  }, [income, timeFilter]);

  const filteredExpenses = useMemo(() => {
    const { start, end } = getDateRange(timeFilter);
    return expenses.filter(
      (e) => new Date(e.date) >= start && new Date(e.date) <= end,
    );
  }, [expenses, timeFilter]);

  const totalIncome = useMemo(
    () => filteredIncome.reduce((s, i) => s + i.amount, 0),
    [filteredIncome],
  );
  const totalExpenses = useMemo(
    () => filteredExpenses.reduce((s, e) => s + e.amount, 0),
    [filteredExpenses],
  );
  const netProfit = totalIncome - totalExpenses;
  const pendingPayouts =
    (overview?.pending_approval_amount || 0) +
    (overview?.approved_awaiting_payout || 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-50/50">
      {}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-600/5 via-purple-600/5 to-emerald-600/5" />
        <div className="relative px-8 py-12">
          <div className="flex items-center justify-between mb-8">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl shadow-lg">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-gray-900 via-gray-800 to-gray-700 bg-clip-text text-transparent">
                  Financial Overview
                </h1>
              </div>
              <p className="text-lg text-gray-600 font-medium">
                Track your business performance and growth
              </p>
            </div>
            <div className="flex items-center gap-3">
              <TimeFilterSelect
                value={timeFilter}
                onChange={onTimeFilterChange}
              />
              <ExportDataButton
                income={filteredIncome}
                expenses={filteredExpenses}
                timeFilter={timeFilter}
              />
            </div>
          </div>

          {}
          <StatGrid columns={4} className="mb-12">
            <StatCard
              label="Total Income"
              value={formatCurrency(totalIncome)}
              icon={TrendingUp}
              gradient="from-emerald-500/10 to-green-500/10"
              trend={{
                value: 12.5,
                isPositive: true,
              }}
            />
            <StatCard
              label="Total Expenses"
              value={formatCurrency(totalExpenses)}
              icon={TrendingDown}
              gradient="from-orange-500/10 to-red-500/10"
              trend={{
                value: 8.2,
                isPositive: false,
              }}
            />
            <StatCard
              label="Net Profit"
              value={formatCurrency(netProfit)}
              icon={DollarSign}
              gradient={
                netProfit >= 0
                  ? "from-blue-500/10 to-cyan-500/10"
                  : "from-red-500/10 to-pink-500/10"
              }
              valueClassName={
                netProfit < 0 ? "text-red-600" : "text-emerald-600"
              }
              trend={{
                value: netProfit >= 0 ? 15.3 : 5.7,
                isPositive: netProfit >= 0,
              }}
            />
            <StatCard
              label="Pending Payouts"
              value={formatCurrency(pendingPayouts)}
              icon={Clock}
              gradient="from-purple-500/10 to-violet-500/10"
              trend={{
                value: 3.1,
                isPositive: false,
              }}
            />
          </StatGrid>
        </div>
      </div>

      {}
      <div className="px-8 pb-12">
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl border border-gray-200/50 shadow-xl shadow-gray-200/20 overflow-hidden">
          <div className="p-8 border-b border-gray-100/50">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-2 h-2 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full"></div>
              <h2 className="text-2xl font-bold text-gray-900">
                Income vs Expenses
              </h2>
            </div>
            <p style={{ color: "#707f93" }}>
              Monthly financial overview (last 12 months)
            </p>
          </div>
          <div className="p-8 bg-gradient-to-br from-gray-50/30 to-white">
            <EconomyChart income={income} expenses={expenses} />
          </div>
        </div>
      </div>
    </div>
  );
}
