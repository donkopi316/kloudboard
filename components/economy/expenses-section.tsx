"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { Plus, Edit2, Trash2, RefreshCcw } from "lucide-react";
import { TimeFilterSelect, type TimeFilter } from "./time-filter-select";
import { formatCurrency } from "@/lib/economy/wage-calculator";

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
  const totalExpenses = expenses.reduce((sum, item) => sum + Number(item.amount), 0);
  const recurringExpenses = expenses.filter(e => e.is_recurring).reduce((sum, item) => sum + Number(item.amount), 0);
  const payoutExpenses = expenses.filter(e => e.payment_source === "Payout System").reduce((sum, item) => sum + Number(item.amount), 0);
  const manualExpenses = totalExpenses - payoutExpenses;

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
        <StatCard label="Manual" value={formatCurrency(manualExpenses)} />
        <StatCard label="Recurring" value={formatCurrency(recurringExpenses)} />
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
              {expenses.map((item) => (
                <tr key={item.id} className="group hover:bg-gray-50 transition-colors">
                  <td className="py-3.5 px-4 text-sm text-gray-500">
                    {formatDate(item.date)}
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
