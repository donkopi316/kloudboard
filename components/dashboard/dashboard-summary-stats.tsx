"use client";

import { TrendingUp, TrendingDown, DollarSign } from "lucide-react";

interface DashboardSummaryStatsProps {
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  profitMargin: number;
  timePeriodLabel: string;
}

export function DashboardSummaryStats({
  totalIncome,
  totalExpenses,
  netProfit,
  profitMargin,
  timePeriodLabel,
}: DashboardSummaryStatsProps) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="bg-white rounded-lg p-3 border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="flex items-center justify-between mb-1">
          <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Total Income</p>
          <div className="h-6 w-6 rounded bg-emerald-50 flex items-center justify-center">
            <TrendingUp className="h-3 w-3 text-emerald-500" />
          </div>
        </div>
        <p className="text-lg font-semibold text-gray-900 tabular-nums">
          {formatCurrency(totalIncome)}
        </p>
        <p className="text-[10px] text-gray-400 mt-0.5">{timePeriodLabel}</p>
      </div>

      <div className="bg-white rounded-lg p-3 border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="flex items-center justify-between mb-1">
          <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Total Expenses</p>
          <div className="h-6 w-6 rounded bg-red-50 flex items-center justify-center">
            <TrendingDown className="h-3 w-3 text-red-400" />
          </div>
        </div>
        <p className="text-lg font-semibold text-gray-900 tabular-nums">
          {formatCurrency(totalExpenses)}
        </p>
        <p className="text-[10px] text-gray-400 mt-0.5">{timePeriodLabel}</p>
      </div>

      <div className="bg-white rounded-lg p-3 border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="flex items-center justify-between mb-1">
          <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Net Profit</p>
          <div className={`h-6 w-6 rounded flex items-center justify-center ${
            netProfit >= 0 ? 'bg-emerald-50' : 'bg-red-50'
          }`}>
            <DollarSign className={`h-3 w-3 ${
              netProfit >= 0 ? 'text-emerald-500' : 'text-red-400'
            }`} />
          </div>
        </div>
        <p className={`text-lg font-semibold tabular-nums ${
          netProfit >= 0 ? 'text-gray-900' : 'text-red-600'
        }`}>
          {formatCurrency(netProfit)}
        </p>
        <p className="text-[10px] text-gray-400 mt-0.5">{timePeriodLabel}</p>
      </div>

      <div className="bg-white rounded-lg p-3 border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="flex items-center justify-between mb-1">
          <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Profit Margin</p>
          <div className={`h-6 w-6 rounded flex items-center justify-center ${
            profitMargin >= 0 ? 'bg-blue-50' : 'bg-orange-50'
          }`}>
            <span className={`text-[10px] font-bold ${
              profitMargin >= 0 ? 'text-blue-500' : 'text-orange-500'
            }`}>%</span>
          </div>
        </div>
        <p className={`text-lg font-semibold tabular-nums ${
          profitMargin >= 0 ? 'text-gray-900' : 'text-orange-600'
        }`}>
          {profitMargin.toFixed(1)}%
        </p>
        <p className="text-[10px] text-gray-400 mt-0.5">Efficiency ratio</p>
      </div>
    </div>
  );
}
