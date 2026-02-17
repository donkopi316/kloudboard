"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Wallet,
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
import { IncomeModal } from "@/components/income-modal";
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

interface Income {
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
  client_name?: string;
  income_type?: string;
  project_id: string;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
}

const MOCK_INCOME_CATEGORIES: Category[] = [
  { id: "ic-1", name: "Client Work", type: "income", color: "#10B981" },
  { id: "ic-2", name: "YouTube Revenue", type: "income", color: "#3B82F6" },
  { id: "ic-3", name: "Sponsorships", type: "income", color: "#8B5CF6" },
  { id: "ic-4", name: "Consulting", type: "income", color: "#F59E0B" },
  { id: "ic-5", name: "Affiliate", type: "income", color: "#EC4899" },
];

const MOCK_INCOME: Income[] = [
  { id: "i-1", name: "Brand Deal - TechCorp", amount: 5000, date: "2026-02-10", category_id: "ic-3", is_recurring: false, client_name: "TechCorp Inc", income_type: "sponsorship", payment_source: "Wire Transfer", project_id: "mock" },
  { id: "i-2", name: "YouTube AdSense - February", amount: 2340, date: "2026-02-01", category_id: "ic-2", is_recurring: true, recurring_interval: "monthly", income_type: "ad_revenue", payment_source: "Google Payout", project_id: "mock" },
  { id: "i-3", name: "Client Project - Acme Co", amount: 3200, date: "2026-01-28", category_id: "ic-1", is_recurring: false, client_name: "Acme Co", payment_source: "Invoice", notes: "Full video production package", project_id: "mock" },
  { id: "i-4", name: "Consulting Session - Strategy", amount: 800, date: "2026-01-15", category_id: "ic-4", is_recurring: false, client_name: "Freelancer Pro", payment_source: "PayPal", project_id: "mock" },
  { id: "i-5", name: "YouTube AdSense - January", amount: 1980, date: "2026-01-01", category_id: "ic-2", is_recurring: true, recurring_interval: "monthly", income_type: "ad_revenue", payment_source: "Google Payout", project_id: "mock" },
  { id: "i-6", name: "Brand Deal - FitBrand", amount: 3500, date: "2025-12-20", category_id: "ic-3", is_recurring: false, client_name: "FitBrand", payment_source: "Wire Transfer", project_id: "mock" },
  { id: "i-7", name: "Client Project - StartupXYZ", amount: 4500, date: "2025-12-15", category_id: "ic-1", is_recurring: false, client_name: "StartupXYZ", payment_source: "Invoice", project_id: "mock" },
  { id: "i-8", name: "YouTube AdSense - December", amount: 2100, date: "2025-12-01", category_id: "ic-2", is_recurring: true, recurring_interval: "monthly", income_type: "ad_revenue", payment_source: "Google Payout", project_id: "mock" },
  { id: "i-9", name: "Affiliate Commission - Amazon", amount: 340, date: "2025-11-25", category_id: "ic-5", is_recurring: false, payment_source: "Amazon Payout", project_id: "mock" },
  { id: "i-10", name: "Consulting Retainer - Monthly", amount: 1500, date: "2025-11-15", category_id: "ic-4", is_recurring: true, recurring_interval: "monthly", client_name: "MediaGroup", payment_source: "Invoice", project_id: "mock" },
  { id: "i-11", name: "Brand Deal - GadgetPro", amount: 2800, date: "2025-11-10", category_id: "ic-3", is_recurring: false, client_name: "GadgetPro", payment_source: "Wire Transfer", project_id: "mock" },
  { id: "i-12", name: "YouTube AdSense - November", amount: 1750, date: "2025-11-01", category_id: "ic-2", is_recurring: true, recurring_interval: "monthly", income_type: "ad_revenue", payment_source: "Google Payout", project_id: "mock" },
  { id: "i-13", name: "Client Project - MediaHouse", amount: 6000, date: "2025-10-20", category_id: "ic-1", is_recurring: false, client_name: "MediaHouse", payment_source: "Invoice", notes: "3-video series", project_id: "mock" },
  { id: "i-14", name: "YouTube AdSense - October", amount: 2050, date: "2025-10-01", category_id: "ic-2", is_recurring: true, recurring_interval: "monthly", income_type: "ad_revenue", payment_source: "Google Payout", project_id: "mock" },
  { id: "i-15", name: "Consulting Session", amount: 600, date: "2025-09-25", category_id: "ic-4", is_recurring: false, client_name: "IndieCreator", payment_source: "PayPal", project_id: "mock" },
  { id: "i-16", name: "Brand Deal - CloudNine", amount: 4200, date: "2025-09-12", category_id: "ic-3", is_recurring: false, client_name: "CloudNine", payment_source: "Wire Transfer", project_id: "mock" },
  { id: "i-17", name: "Affiliate Commission - Skillshare", amount: 520, date: "2025-09-05", category_id: "ic-5", is_recurring: false, payment_source: "Skillshare Payout", project_id: "mock" },
  { id: "i-18", name: "YouTube AdSense - September", amount: 1890, date: "2025-09-01", category_id: "ic-2", is_recurring: true, recurring_interval: "monthly", income_type: "ad_revenue", payment_source: "Google Payout", project_id: "mock" },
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

export default function IncomePage() {
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [income, setIncome] = useState<Income[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedIncome, setSelectedIncome] = useState<Income | null>(null);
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
      if (!permissions.can_view_income) {
        toast({ title: "Access Denied", description: "You don't have permission to view income", variant: "destructive" });
        router.push("/dashboard");
      }
    }
  }, [permissions, permissionsLoading, currentProjectId, router, toast]);

  const loadIncome = useCallback(async (projectId: string) => {
    const [incomeRes, catRes] = await Promise.all([
      supabase.from("income").select("*").eq("project_id", projectId).order("date", { ascending: false }),
      supabase.from("categories").select("*").eq("type", "income"),
    ]);

    if (incomeRes.error) {
      toast({ title: "Error", description: "Failed to load income.", variant: "destructive" });
      return;
    }

    setIncome(incomeRes.data?.length ? incomeRes.data : MOCK_INCOME);
    setCategories(catRes.data?.length ? catRes.data : MOCK_INCOME_CATEGORIES);
  }, [supabase, toast]);

  useEffect(() => {
    async function init() {
      if (!authUser) { router.push("/login"); return; }

      const savedProjectId = localStorage.getItem("selectedProjectId");
      if (savedProjectId) {
        setCurrentProjectId(savedProjectId);
        await loadIncome(savedProjectId);
      }
      setLoading(false);
    }
    init();
  }, [authUser, router, loadIncome]);

  useEffect(() => {
    const handleProjectChange = async (event: Event) => {
      const newProjectId = (event as CustomEvent<string>).detail;
      setCurrentProjectId(newProjectId);
      await loadIncome(newProjectId);
    };
    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, [loadIncome]);

  // Available years from data
  const availableYears = useMemo(() => {
    const years = new Set(income.map(i => new Date(i.date).getFullYear().toString()));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [income]);

  const hasActiveFilters = filterCategory !== null || filterRecurring !== "all" || filterYear !== null || filterMonth !== null || filterSearch !== "";

  // Apply filters
  const filteredIncome = useMemo(() => {
    let result = income;
    if (filterCategory) result = result.filter(i => i.category_id === filterCategory);
    if (filterRecurring === "recurring") result = result.filter(i => i.is_recurring);
    if (filterRecurring === "one_time") result = result.filter(i => !i.is_recurring);
    if (filterYear) result = result.filter(i => new Date(i.date).getFullYear().toString() === filterYear);
    if (filterMonth) result = result.filter(i => String(new Date(i.date).getMonth() + 1).padStart(2, "0") === filterMonth);
    if (filterSearch) {
      const q = filterSearch.toLowerCase();
      result = result.filter(i => i.name.toLowerCase().includes(q) || i.client_name?.toLowerCase().includes(q));
    }
    return result;
  }, [income, filterCategory, filterRecurring, filterYear, filterMonth, filterSearch]);

  const totalIncome = useMemo(() => filteredIncome.reduce((sum, i) => sum + i.amount, 0), [filteredIncome]);

  // Monthly chart data — last 12 months
  const monthlyData = useMemo(() => {
    const now = new Date();
    const months: { key: string; label: string; amount: number }[] = [];

    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      months.push({ key, label: formatShortMonth(key), amount: 0 });
    }

    filteredIncome.forEach((item) => {
      const key = getMonthKey(item.date);
      const bucket = months.find((m) => m.key === key);
      if (bucket) bucket.amount += item.amount;
    });

    return months;
  }, [filteredIncome]);

  // This month vs last month
  const thisMonthTotal = useMemo(() => {
    const now = new Date();
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    return filteredIncome.filter((i) => getMonthKey(i.date) === key).reduce((s, i) => s + i.amount, 0);
  }, [filteredIncome]);

  const lastMonthTotal = useMemo(() => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return filteredIncome.filter((i) => getMonthKey(i.date) === key).reduce((s, i) => s + i.amount, 0);
  }, [filteredIncome]);

  const monthChange = lastMonthTotal > 0
    ? ((thisMonthTotal - lastMonthTotal) / lastMonthTotal) * 100
    : thisMonthTotal > 0 ? 100 : 0;

  // Group entries by month
  const groupedByMonth = useMemo(() => {
    const groups: { key: string; label: string; total: number; items: Income[] }[] = [];
    const map = new Map<string, Income[]>();

    filteredIncome.forEach((item) => {
      const key = getMonthKey(item.date);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    });

    // Sort months descending
    const sortedKeys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));

    sortedKeys.forEach((key) => {
      const items = map.get(key)!;
      groups.push({
        key,
        label: formatMonthLabel(key),
        total: items.reduce((s, i) => s + i.amount, 0),
        items,
      });
    });

    return groups;
  }, [filteredIncome]);

  // Multi-select
  const flatItemIds = useMemo(() => filteredIncome.map((i) => i.id), [filteredIncome]);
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
    () => filteredIncome.filter((i) => selectedIds.has(i.id)).reduce((s, i) => s + i.amount, 0),
    [filteredIncome, selectedIds],
  );

  // Clear selection when filters change
  useEffect(() => {
    clearSelection();
  }, [filterCategory, filterRecurring, filterYear, filterMonth, filterSearch, clearSelection]);

  const getSelectedReceiptItems = useCallback(() => {
    return filteredIncome
      .filter((i) => selectedIds.has(i.id))
      .map((i) => ({
        date: i.date,
        name: i.name,
        category_name: categories.find((c) => c.id === i.category_id)?.name,
        amount: i.amount,
      }));
  }, [filteredIncome, selectedIds, categories]);

  const handleExportCSV = useCallback(() => {
    const items = filteredIncome
      .filter((i) => selectedIds.has(i.id))
      .map((i) => ({
        ...i,
        category_name: categories.find((c) => c.id === i.category_id)?.name,
      }));
    exportItemsToCSV(items, "income");
  }, [filteredIncome, selectedIds, categories]);

  const handleGenerateReceipt = useCallback(() => {
    generateReceiptPDF({ title: "Income Report", items: getSelectedReceiptItems() });
  }, [getSelectedReceiptItems]);

  const handleGenerateIndividualReceipts = useCallback(() => {
    generateIndividualReceipts({ title: "Income Receipt", items: getSelectedReceiptItems() });
  }, [getSelectedReceiptItems]);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this income entry?")) return;
    const { error } = await supabase.from("income").delete().eq("id", id);
    if (!error) {
      setIncome(income.filter(i => i.id !== id));
      toast({ title: "Income deleted" });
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
              <span>Income</span>
            </div>
          }
        />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">No Project Selected</h2>
            <p className="text-muted-foreground">Select a project to view income.</p>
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
            <span>Income</span>
          </div>
        }
        actions={
          <Button
            size="sm"
            className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
            onClick={() => { setSelectedIncome(null); setIsModalOpen(true); }}
          >
            <Plus className="h-3 w-3" />
            Add Income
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
          ) : income.length === 0 && !hasActiveFilters ? (
            <div className="py-20 text-center">
              <div className="h-10 w-10 rounded-full bg-gray-50 border border-gray-100 flex items-center justify-center mx-auto mb-3">
                <Wallet className="h-4 w-4 text-gray-300" />
              </div>
              <p className="text-sm font-medium text-gray-900">No income yet</p>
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
                    <p className="text-xs text-gray-400 mb-1">Total Income</p>
                    <p className="text-2xl font-bold text-gray-900 tabular-nums">{formatCurrency(totalIncome)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 mb-1">This Month</p>
                    <div className="flex items-center gap-2">
                      <p className="text-lg font-semibold text-gray-900 tabular-nums">{formatCurrency(thisMonthTotal)}</p>
                      {monthChange !== 0 && (
                        <span className={`text-[11px] font-medium flex items-center gap-0.5 ${monthChange > 0 ? "text-emerald-600" : "text-red-500"}`}>
                          {monthChange > 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                          {Math.abs(monthChange).toFixed(0)}%
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 mb-1">Entries</p>
                    <p className="text-lg font-semibold text-gray-900 tabular-nums">{filteredIncome.length}</p>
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
                        formatter={(value: number | undefined) => [formatCurrency(value ?? 0), "Income"]}
                      />
                      <Bar dataKey="amount" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Table */}
              {filteredIncome.length === 0 ? (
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
                                  setSelectedIncome(item);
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
                                {item.client_name && (
                                  <p className="text-[11px] text-gray-400 mt-0.5 truncate">{item.client_name}</p>
                                )}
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
                                    <DropdownMenuItem onClick={() => { setSelectedIncome(item); setIsModalOpen(true); }}>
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

        <IncomeModal
          isOpen={isModalOpen}
          onClose={() => { setIsModalOpen(false); setSelectedIncome(null); }}
          onSuccess={async () => { await loadIncome(currentProjectId); setSelectedIncome(null); }}
          projectId={currentProjectId}
          income={selectedIncome}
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
