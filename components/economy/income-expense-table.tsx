"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Edit2, Trash2, Users } from "lucide-react";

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

interface IncomeTableProps {
  items: Income[];
  onAdd: () => void;
  onEdit: (item: Income) => void;
  onDelete: (id: string) => void;
  formatCurrency: (amount: number) => string;
  formatDate: (date: string) => string;
}

interface ExpenseTableProps {
  items: Expense[];
  onAdd: () => void;
  onEdit: (item: Expense) => void;
  onDelete: (id: string) => void;
  formatCurrency: (amount: number) => string;
  formatDate: (date: string) => string;
}

export function IncomeTable({ items, onAdd, onEdit, onDelete, formatCurrency, formatDate }: IncomeTableProps) {
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Income Entries</h3>
        <Button onClick={onAdd}>
          <Plus className="h-4 w-4 mr-2" />
          Add Income
        </Button>
      </div>
      <Card>
        <CardContent className="pt-6">
          {items.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">No income entries for this period</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-2 text-sm font-medium">Date</th>
                    <th className="text-left py-3 px-2 text-sm font-medium">Name</th>
                    <th className="text-left py-3 px-2 text-sm font-medium">Source</th>
                    <th className="text-right py-3 px-2 text-sm font-medium">Amount</th>
                    <th className="text-right py-3 px-2 text-sm font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map(item => (
                    <tr key={item.id} className="border-b hover:bg-muted/50">
                      <td className="py-3 px-2 text-sm text-muted-foreground">{formatDate(item.date)}</td>
                      <td className="py-3 px-2 text-sm">
                        {item.name}
                        {item.is_recurring && (
                          <Badge variant="secondary" className="ml-2 text-xs">Recurring</Badge>
                        )}
                      </td>
                      <td className="py-3 px-2 text-sm text-muted-foreground">{item.payment_source || "-"}</td>
                      <td className="py-3 px-2 text-sm text-right font-medium text-green-600">
                        +{formatCurrency(item.amount)}
                      </td>
                      <td className="py-3 px-2 text-right">
                        <button onClick={() => onEdit(item)} className="p-1.5 hover:bg-muted rounded-md">
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => onDelete(item.id)} className="p-1.5 hover:bg-muted rounded-md text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function ExpenseTable({ items, onAdd, onEdit, onDelete, formatCurrency, formatDate }: ExpenseTableProps) {
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Expense Entries</h3>
        <Button onClick={onAdd}>
          <Plus className="h-4 w-4 mr-2" />
          Add Expense
        </Button>
      </div>
      <Card>
        <CardContent className="pt-6">
          {items.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">No expenses for this period</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-2 text-sm font-medium">Date</th>
                    <th className="text-left py-3 px-2 text-sm font-medium">Name</th>
                    <th className="text-left py-3 px-2 text-sm font-medium">Type</th>
                    <th className="text-right py-3 px-2 text-sm font-medium">Amount</th>
                    <th className="text-right py-3 px-2 text-sm font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map(item => (
                    <tr key={item.id} className="border-b hover:bg-muted/50">
                      <td className="py-3 px-2 text-sm text-muted-foreground">{formatDate(item.date)}</td>
                      <td className="py-3 px-2 text-sm">
                        {item.name}
                        {item.is_recurring && (
                          <Badge variant="secondary" className="ml-2 text-xs">Recurring</Badge>
                        )}
                      </td>
                      <td className="py-3 px-2 text-sm">
                        {item.is_payout_expense ? (
                          <Badge variant="outline" className="text-orange-600 border-orange-200">
                            <Users className="h-3 w-3 mr-1" />
                            Payout
                          </Badge>
                        ) : (
                          <Badge variant="outline">Manual</Badge>
                        )}
                      </td>
                      <td className="py-3 px-2 text-sm text-right font-medium text-red-600">
                        -{formatCurrency(item.amount)}
                      </td>
                      <td className="py-3 px-2 text-right">
                        <button onClick={() => onEdit(item)} className="p-1.5 hover:bg-muted rounded-md">
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => onDelete(item.id)} className="p-1.5 hover:bg-muted rounded-md text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
