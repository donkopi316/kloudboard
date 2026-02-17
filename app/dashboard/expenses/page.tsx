"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useCallback } from "react";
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
  Search,
  MoreHorizontal,
} from "lucide-react";
import Link from "next/link";
import { useToast } from "@/hooks/use-toast";
import { ExpenseModal } from "@/components/expense-modal";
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
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  recurring_interval?: string;
  recurring_start_date?: string;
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

const MOCK_EXPENSE_CATEGORIES: Category[] = [
  { id: "ec-1", name: "Software", type: "expense", color: "#EF4444" },
  { id: "ec-2", name: "Equipment", type: "expense", color: "#F97316" },
  { id: "ec-3", name: "Marketing", type: "expense", color: "#EC4899" },
  { id: "ec-4", name: "Office", type: "expense", color: "#6366F1" },
  { id: "ec-5", name: "Travel", type: "expense", color: "#14B8A6" },
];

const MOCK_EXPENSES: Expense[] = [
  { id: "e-1", name: "Adobe Creative Cloud", amount: 55, date: "2026-02-01", category_id: "ec-1", is_recurring: true, recurring_interval: "monthly", payment_source: "Credit Card", project_id: "mock" },
  { id: "e-2", name: "Google Ads Campaign", amount: 450, date: "2026-01-28", category_id: "ec-3", is_recurring: false, payment_source: "Bank Transfer", notes: "Q1 brand awareness push", project_id: "mock" },
  { id: "e-3", name: "New Camera Lens - Sony 24-70mm", amount: 1200, date: "2026-01-20", category_id: "ec-2", is_recurring: false, payment_source: "Credit Card", notes: "Upgrade for studio shoots", project_id: "mock" },
  { id: "e-4", name: "Notion Workspace", amount: 15, date: "2026-01-15", category_id: "ec-1", is_recurring: true, recurring_interval: "monthly", payment_source: "Credit Card", project_id: "mock" },
  { id: "e-5", name: "Adobe Creative Cloud", amount: 55, date: "2026-01-01", category_id: "ec-1", is_recurring: true, recurring_interval: "monthly", payment_source: "Credit Card", project_id: "mock" },
  { id: "e-6", name: "Office Rent", amount: 800, date: "2025-12-28", category_id: "ec-4", is_recurring: true, recurring_interval: "monthly", payment_source: "Bank Transfer", project_id: "mock" },
  { id: "e-7", name: "Facebook Ads - Holiday Campaign", amount: 320, date: "2025-12-18", category_id: "ec-3", is_recurring: false, payment_source: "Credit Card", project_id: "mock" },
  { id: "e-8", name: "Rode Microphone Upgrade", amount: 350, date: "2025-12-10", category_id: "ec-2", is_recurring: false, payment_source: "Credit Card", project_id: "mock" },
  { id: "e-9", name: "Adobe Creative Cloud", amount: 55, date: "2025-12-01", category_id: "ec-1", is_recurring: true, recurring_interval: "monthly", payment_source: "Credit Card", project_id: "mock" },
  { id: "e-10", name: "Office Rent", amount: 800, date: "2025-11-28", category_id: "ec-4", is_recurring: true, recurring_interval: "monthly", payment_source: "Bank Transfer", project_id: "mock" },
  { id: "e-11", name: "Lighting Kit - Aputure 300d", amount: 280, date: "2025-11-15", category_id: "ec-2", is_recurring: false, payment_source: "Credit Card", project_id: "mock" },
  { id: "e-12", name: "Instagram Promotion", amount: 200, date: "2025-10-22", category_id: "ec-3", is_recurring: false, payment_source: "Credit Card", project_id: "mock" },
  { id: "e-13", name: "Flight to LA - Client Meeting", amount: 420, date: "2025-10-15", category_id: "ec-5", is_recurring: false, payment_source: "Credit Card", notes: "Meeting with Acme Co", project_id: "mock" },
  { id: "e-14", name: "Office Rent", amount: 800, date: "2025-10-28", category_id: "ec-4", is_recurring: true, recurring_interval: "monthly", payment_source: "Bank Transfer", project_id: "mock" },
  { id: "e-15", name: "Figma Pro", amount: 12, date: "2025-10-01", category_id: "ec-1", is_recurring: true, recurring_interval: "monthly", payment_source: "Credit Card", project_id: "mock" },
  { id: "e-16", name: "Adobe Creative Cloud", amount: 55, date: "2025-10-01", category_id: "ec-1", is_recurring: true, recurring_interval: "monthly", payment_source: "Credit Card", project_id: "mock" },
  { id: "e-17", name: "Hotel - LA Trip", amount: 380, date: "2025-10-16", category_id: "ec-5", is_recurring: false, payment_source: "Credit Card", project_id: "mock" },
  { id: "e-18", name: "Tripod - DJI RS3", amount: 550, date: "2025-09-20", category_id: "ec-2", is_recurring: false, payment_source: "Credit Card", project_id: "mock" },
];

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

export default function ExpensesPage() {
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [filterRecurring, setFilterRecurring] = useState<"all" | "recurring" | "one_time">("all");
  const [filterYear, setFilterYear] = useState<string | null>(null);
  const [filterMonth, setFilterMonth] = useState<string | null>(null);
  const [filterSearch, setFilterSearch] = useState("");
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

    setExpenses(expenseRes.data?.length ? expenseRes.data : MOCK_EXPENSES);
    setCategories(catRes.data?.length ? catRes.data : MOCK_EXPENSE_CATEGORIES);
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

  // Available years from data
  const availableYears = useMemo(() => {
    const years = new Set(expenses.map(e => new Date(e.date).getFullYear().toString()));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [expenses]);

  const hasActiveFilters = filterCategory !== null || filterRecurring !== "all" || filterYear !== null || filterMonth !== null || filterSearch !== "";

  // Apply filters
  const filteredExpenses = useMemo(() => {
    let result = expenses;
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
  }, [expenses, filterCategory, filterRecurring, filterYear, filterMonth, filterSearch]);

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

  // Group entries by month
  const groupedByMonth = useMemo(() => {
    const groups: { key: string; label: string; total: number; items: Expense[] }[] = [];
    const map = new Map<string, Expense[]>();

    filteredExpenses.forEach((item) => {
      const key = getMonthKey(item.date);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    });

    const sortedKeys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));

    sortedKeys.forEach((key) => {
      const items = map.get(key)!;
      groups.push({
        key,
        label: formatMonthLabel(key),
        total: items.reduce((s, e) => s + e.amount, 0),
        items,
      });
    });

    return groups;
  }, [filteredExpenses]);

  // Multi-select
  const flatItemIds = useMemo(() => filteredExpenses.map((e) => e.id), [filteredExpenses]);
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

  const selectedTotal = useMemo(
    () => filteredExpenses.filter((e) => selectedIds.has(e.id)).reduce((s, e) => s + e.amount, 0),
    [filteredExpenses, selectedIds],
  );

  // Clear selection when filters change
  useEffect(() => {
    clearSelection();
  }, [filterCategory, filterRecurring, filterYear, filterMonth, filterSearch, clearSelection]);

  const getSelectedReceiptItems = useCallback(() => {
    return filteredExpenses
      .filter((e) => selectedIds.has(e.id))
      .map((e) => ({
        date: e.date,
        name: e.name,
        category_name: categories.find((c) => c.id === e.category_id)?.name,
        amount: e.amount,
      }));
  }, [filteredExpenses, selectedIds, categories]);

  const handleExportCSV = useCallback(() => {
    const items = filteredExpenses
      .filter((e) => selectedIds.has(e.id))
      .map((e) => ({
        ...e,
        category_name: categories.find((c) => c.id === e.category_id)?.name,
      }));
    exportItemsToCSV(items, "expense");
  }, [filteredExpenses, selectedIds, categories]);

  const handleGenerateReceipt = useCallback(() => {
    generateReceiptPDF({ title: "Expense Report", items: getSelectedReceiptItems() });
  }, [getSelectedReceiptItems]);

  const handleGenerateIndividualReceipts = useCallback(() => {
    generateIndividualReceipts({ title: "Expense Receipt", items: getSelectedReceiptItems() });
  }, [getSelectedReceiptItems]);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this expense?")) return;
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (!error) {
      setExpenses(expenses.filter(e => e.id !== id));
      toast({ title: "Expense deleted" });
    }
  };

  if (!currentProjectId && !loading) {
    return (
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              <Link href="/dashboard/economy" className="text-gray-400 hover:text-gray-600 transition-colors">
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
            <Link href="/dashboard/economy" className="text-gray-400 hover:text-gray-600 transition-colors">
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
          {loading ? (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-gray-200 p-6 animate-pulse">
                <div className="h-[180px] bg-gray-50 rounded-lg" />
              </div>
              {[1, 2, 3].map(i => (
                <div key={i} className="bg-white rounded-xl border border-gray-200 px-5 py-3.5 animate-pulse">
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
          ) : expenses.length === 0 && !hasActiveFilters ? (
            <div className="py-20 text-center">
              <div className="h-10 w-10 rounded-full bg-gray-50 border border-gray-100 flex items-center justify-center mx-auto mb-3">
                <CreditCard className="h-4 w-4 text-gray-300" />
              </div>
              <p className="text-sm font-medium text-gray-900">No expenses yet</p>
              <p className="text-xs text-gray-400 mt-1">Click the button above to add your first entry</p>
            </div>
          ) : (
            <>
              {/* Filters */}
              <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
                {/* Search */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    placeholder="Search..."
                    className="h-8 w-40 pl-8 pr-3 rounded-lg text-xs bg-gray-100 text-gray-600 border-0 placeholder:text-gray-400 hover:bg-gray-200 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                  />
                </div>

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
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        filterRecurring === opt.key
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
                    <p className="text-2xl font-bold text-gray-900 tabular-nums">{formatCurrency(totalExpenses)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 mb-1">This Month</p>
                    <div className="flex items-center gap-2">
                      <p className="text-lg font-semibold text-gray-900 tabular-nums">{formatCurrency(thisMonthTotal)}</p>
                      {monthChange !== 0 && (
                        <span className={`text-[11px] font-medium flex items-center gap-0.5 ${monthChange > 0 ? "text-red-500" : "text-emerald-600"}`}>
                          {monthChange > 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                          {Math.abs(monthChange).toFixed(0)}%
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 mb-1">Entries</p>
                    <p className="text-lg font-semibold text-gray-900 tabular-nums">{filteredExpenses.length}</p>
                  </div>
                </div>

                {/* Chart */}
                <div className="px-6 py-5">
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart data={monthlyData} barSize={32}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                      <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "#9ca3af" }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "#9ca3af" }}
                        tickFormatter={(v) => v === 0 ? "0" : `$${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                        width={45}
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(0,0,0,0.03)" }}
                        contentStyle={{
                          backgroundColor: "#fff",
                          border: "1px solid #e5e7eb",
                          borderRadius: "10px",
                          padding: "8px 12px",
                          boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                          fontSize: "12px",
                        }}
                        formatter={(value: number | undefined) => [formatCurrency(value ?? 0), "Expenses"]}
                      />
                      <Bar dataKey="amount" fill="#93c5fd" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Table */}
              {filteredExpenses.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm text-gray-400">No entries match the current filters</p>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-[#E4E7EB] overflow-hidden flex flex-col flex-1 min-h-0">
                  {/* Table Header */}
                  <div className="grid grid-cols-[auto_1fr_auto_auto_auto_auto] items-center gap-4 px-5 py-2.5 border-b border-[#E4E7EB] bg-gray-50/50 flex-shrink-0">
                    <div className="w-5">
                      <Checkbox
                        checked={getCheckState(flatItemIds)}
                        onCheckedChange={toggleAll}
                      />
                    </div>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Description</p>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider w-24">Category</p>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider w-16 text-right">Amount</p>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider w-16 text-right">Date</p>
                    <div className="w-8" />
                  </div>

                  {/* Month Groups */}
                  <div className="flex-1 min-h-0 overflow-y-auto">
                  {groupedByMonth.map((group) => {
                    const groupIds = group.items.map((i) => i.id);
                    return (
                      <div key={group.key}>
                        {/* Month sub-header */}
                        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-2 bg-gray-50/30 border-b border-gray-100">
                          <div className="w-5">
                            <Checkbox
                              checked={getCheckState(groupIds)}
                              onCheckedChange={() => toggleGroup(groupIds)}
                            />
                          </div>
                          <h3 className="text-xs font-semibold text-gray-900">{group.label}</h3>
                          <span className="text-xs font-medium text-gray-500 tabular-nums">{formatCurrency(group.total)}</span>
                        </div>

                        {/* Rows */}
                        {group.items.map((item) => {
                          const category = categories.find(c => c.id === item.category_id);
                          const selected = isSelected(item.id);
                          return (
                            <div
                              key={item.id}
                              className={`grid grid-cols-[auto_1fr_auto_auto_auto_auto] items-center gap-4 px-5 py-3 hover:bg-gray-50/50 transition-colors border-b border-gray-50 last:border-b-0 cursor-pointer ${
                                selected ? "bg-gray-50/50" : ""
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
                                <div className="flex items-center gap-2">
                                  <p className="text-[13px] font-medium text-gray-900 truncate">{item.name}</p>
                                  {item.is_recurring && (
                                    <span className="text-[10px] font-medium text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-full flex-shrink-0 flex items-center gap-0.5">
                                      <RefreshCw className="h-2.5 w-2.5" />
                                      {item.recurring_interval}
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
                                    <DropdownMenuItem onClick={() => { setSelectedExpense(item); setIsModalOpen(true); }}>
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
                    );
                  })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <ExpenseModal
          isOpen={isModalOpen}
          onClose={() => { setIsModalOpen(false); setSelectedExpense(null); }}
          onSuccess={async () => { await loadExpenses(currentProjectId); setSelectedExpense(null); }}
          projectId={currentProjectId}
          expense={selectedExpense}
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
      </PageContent>
    </PageLayout>
  );
}
