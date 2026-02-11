"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { Plus, Edit2, Trash2, RefreshCcw } from "lucide-react";
import { TimeFilterSelect, type TimeFilter } from "./time-filter-select";
import { formatCurrency } from "@/lib/economy/wage-calculator";

interface Income {
  id: string;
  name: string;
  amount: number;
  date: string;
  is_recurring: boolean;
  recurring_interval?: string;
}

interface IncomeSectionProps {
  income: Income[];
  timeFilter: TimeFilter;
  onTimeFilterChange: (filter: TimeFilter) => void;
  onAdd: () => void;
  onEdit: (item: Income) => void;
  onDelete: (id: string) => void;
  canAdd?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

const formatDate = (date: string) => new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function IncomeSection({ income, timeFilter, onTimeFilterChange, onAdd, onEdit, onDelete, canAdd = true, canEdit = true, canDelete = true }: IncomeSectionProps) {
  const totalIncome = income.reduce((sum, item) => sum + Number(item.amount), 0);
  const recurringIncome = income.filter(i => i.is_recurring).reduce((sum, item) => sum + Number(item.amount), 0);
  const oneTimeIncome = totalIncome - recurringIncome;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Income</h1>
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

      <StatGrid columns={3}>
        <StatCard label="Total income" value={formatCurrency(totalIncome)} />
        <StatCard label="Recurring" value={formatCurrency(recurringIncome)} />
        <StatCard label="One-time" value={formatCurrency(oneTimeIncome)} />
      </StatGrid>

      { }
      {income.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-xl">
          <p className="text-gray-500 mb-4">No income entries yet</p>
          {canAdd && (
            <Button onClick={onAdd} size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Add Income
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
              {income.map((item) => (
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
                  <td className="py-3.5 px-4 text-sm text-right font-medium text-green-600">
                    +{formatCurrency(item.amount)}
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
