"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ExportDataButtonProps {
  income: Array<{
    id: string;
    name: string;
    amount: number;
    date: string;
    payment_source?: string;
    is_recurring: boolean;
    category?: { name: string };
  }>;
  expenses: Array<{
    id: string;
    name: string;
    amount: number;
    date: string;
    payment_source?: string;
    is_recurring: boolean;
    category?: { name: string };
  }>;
  timeFilter: string;
}

export function ExportDataButton({ income, expenses, timeFilter }: ExportDataButtonProps) {
  const [exporting, setExporting] = useState(false);
  const { toast } = useToast();

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  const exportToCSV = (type: "income" | "expenses" | "all") => {
    setExporting(true);

    try {
      let csvContent = "";
      const timestamp = new Date().toISOString().split('T')[0];
      let filename = "";

      if (type === "income" || type === "all") {
        csvContent += "INCOME\n";
        csvContent += "Date,Name,Amount,Category,Source,Recurring\n";
        income.forEach(item => {
          csvContent += `${formatDate(item.date)},"${item.name}",${item.amount},"${item.category?.name || ''}","${item.payment_source || ''}",${item.is_recurring ? 'Yes' : 'No'}\n`;
        });
        csvContent += `\nTotal Income,,$${income.reduce((sum, i) => sum + Number(i.amount), 0).toFixed(2)}\n`;
      }

      if (type === "all") {
        csvContent += "\n\n";
      }

      if (type === "expenses" || type === "all") {
        csvContent += "EXPENSES\n";
        csvContent += "Date,Name,Amount,Category,Source,Recurring\n";
        expenses.forEach(item => {
          csvContent += `${formatDate(item.date)},"${item.name}",${item.amount},"${item.category?.name || ''}","${item.payment_source || ''}",${item.is_recurring ? 'Yes' : 'No'}\n`;
        });
        csvContent += `\nTotal Expenses,,$${expenses.reduce((sum, e) => sum + Number(e.amount), 0).toFixed(2)}\n`;
      }

      if (type === "all") {
        const totalIncome = income.reduce((sum, i) => sum + Number(i.amount), 0);
        const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
        csvContent += `\n\nSUMMARY\n`;
        csvContent += `Total Income,,$${totalIncome.toFixed(2)}\n`;
        csvContent += `Total Expenses,,$${totalExpenses.toFixed(2)}\n`;
        csvContent += `Net Profit,,$${(totalIncome - totalExpenses).toFixed(2)}\n`;
        filename = `financial-report-${timestamp}.csv`;
      } else {
        filename = `${type}-${timestamp}.csv`;
      }

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();
      URL.revokeObjectURL(link.href);

      toast({
        title: "Export successful",
        description: `${filename} has been downloaded`,
      });
    } catch (error) {
      toast({
        title: "Export failed",
        description: "An error occurred while exporting data",
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={exporting} className="h-[29px] !rounded-[5px]">
          {exporting ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Download className="h-4 w-4 mr-2" />
          )}
          Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => exportToCSV("all")}>
          <FileSpreadsheet className="h-4 w-4 mr-2" />
          Full Report (CSV)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => exportToCSV("income")}>
          <FileSpreadsheet className="h-4 w-4 mr-2" />
          Income Only (CSV)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => exportToCSV("expenses")}>
          <FileSpreadsheet className="h-4 w-4 mr-2" />
          Expenses Only (CSV)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
