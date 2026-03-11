"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useCallback } from "react";
import NextDynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  CreditCard,
  Plus,
  Trash2,
  Pencil,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ChevronRight,
  Search,
  MoreHorizontal,
  Ban,
} from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ExpenseModal } from "@/components/expense-modal";
import { CancelRecurringModal } from "@/components/economy/cancel-recurring-modal";
import { expandRecurring, type WithVirtualMeta } from "@/lib/economy/recurring";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { useAuth } from "@/contexts/auth-context";
import { useMultiSelect } from "@/hooks/use-multi-select";
import { SelectionToolbar } from "@/components/economy/selection-toolbar";
import { exportItemsToCSV } from "@/lib/economy/export-csv";
import { generateReceiptPDF } from "@/lib/economy/generate-receipt-pdf";
import { generateIndividualReceipts } from "@/lib/economy/generate-receipts-zip";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
const ExpensesChart = NextDynamic(
  () =>
    import("@/components/economy/expenses-chart").then(
      (m) => m.ExpensesChart,
    ),
  { ssr: false },
);

interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  recurring_interval?: string;
  recurring_start_date?: string;
  recurring_cancelled_at?: string;
  payment_source?: string;
  notes?: string;
  reference_link?: string;
  assigned_to?: string;
  project_id: string;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
}


function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function getMonthKey(dateString: string) {
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(key: string) {
  const [year, month] = key.split("-");
  const d = new Date(parseInt(year), parseInt(month) - 1, 1);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function formatShortMonth(key: string) {
  const [year, month] = key.split("-");
  const d = new Date(parseInt(year), parseInt(month) - 1, 1);
  return d.toLocaleDateString("en-US", { month: "short" });
}

function formatIntervalLabel(interval: string): string {
  if (interval === "weekly") return "Weekly";
  if (interval === "monthly") return "Monthly";
  if (interval === "yearly") return "Yearly";
  if (interval.startsWith("custom_")) {
    const days = interval.replace("custom_", "");
    return `Every ${days}d`;
  }
  return interval;
}

export default function ExpensesPage() {
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [filterRecurring, setFilterRecurring] = useState<"all" | "recurring" | "one_time">("all");
  const [filterYear, setFilterYear] = useState<string | null>(null);
  const [filterMonth, setFilterMonth] = useState<string | null>(null);
  const [filterSearch, setFilterSearch] = useState("");
  const [cancelTarget, setCancelTarget] = useState<Expense | null>(null);
  const [expandedRecurringIds, setExpandedRecurringIds] = useState<Set<string>>(new Set());
  const toggleRecurringExpand = useCallback((parentId: string) => {
    setExpandedRecurringIds(prev => {
      const next = new Set(prev);
      if (next.has(parentId)) next.delete(parentId);
      else next.add(parentId);
      return next;
    });
  }, []);
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { permissions, loading: permissionsLoading } = useProjectPermissions(currentProjectId);
  const { user: authUser } = useAuth();

  useEffect(() => {
    if (!permissionsLoading && currentProjectId && permissions) {
      if (permissions.is_owner) return;
      if (!permissions.can_view_expenses) {
        toast({ title: "Access Denied", description: "You don't have permission to view expenses", variant: "destructive" });
        router.push("/dashboard");
      }
    }
  }, [permissions, permissionsLoading, currentProjectId, router, toast]);

  const loadExpenses = useCallback(async (projectId: string) => {
    const [expenseRes, catRes] = await Promise.all([
      supabase.from("expenses").select("*").eq("project_id", projectId).order("date", { ascending: false }),
      supabase.from("categories").select("*").eq("type", "expense"),
    ]);

    if (expenseRes.error) {
      toast({ title: "Error", description: "Failed to load expenses.", variant: "destructive" });
      return;
    }

    setExpenses(expenseRes.data || []);
    setCategories(catRes.data || []);
  }, [supabase, toast]);

  useEffect(() => {
    async function init() {
      if (!authUser) { router.push("/login"); return; }

      const savedProjectId = localStorage.getItem("selectedProjectId");
      if (savedProjectId) {
        setCurrentProjectId(savedProjectId);
        await loadExpenses(savedProjectId);
      }
      setLoading(false);
    }
    init();
  }, [authUser, router, loadExpenses]);

  useEffect(() => {
    const handleProjectChange = async (event: Event) => {
      const newProjectId = (event as CustomEvent<string>).detail;
      setCurrentProjectId(newProjectId);
      await loadExpenses(newProjectId);
    };
    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, [loadExpenses]);

  useEffect(() => {
    const handleEconomyDataChanged = () => {
      if (currentProjectId) loadExpenses(currentProjectId);
    };
    window.addEventListener("economyDataChanged", handleEconomyDataChanged);
    return () => window.removeEventListener("economyDataChanged", handleEconomyDataChanged);
  }, [currentProjectId, loadExpenses]);

  // Expand recurring items into virtual occurrences
  const expandedExpenses = useMemo(() => expandRecurring(expenses), [expenses]);

  // Available years from expanded data
  const availableYears = useMemo(() => {
    const years = new Set(expandedExpenses.map(e => new Date(e.date).getFullYear().toString()));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [expandedExpenses]);

  const hasActiveFilters = filterCategory !== null || filterRecurring !== "all" || filterYear !== null || filterMonth !== null || filterSearch !== "";

  // Apply filters to expanded data
  const filteredExpenses = useMemo(() => {
    let result = expandedExpenses;
    if (filterCategory) result = result.filter(e => e.category_id === filterCategory);
    if (filterRecurring === "recurring") result = result.filter(e => e.is_recurring);
    if (filterRecurring === "one_time") result = result.filter(e => !e.is_recurring);
    if (filterYear) result = result.filter(e => new Date(e.date).getFullYear().toString() === filterYear);
    if (filterMonth) result = result.filter(e => String(new Date(e.date).getMonth() + 1).padStart(2, "0") === filterMonth);
    if (filterSearch) {
      const q = filterSearch.toLowerCase();
      result = result.filter(e => e.name.toLowerCase().includes(q));
    }
    return result;
  }, [expandedExpenses, filterCategory, filterRecurring, filterYear, filterMonth, filterSearch]);

  const totalExpenses = useMemo(() => filteredExpenses.reduce((sum, e) => sum + e.amount, 0), [filteredExpenses]);

  // Monthly chart data — last 12 months
  const monthlyData = useMemo(() => {
    const now = new Date();
    const months: { key: string; label: string; amount: number }[] = [];

    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      months.push({ key, label: formatShortMonth(key), amount: 0 });
    }

    filteredExpenses.forEach((item) => {
      const key = getMonthKey(item.date);
      const bucket = months.find((m) => m.key === key);
      if (bucket) bucket.amount += item.amount;
    });

    return months;
  }, [filteredExpenses]);

  // This month vs last month
  const thisMonthTotal = useMemo(() => {
    const now = new Date();
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    return filteredExpenses.filter((e) => getMonthKey(e.date) === key).reduce((s, e) => s + e.amount, 0);
  }, [filteredExpenses]);

  const lastMonthTotal = useMemo(() => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return filteredExpenses.filter((e) => getMonthKey(e.date) === key).reduce((s, e) => s + e.amount, 0);
  }, [filteredExpenses]);

  const monthChange = lastMonthTotal > 0
    ? ((thisMonthTotal - lastMonthTotal) / lastMonthTotal) * 100
    : thisMonthTotal > 0 ? 100 : 0;

  // Split into recurring groups and one-time items for table display
  type ExpandedExpense = WithVirtualMeta<Expense>;
  const today = new Date().toISOString().split("T")[0];

  const { recurringGroups, oneTimeItems } = useMemo(() => {
    const recurringMap = new Map<string, { parent: Expense; occurrences: ExpandedExpense[] }>();
    const oneTime: ExpandedExpense[] = [];

    for (const item of filteredExpenses) {
      if (!item.is_recurring) {
        oneTime.push(item);
        continue;
      }
      const parentId = item._parentId || item.id;
      if (!recurringMap.has(parentId)) {
        const parent = expenses.find(e => e.id === parentId) || item;
        recurringMap.set(parentId, { parent, occurrences: [] });
      }
      recurringMap.get(parentId)!.occurrences.push(item);
    }

    const groups = Array.from(recurringMap.values());
    groups.forEach(g => g.occurrences.sort((a, b) => a.date.localeCompare(b.date)));
    groups.sort((a, b) => a.parent.name.localeCompare(b.parent.name));

    return { recurringGroups: groups, oneTimeItems: oneTime };
  }, [filteredExpenses, expenses]);

  // One-time items grouped by month
  const oneTimeByMonth = useMemo(() => {
    const groups: { key: string; label: string; total: number; items: ExpandedExpense[] }[] = [];
    const map = new Map<string, ExpandedExpense[]>();

    oneTimeItems.forEach(item => {
      const key = getMonthKey(item.date);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    });

    Array.from(map.keys()).sort((a, b) => b.localeCompare(a)).forEach(key => {
      const items = map.get(key)!;
      groups.push({ key, label: formatMonthLabel(key), total: items.reduce((s, e) => s + e.amount, 0), items });
    });

    return groups;
  }, [oneTimeItems]);

  // Multi-select — use parent IDs for recurring, individual IDs for one-time
  const flatItemIds = useMemo(() => [
    ...recurringGroups.map(g => g.parent.id),
    ...oneTimeItems.map(i => i.id),
  ], [recurringGroups, oneTimeItems]);
  const {
    selectedIds,
    selectedCount,
    toggleItem,
    toggleAll,
    toggleGroup,
    clearSelection,
    isSelected,
    getCheckState,
  } = useMultiSelect({ flatItemIds });

  const selectedTotal = useMemo(() => {
    let total = 0;
    for (const id of selectedIds) {
      const recurring = recurringGroups.find(g => g.parent.id === id);
      if (recurring) {
        total += recurring.occurrences.reduce((s, o) => s + o.amount, 0);
      } else {
        const item = oneTimeItems.find(i => i.id === id);
        if (item) total += item.amount;
      }
    }
    return total;
  }, [selectedIds, recurringGroups, oneTimeItems]);

  // Clear selection when filters change
  useEffect(() => {
    clearSelection();
  }, [filterCategory, filterRecurring, filterYear, filterMonth, filterSearch, clearSelection]);

  const getSelectedReceiptItems = useCallback(() => {
    const items: Array<{ date: string; name: string; category_name?: string; amount: number }> = [];
    for (const id of selectedIds) {
      const recurring = recurringGroups.find(g => g.parent.id === id);
      if (recurring) {
        recurring.occurrences.forEach(o => {
          items.push({ date: o.date, name: o.name, category_name: categories.find(c => c.id === o.category_id)?.name, amount: o.amount });
        });
      } else {
        const item = oneTimeItems.find(i => i.id === id);
        if (item) items.push({ date: item.date, name: item.name, category_name: categories.find(c => c.id === item.category_id)?.name, amount: item.amount });
      }
    }
    return items;
  }, [selectedIds, recurringGroups, oneTimeItems, categories]);

  const handleExportCSV = useCallback(() => {
    const items: Array<{ id: string; name: string; amount: number; date: string; category_name?: string }> = [];
    for (const id of selectedIds) {
      const recurring = recurringGroups.find(g => g.parent.id === id);
      if (recurring) {
        recurring.occurrences.forEach(o => {
          items.push({ id: o.id, name: o.name, amount: o.amount, date: o.date, category_name: categories.find(c => c.id === o.category_id)?.name });
        });
      } else {
        const item = oneTimeItems.find(i => i.id === id);
        if (item) items.push({ id: item.id, name: item.name, amount: item.amount, date: item.date, category_name: categories.find(c => c.id === item.category_id)?.name });
      }
    }
    exportItemsToCSV(items, "expense");
  }, [selectedIds, recurringGroups, oneTimeItems, categories]);

  const handleGenerateReceipt = useCallback(() => {
    generateReceiptPDF({ title: "Expense Report", items: getSelectedReceiptItems() });
  }, [getSelectedReceiptItems]);

  const handleGenerateIndividualReceipts = useCallback(() => {
    generateIndividualReceipts({ title: "Expense Receipt", items: getSelectedReceiptItems() });
  }, [getSelectedReceiptItems]);

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (!error) {
      setExpenses(expenses.filter(e => e.id !== id));
      toast({ title: "Expense deleted" });
    } else {
      toast({ title: "Error", description: "Failed to delete expense.", variant: "destructive" });
    }
    setDeleteConfirmId(null);
  };

  const handleCancelRecurring = async (effectiveDate: string) => {
    if (!cancelTarget) return;
    const { error } = await supabase
      .from("expenses")
      .update({ recurring_cancelled_at: effectiveDate })
      .eq("id", cancelTarget.id);
    if (error) {
      toast({ title: "Error", description: "Failed to cancel recurring expense", variant: "destructive" });
      throw error;
    }
    setExpenses((prev) =>
      prev.map((e) => (e.id === cancelTarget.id ? { ...e, recurring_cancelled_at: effectiveDate } : e))
    );
    toast({ title: "Recurring cancelled", description: `Effective ${new Date(effectiveDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` });
  };

  const handleUndoCancel = async (id: string) => {
    const { error } = await supabase
      .from("expenses")
      .update({ recurring_cancelled_at: null })
      .eq("id", id);
    if (error) {
      toast({ title: "Error", description: "Failed to reactivate", variant: "destructive" });
      return;
    }
    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, recurring_cancelled_at: undefined } : e)));
    toast({ title: "Recurring reactivated" });
  };

  if (!currentProjectId && !loading) {
    return (
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              <Link href="/economy" className="text-gray-400 hover:text-gray-600 transition-colors">
                Economy
              </Link>
              <span className="text-gray-300 mx-0.5">/</span>
              <span>Expenses</span>
            </div>
          }
        />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">No Project Selected</h2>
            <p className="text-muted-foreground">Select a project to view expenses.</p>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar
        title={
          <div className="flex items-center gap-1">
            <Link href="/economy" className="text-gray-400 hover:text-gray-600 transition-colors">
              Economy
            </Link>
            <span className="text-gray-300 mx-0.5">/</span>
            <span>Expenses</span>
          </div>
        }
        actions={
          <Button
            size="sm"
            className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
            onClick={() => { setSelectedExpense(null); setIsModalOpen(true); }}
          >
            <Plus className="h-3 w-3" />
            Add Expense
          </Button>
        }
      />
      <PageContent scrollable={false}>
        <div className="flex flex-col h-full gap-4">

          {/* Content */}
          {(() => {
            if (loading) {
              return (
                <div className="space-y-4">
                  <div className="bg-white rounded-xl border border-gray-200 p-6 animate-pulse">
                    <div className="h-[180px] bg-gray-50 rounded-lg" />
                  </div>
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="bg-white rounded-xl border border-gray-200 px-5 py-3.5 animate-pulse"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex-1 space-y-1.5">
                          <div className="h-3.5 w-28 bg-gray-100 rounded" />
                          <div className="h-3 w-16 bg-gray-50 rounded" />
                        </div>
                        <div className="h-4 w-14 bg-gray-100 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              );
            }

            if (expenses.length === 0 && !hasActiveFilters) {
              return (
                <div className="py-20 text-center">
                  <div className="h-10 w-10 rounded-full bg-gray-50 border border-gray-100 flex items-center justify-center mx-auto mb-3">
                    <CreditCard className="h-4 w-4 text-gray-300" />
                  </div>
                  <p className="text-sm font-medium text-gray-900">No expenses yet</p>
                  <p className="text-xs text-gray-400 mt-1">
                    Click the button above to add your first entry
                  </p>
                </div>
              );
            }

            return (
              <>
                {/* Filters */}
                <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
                  {/* Year filter */}
                  <div className="relative">
                    <select
                      value={filterYear ?? ""}
                      onChange={(e) => setFilterYear(e.target.value || null)}
                      className="appearance-none h-8 pl-3 pr-8 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 border-0 cursor-pointer hover:bg-gray-200 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                    >
                      <option value="">All years</option>
                      {availableYears.map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                  </div>

                  {/* Month filter */}
                  <div className="relative">
                    <select
                      value={filterMonth ?? ""}
                      onChange={(e) => setFilterMonth(e.target.value || null)}
                      className="appearance-none h-8 pl-3 pr-8 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 border-0 cursor-pointer hover:bg-gray-200 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                    >
                      <option value="">All months</option>
                      {Array.from({ length: 12 }, (_, i) => {
                        const val = String(i + 1).padStart(2, "0");
                        const label = new Date(2000, i, 1).toLocaleDateString("en-US", { month: "long" });
                        return <option key={val} value={val}>{label}</option>;
                      })}
                    </select>
                    <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                  </div>

                  {/* Category filter */}
                  <div className="relative">
                    <select
                      value={filterCategory ?? ""}
                      onChange={(e) => setFilterCategory(e.target.value || null)}
                      className="appearance-none h-8 pl-3 pr-8 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 border-0 cursor-pointer hover:bg-gray-200 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                    >
                      <option value="">All categories</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                  </div>

                  {/* Recurring toggle */}
                  <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
                    {([
                      { key: "all" as const, label: "All" },
                      { key: "recurring" as const, label: "Recurring" },
                      { key: "one_time" as const, label: "One-time" },
                    ]).map((opt) => (
                      <button
                        key={opt.key}
                        onClick={() => setFilterRecurring(opt.key)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${filterRecurring === opt.key
                          ? "bg-white text-gray-900 shadow-sm"
                          : "text-gray-400 hover:text-gray-600"
                          }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Clear all */}
                  {hasActiveFilters && (
                    <button
                      onClick={() => {
                        setFilterCategory(null);
                        setFilterRecurring("all");
                        setFilterYear(null);
                        setFilterMonth(null);
                        setFilterSearch("");
                      }}
                      className="h-8 px-3 rounded-lg text-xs font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                    >
                      Clear filters
                    </button>
                  )}
                </div>

                {/* Analytics Card */}
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden flex-shrink-0">
                  {/* Stats row */}
                  <div className="px-6 py-5 flex items-end gap-8 border-b border-gray-100">
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Total Expenses</p>
                      <p className="text-2xl font-bold text-gray-900 tabular-nums">
                        {formatCurrency(totalExpenses)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-1">This Month</p>
                      <div className="flex items-center gap-2">
                        <p className="text-lg font-semibold text-gray-900 tabular-nums">
                          {formatCurrency(thisMonthTotal)}
                        </p>
                        {monthChange !== 0 && (
                          <span
                            className={`text-[11px] font-medium flex items-center gap-0.5 ${monthChange > 0 ? "text-red-500" : "text-emerald-600"
                              }`}
                          >
                            {monthChange > 0 ? (
                              <TrendingUp className="h-3 w-3" />
                            ) : (
                              <TrendingDown className="h-3 w-3" />
                            )}
                            {Math.abs(monthChange).toFixed(0)}%
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Entries</p>
                      <p className="text-lg font-semibold text-gray-900 tabular-nums">
                        {filteredExpenses.length}
                      </p>
                    </div>
                  </div>

                  {/* Chart */}
                  <div className="px-6 py-5">
                    <ExpensesChart data={monthlyData} />
                  </div>
                </div>

                {/* Table */}
                <div className="bg-white rounded-xl border border-[#E4E7EB] overflow-hidden flex flex-col flex-1 min-h-0">
                  {/* Search bar */}
                  <div className="px-5 py-2.5 border-b border-[#E4E7EB] flex-shrink-0">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                      <input
                        type="text"
                        value={filterSearch}
                        onChange={(e) => setFilterSearch(e.target.value)}
                        placeholder="Search expenses..."
                        className="h-8 w-full max-w-[240px] pl-8 pr-3 rounded-lg text-xs bg-gray-50 text-gray-600 border border-[#E4E7EB] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:bg-white"
                      />
                    </div>
                  </div>

                  {filteredExpenses.length === 0 ? (
                    <div className="py-12 text-center">
                      <p className="text-sm text-gray-400">No entries match the current filters</p>
                    </div>
                  ) : (
                    <>
                      {/* Column headers */}
                      <div className="grid grid-cols-[auto_1fr_auto_auto_auto_auto] items-center gap-4 px-5 py-2 border-b border-[#E4E7EB] bg-gray-50/50 flex-shrink-0">
                        <div className="w-5">
                          <Checkbox
                            checked={getCheckState(flatItemIds)}
                            onCheckedChange={toggleAll}
                          />
                        </div>
                        <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">
                          Description
                        </p>
                        <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider w-24">
                          Category
                        </p>
                        <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider w-16 text-right">
                          Amount
                        </p>
                        <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider w-16 text-right">
                          Date
                        </p>
                        <div className="w-8" />
                      </div>

                      {/* Rows */}
                      <div className="flex-1 min-h-0 overflow-y-auto">
                        {/* Recurring Subscriptions */}
                        {recurringGroups.length > 0 && (
                          <div>
                            <div className="px-5 pt-2 pb-1">
                              <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
                                Subscriptions ({recurringGroups.length})
                              </span>
                            </div>
                            {recurringGroups.map(({ parent, occurrences }) => {
                              const isExpanded = expandedRecurringIds.has(parent.id);
                              const category = categories.find((c) => c.id === parent.category_id);
                              const isCancelled = !!parent.recurring_cancelled_at;
                              const selected = isSelected(parent.id);
                              const totalAmount = occurrences.reduce((s, o) => s + o.amount, 0);
                              const latestDate = occurrences[occurrences.length - 1]?.date || parent.date;

                              return (
                                <div key={parent.id}>
                                  {/* Parent row */}
                                  <div
                                    className={`grid grid-cols-[auto_1fr_auto_auto_auto_auto] items-center gap-4 px-5 py-3 hover:bg-gray-50/50 transition-colors border-b border-gray-50 cursor-pointer ${selected ? "bg-gray-50/50" : ""
                                      }`}
                                    onClick={(e) => {
                                      if (selectedCount > 0) {
                                        toggleItem(parent.id, e);
                                      } else {
                                        toggleRecurringExpand(parent.id);
                                      }
                                    }}
                                  >
                                    <div className="w-5" onClick={(e) => e.stopPropagation()}>
                                      <Checkbox
                                        checked={selected}
                                        onCheckedChange={() => toggleItem(parent.id)}
                                      />
                                    </div>

                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <ChevronRight
                                          className={`h-3 w-3 text-gray-400 transition-transform shrink-0 ${isExpanded ? "rotate-90" : ""
                                            }`}
                                        />
                                        <p className="text-[13px] font-medium text-gray-900 truncate">
                                          {parent.name}
                                        </p>
                                        {isCancelled ? (
                                          <span className="text-[10px] font-medium text-red-500 bg-red-50 px-1.5 py-0.5 rounded-full flex-shrink-0 flex items-center gap-0.5">
                                            <Ban className="h-2.5 w-2.5" />
                                            Cancelled
                                          </span>
                                        ) : (
                                          <span className="text-[10px] font-medium text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-full flex-shrink-0">
                                            {formatIntervalLabel(parent.recurring_interval || "monthly")} &middot;{" "}
                                            {occurrences.length} payments
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="w-24">
                                      {category ? (
                                        <span
                                          className="text-[10px] font-medium px-1.5 py-0.5 rounded-full inline-block"
                                          style={{ backgroundColor: `${category.color}15`, color: category.color }}
                                        >
                                          {category.name}
                                        </span>
                                      ) : (
                                        <span className="text-[11px] text-gray-300">-</span>
                                      )}
                                    </div>

                                    <p className="text-[13px] font-semibold text-gray-900 tabular-nums w-16 text-right">
                                      {formatCurrency(parent.amount)}
                                    </p>

                                    <p className="text-[12px] text-gray-400 w-16 text-right tabular-nums">
                                      {formatDate(latestDate)}
                                    </p>

                                    <div className="w-8" onClick={(e) => e.stopPropagation()}>
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-gray-400 hover:text-gray-700"
                                          >
                                            <MoreHorizontal className="h-4 w-4" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="min-w-[140px]">
                                          <DropdownMenuItem
                                            onClick={() => {
                                              setSelectedExpense(parent);
                                              setIsModalOpen(true);
                                            }}
                                          >
                                            <Pencil className="h-4 w-4 mr-2" />
                                            Edit
                                          </DropdownMenuItem>
                                          {!isCancelled && (
                                            <DropdownMenuItem
                                              className="text-red-600 focus:text-red-600"
                                              onClick={() => setCancelTarget(parent)}
                                            >
                                              <Ban className="h-4 w-4 mr-2" />
                                              Cancel Recurring
                                            </DropdownMenuItem>
                                          )}
                                          {isCancelled && (
                                            <DropdownMenuItem onClick={() => handleUndoCancel(parent.id)}>
                                              <RefreshCw className="h-4 w-4 mr-2" />
                                              Reactivate
                                            </DropdownMenuItem>
                                          )}
                                          <DropdownMenuItem
                                            className="text-red-600 focus:text-red-600"
                                            onClick={() => setDeleteConfirmId(parent.id)}
                                          >
                                            <Trash2 className="h-4 w-4 mr-2" />
                                            Delete
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                    </div>
                                  </div>

                                  {/* Expanded occurrences */}
                                  {isExpanded && (
                                    <div className="bg-gray-50/50 border-b border-gray-100">
                                      {occurrences.map((occ) => {
                                        const isPaid = occ.date <= today;
                                        return (
                                          <div
                                            key={occ.id}
                                            className="flex items-center gap-4 pl-14 pr-5 py-2 text-xs"
                                          >
                                            <span className="text-gray-400 w-6 text-right tabular-nums">
                                              #{occ._occurrenceNumber}
                                            </span>
                                            <span className="text-gray-600 w-24">{formatDate(occ.date)}</span>
                                            <span className="text-gray-900 font-medium tabular-nums">
                                              {formatCurrency(occ.amount)}
                                            </span>
                                            <span
                                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${isPaid
                                                  ? "bg-emerald-50 text-emerald-600"
                                                  : "bg-gray-100 text-gray-500"
                                                }`}
                                            >
                                              {isPaid ? "Paid" : "Upcoming"}
                                            </span>
                                          </div>
                                        );
                                      })}
                                      <div className="flex items-center gap-4 pl-14 pr-5 py-2 text-xs border-t border-gray-100">
                                        <span className="text-gray-400 w-6" />
                                        <span className="text-gray-500 font-medium w-24">Total</span>
                                        <span className="text-gray-900 font-semibold tabular-nums">
                                          {formatCurrency(totalAmount)}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* One-time payments by month */}
                        {oneTimeByMonth.map((group, groupIndex) => (
                          <div key={group.key}>
                            <div
                              className={`px-5 pb-1 ${groupIndex > 0 || recurringGroups.length > 0 ? "pt-3" : "pt-2"
                                }`}
                            >
                              <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
                                {group.label}
                              </span>
                            </div>
                            {group.items.map((item) => {
                              const category = categories.find((c) => c.id === item.category_id);
                              const selected = isSelected(item.id);
                              return (
                                <div
                                  key={item.id}
                                  className={`grid grid-cols-[auto_1fr_auto_auto_auto_auto] items-center gap-4 px-5 py-3 hover:bg-gray-50/50 transition-colors border-b border-gray-50 last:border-b-0 cursor-pointer ${selected ? "bg-gray-50/50" : ""
                                    }`}
                                  onClick={(e) => {
                                    if (selectedCount > 0) {
                                      toggleItem(item.id, e);
                                    } else {
                                      setSelectedExpense(item);
                                      setIsModalOpen(true);
                                    }
                                  }}
                                >
                                  <div className="w-5" onClick={(e) => e.stopPropagation()}>
                                    <Checkbox
                                      checked={selected}
                                      onCheckedChange={() => toggleItem(item.id)}
                                    />
                                  </div>

                                  <div className="min-w-0">
                                    <p className="text-[13px] font-medium text-gray-900 truncate">
                                      {item.name}
                                    </p>
                                  </div>

                                  <div className="w-24">
                                    {category ? (
                                      <span
                                        className="text-[10px] font-medium px-1.5 py-0.5 rounded-full inline-block"
                                        style={{ backgroundColor: `${category.color}15`, color: category.color }}
                                      >
                                        {category.name}
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-gray-300">-</span>
                                    )}
                                  </div>

                                  <p className="text-[13px] font-semibold text-gray-900 tabular-nums w-16 text-right">
                                    {formatCurrency(item.amount)}
                                  </p>

                                  <p className="text-[12px] text-gray-400 w-16 text-right tabular-nums">
                                    {formatDate(item.date)}
                                  </p>

                                  <div className="w-8" onClick={(e) => e.stopPropagation()}>
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-7 w-7 text-gray-400 hover:text-gray-700"
                                        >
                                          <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end" className="min-w-[140px]">
                                        <DropdownMenuItem
                                          onClick={() => {
                                            setSelectedExpense(item);
                                            setIsModalOpen(true);
                                          }}
                                        >
                                          <Pencil className="h-4 w-4 mr-2" />
                                          Edit
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                          className="text-red-600 focus:text-red-600"
                                          onClick={() => handleDelete(item.id)}
                                        >
                                          <Trash2 className="h-4 w-4 mr-2" />
                                          Delete
                                        </DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </>
            );
          })()}
        </div>

        <ExpenseModal
          isOpen={isModalOpen}
          onClose={() => { setIsModalOpen(false); setSelectedExpense(null); }}
          onSuccess={async () => { await loadExpenses(currentProjectId); setSelectedExpense(null); }}
          projectId={currentProjectId}
          expense={selectedExpense}
        />

        <CancelRecurringModal
          isOpen={!!cancelTarget}
          onClose={() => setCancelTarget(null)}
          onConfirm={handleCancelRecurring}
          itemName={cancelTarget?.name ?? ""}
          amount={cancelTarget?.amount ?? 0}
          type="expense"
          recurringInterval={cancelTarget?.recurring_interval}
          startDate={cancelTarget?.recurring_start_date ?? cancelTarget?.date}
        />

        <SelectionToolbar
          selectedCount={selectedCount}
          selectedTotal={selectedTotal}
          onExportCSV={handleExportCSV}
          onGenerateReceipt={handleGenerateReceipt}
          onGenerateIndividualReceipts={handleGenerateIndividualReceipts}
          onClearSelection={clearSelection}
          formatCurrency={formatCurrency}
        />

        <AlertDialog open={!!deleteConfirmId} onOpenChange={(open) => { if (!open) setDeleteConfirmId(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete expense</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete this expense? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 hover:bg-red-700 text-white"
                onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </PageContent>
    </PageLayout>
  );
}
