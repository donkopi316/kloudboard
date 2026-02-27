"use client";

import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { Plus, Edit2, Trash2, RefreshCcw, Search, Clock } from "lucide-react";
import { TimeFilterSelect, type TimeFilter } from "./time-filter-select";
import { formatCurrency } from "@/lib/economy/wage-calculator";

const isFutureDate = (date: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(date) > today;
};

interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  payment_source?: string;
  is_recurring: boolean;
  recurring_interval?: string;
}

interface ExpensesSectionProps {
  expenses: Expense[];
  timeFilter: TimeFilter;
  onTimeFilterChange: (filter: TimeFilter) => void;
  onAdd: () => void;
  onEdit: (item: Expense) => void;
  onDelete: (id: string) => void;
  canAdd?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

const formatDate = (date: string) => new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function ExpensesSection({ expenses, timeFilter, onTimeFilterChange, onAdd, onEdit, onDelete, canAdd = true, canEdit = true, canDelete = true }: ExpensesSectionProps) {
  const [search, setSearch] = useState("");

  const currentExpenses = expenses.filter(e => !isFutureDate(e.date));
  const futureExpenses = expenses.filter(e => isFutureDate(e.date));
  const totalExpenses = currentExpenses.reduce((sum, item) => sum + Number(item.amount), 0);
  const recurringExpenses = currentExpenses.filter(e => e.is_recurring).reduce((sum, item) => sum + Number(item.amount), 0);
  const payoutExpenses = currentExpenses.filter(e => e.payment_source === "Payout System").reduce((sum, item) => sum + Number(item.amount), 0);
  const scheduledTotal = futureExpenses.reduce((sum, item) => sum + Number(item.amount), 0);

  const filteredExpenses = useMemo(() => {
    if (!search.trim()) return expenses;
    const q = search.toLowerCase();
    return expenses.filter(
      (e) => e.name.toLowerCase().includes(q) || formatDate(e.date).toLowerCase().includes(q)
    );
  }, [expenses, search]);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Expenses</h1>
        <div className="flex items-center gap-2">
          <TimeFilterSelect value={timeFilter} onChange={onTimeFilterChange} />
          {canAdd && (
            <Button onClick={onAdd} size="sm" className="h-9">
              <Plus className="h-4 w-4 mr-1.5" />
              Add
            </Button>
          )}
        </div>
      </div>

      <StatGrid columns={4}>
        <StatCard label="Total expenses" value={formatCurrency(totalExpenses)} />
        <StatCard label="Payouts" value={formatCurrency(payoutExpenses)} />
        <StatCard label="Recurring" value={formatCurrency(recurringExpenses)} />
        {scheduledTotal > 0 ? (
          <StatCard label="Scheduled" value={formatCurrency(scheduledTotal)} />
        ) : (
          <StatCard label="Manual" value={formatCurrency(totalExpenses - payoutExpenses)} />
        )}
      </StatGrid>

      { }
      {expenses.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-xl">
          <p className="text-gray-500 mb-4">No expenses yet</p>
          {canAdd && (
            <Button onClick={onAdd} size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Add Expense
            </Button>
          )}
        </div>
      ) : (
        <div className="bg-gray-50 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search expenses..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E4E7EB] bg-white text-sm shadow-sm placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
          </div>
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
                <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                <th className="w-20"></th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-sm text-gray-500">
                    No expenses matching &ldquo;{search}&rdquo;
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((item) => {
                  const isFuture = isFutureDate(item.date);
                  return (
                  <tr key={item.id} className={`group hover:bg-gray-50 transition-colors ${isFuture ? "opacity-60" : ""}`}>
                    <td className="py-3.5 px-4 text-sm text-gray-500">
                      <div className="flex items-center gap-1.5">
                        {formatDate(item.date)}
                        {isFuture && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            <Clock className="h-2.5 w-2.5 mr-0.5" />
                            Future
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-sm text-gray-900">
                      <div className="flex items-center gap-2">
                        {item.name}
                        {item.is_recurring && (
                          <Badge variant="secondary" className="text-xs">
                            <RefreshCcw className="h-3 w-3 mr-1" />
                            {item.recurring_interval}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-sm text-right font-medium text-red-600">
                      -{formatCurrency(item.amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {(canEdit || canDelete) && (
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {canEdit && (
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => onEdit(item)}>
                              <Edit2 className="h-4 w-4" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-gray-400 hover:text-red-500" onClick={() => onDelete(item.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
