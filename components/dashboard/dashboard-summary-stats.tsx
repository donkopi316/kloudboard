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
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-6 border border-blue-200 shadow-sm hover:shadow-md transition-shadow">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-500 rounded-lg shadow-sm">
              <TrendingUp className="h-5 w-5 text-white" />
            </div>
            <h3 className="text-sm font-semibold text-blue-900">Total Income</h3>
          </div>
        </div>
        <div className="space-y-1">
          <p className="text-3xl font-bold text-blue-900">
            {formatCurrency(totalIncome)}
          </p>
          <p className="text-xs text-blue-700">{timePeriodLabel}</p>
        </div>
      </div>

      <div className="bg-gradient-to-br from-pink-50 to-pink-100 rounded-lg p-6 border border-pink-200 shadow-sm hover:shadow-md transition-shadow">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-pink-500 rounded-lg shadow-sm">
              <TrendingDown className="h-5 w-5 text-white" />
            </div>
            <h3 className="text-sm font-semibold text-pink-900">Total Expenses</h3>
          </div>
        </div>
        <div className="space-y-1">
          <p className="text-3xl font-bold text-pink-900">
            {formatCurrency(totalExpenses)}
          </p>
          <p className="text-xs text-pink-700">{timePeriodLabel}</p>
        </div>
      </div>

      <div className={`bg-gradient-to-br rounded-lg p-6 border shadow-sm hover:shadow-md transition-shadow ${
        netProfit >= 0 
          ? 'from-green-50 to-green-100 border-green-200' 
          : 'from-red-50 to-red-100 border-red-200'
      }`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={`p-2 rounded-lg shadow-sm ${
              netProfit >= 0 ? 'bg-green-500' : 'bg-red-500'
            }`}>
              <DollarSign className="h-5 w-5 text-white" />
            </div>
            <h3 className={`text-sm font-semibold ${
              netProfit >= 0 ? 'text-green-900' : 'text-red-900'
            }`}>
              Net Profit
            </h3>
          </div>
        </div>
        <div className="space-y-1">
          <p className={`text-3xl font-bold ${
            netProfit >= 0 ? 'text-green-900' : 'text-red-900'
          }`}>
            {formatCurrency(netProfit)}
          </p>
          <p className={`text-xs ${
            netProfit >= 0 ? 'text-green-700' : 'text-red-700'
          }`}>
            {timePeriodLabel}
          </p>
        </div>
      </div>

      <div className={`bg-gradient-to-br rounded-lg p-6 border shadow-sm hover:shadow-md transition-shadow ${
        profitMargin >= 0 
          ? 'from-emerald-50 to-emerald-100 border-emerald-200' 
          : 'from-orange-50 to-orange-100 border-orange-200'
      }`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={`p-2 rounded-lg shadow-sm ${
              profitMargin >= 0 ? 'bg-emerald-500' : 'bg-orange-500'
            }`}>
              <div className="h-5 w-5 flex items-center justify-center text-white font-bold text-xs">
                %
              </div>
            </div>
            <h3 className={`text-sm font-semibold ${
              profitMargin >= 0 ? 'text-emerald-900' : 'text-orange-900'
            }`}>
              Profit Margin
            </h3>
          </div>
        </div>
        <div className="space-y-1">
          <p className={`text-3xl font-bold ${
            profitMargin >= 0 ? 'text-emerald-900' : 'text-orange-900'
          }`}>
            {profitMargin.toFixed(1)}%
          </p>
          <p className={`text-xs ${
            profitMargin >= 0 ? 'text-emerald-700' : 'text-orange-700'
          }`}>
            Efficiency ratio
          </p>
        </div>
      </div>
    </div>
  );
}
