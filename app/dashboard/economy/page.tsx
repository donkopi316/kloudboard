"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  Plus,
  Edit2,
  Trash2,
  Wallet,
  CreditCard,
  PiggyBank,
  Percent,
  ArrowUpRight,
  ArrowDownRight,
  Check,
  Camera,
  Copy,
  Download,
  Settings2,
  Share2,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import {
  EconomyStatsSkeleton,
  EconomyChartSkeleton,
  EconomySubscriptionsSkeleton,
  EconomyActivitySkeleton,
  EconomyIncomeSkeleton,
  EconomyExpensesSkeleton,
} from "@/components/skeletons/economy-skeleton";
import { IncomeModal } from "@/components/income-modal";
import { ExpenseModal } from "@/components/expense-modal";
import { EconomyChart } from "@/components/economy/economy-chart";
import { useAuth } from "@/contexts/auth-context";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toPng } from "html-to-image";

interface Income {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  project_id: string;
}

interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  project_id: string;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
}

export default function EconomyPage() {
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [income, setIncome] = useState<Income[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<Category[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [selectedIncome, setSelectedIncome] = useState<Income | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [chartType, setChartType] = useState<"area" | "bar">("area");
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareOptions, setShareOptions] = useState({
    chart: true,
    totalIncome: true,
    totalExpenses: true,
    netProfit: true,
    profitMargin: true,
  });
  const [isCapturing, setIsCapturing] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [captureMode, setCaptureMode] = useState<'copy' | 'download' | null>(null);

  // Refs for screenshot capture
  const captureRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { can, loading: permissionsLoading } = useProjectPermissions(currentProjectId);
  const { user: authUser } = useAuth();

  const loadData = useCallback(async (projectId: string) => {
    // Get date 12 months ago for chart data
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
    const dateFilter = twelveMonthsAgo.toISOString().split('T')[0];

    const [incomeRes, expensesRes, incomeCatRes, expenseCatRes] = await Promise.all([
      supabase.from("income").select("*").eq("project_id", projectId).gte("date", dateFilter).order("date", { ascending: false }),
      supabase.from("expenses").select("*").eq("project_id", projectId).gte("date", dateFilter).order("date", { ascending: false }),
      supabase.from("categories").select("*").eq("type", "income"),
      supabase.from("categories").select("*").eq("type", "expense"),
    ]);

    if (incomeRes.data) setIncome(incomeRes.data);
    if (expensesRes.data) setExpenses(expensesRes.data);
    if (incomeCatRes.data) setIncomeCategories(incomeCatRes.data);
    if (expenseCatRes.data) setExpenseCategories(expenseCatRes.data);
  }, [supabase]);

  useEffect(() => {
    async function init() {
      if (!authUser) {
        router.push("/login");
        return;
      }

      const savedProjectId = localStorage.getItem("selectedProjectId");
      if (savedProjectId) {
        setCurrentProjectId(savedProjectId);
        await loadData(savedProjectId);
      }
      setLoading(false);
    }

    init();
  }, [authUser, router, loadData]);

  useEffect(() => {
    const handleProjectChange = async (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
      await loadData(newProjectId);
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, [loadData]);

  // Calculations
  const totalIncome = useMemo(() => income.reduce((sum, i) => sum + i.amount, 0), [income]);
  const totalExpenses = useMemo(() => expenses.reduce((sum, e) => sum + e.amount, 0), [expenses]);
  const netProfit = totalIncome - totalExpenses;
  const profitMargin = totalIncome > 0 ? Math.round((netProfit / totalIncome) * 100) : 0;

  // Transaction counts
  const transactionCount = income.length + expenses.length;
  const recurringCount = income.filter(i => i.is_recurring).length + expenses.filter(e => e.is_recurring).length;

  // Screenshot capture function
  const captureAnalytics = async (mode: 'copy' | 'download') => {
    if (!captureRef.current) return;

    setIsCapturing(true);
    setCaptureMode(mode);
    try {
      // Create a temporary container for the screenshot
      const container = document.createElement('div');
      container.style.padding = '24px';
      container.style.backgroundColor = '#f4f4f5';
      container.style.width = '800px';

      // Clone and add selected elements
      if (shareOptions.totalIncome || shareOptions.totalExpenses || shareOptions.netProfit || shareOptions.profitMargin) {
        const statsContainer = document.createElement('div');
        statsContainer.style.display = 'grid';
        statsContainer.style.gridTemplateColumns = 'repeat(4, 1fr)';
        statsContainer.style.gap = '16px';
        statsContainer.style.marginBottom = '16px';

        const stats = [
          { key: 'totalIncome', label: 'Total Income', value: formatCurrency(totalIncome), icon: '↗' },
          { key: 'totalExpenses', label: 'Total Expenses', value: formatCurrency(totalExpenses), icon: '↘' },
          { key: 'netProfit', label: 'Net Profit', value: formatCurrency(netProfit), icon: '$' },
          { key: 'profitMargin', label: 'Profit Margin', value: `${profitMargin}%`, icon: '%' },
        ];

        stats.forEach(stat => {
          if (shareOptions[stat.key as keyof typeof shareOptions]) {
            const card = document.createElement('div');
            card.style.backgroundColor = 'white';
            card.style.borderRadius = '16px';
            card.style.padding = '24px';
            card.style.boxShadow = '0 1px 2px rgba(0,0,0,0.05)';
            card.innerHTML = `
              <p style="font-size: 11px; font-weight: 500; color: #71717a; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">${stat.label}</p>
              <p style="font-size: 24px; font-weight: 700; color: #18181b;">${stat.value}</p>
            `;
            statsContainer.appendChild(card);
          }
        });

        container.appendChild(statsContainer);
      }

      if (shareOptions.chart && chartRef.current) {
        const chartClone = chartRef.current.cloneNode(true) as HTMLElement;
        chartClone.style.backgroundColor = 'white';
        chartClone.style.borderRadius = '16px';
        chartClone.style.overflow = 'hidden';
        container.appendChild(chartClone);
      }

      document.body.appendChild(container);

      const dataUrl = await toPng(container, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: '#f4f4f5',
      });

      document.body.removeChild(container);

      if (mode === 'copy') {
        // Copy to clipboard
        const response = await fetch(dataUrl);
        const blob = await response.blob();
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob })
        ]);
        toast({ title: "Copied!", description: "Analytics image copied to clipboard" });
      } else {
        // Download
        const link = document.createElement('a');
        link.download = `analytics-${new Date().toISOString().split('T')[0]}.png`;
        link.href = dataUrl;
        link.click();
        toast({ title: "Downloaded!", description: "Analytics image saved" });
      }

      setShareModalOpen(false);
      setShowCustomize(false);
    } catch (error) {
      console.error('Screenshot error:', error);
      toast({ title: "Error", description: "Failed to capture screenshot", variant: "destructive" });
    } finally {
      setIsCapturing(false);
      setCaptureMode(null);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Handlers
  const handleDeleteIncome = async (id: string) => {
    if (!confirm("Delete this income entry?")) return;
    const { error } = await supabase.from("income").delete().eq("id", id);
    if (!error) {
      setIncome(income.filter((i) => i.id !== id));
      toast({ title: "Income deleted" });
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!confirm("Delete this expense?")) return;
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (!error) {
      setExpenses(expenses.filter((e) => e.id !== id));
      toast({ title: "Expense deleted" });
    }
  };

  if (!currentProjectId && !loading && !permissionsLoading) {
    return (
      <PageLayout>
        <PageNavbar title="Economy" />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">No Project Selected</h2>
            <p className="text-muted-foreground mb-4">Select or create a project to manage finances.</p>
            <Button onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}>
              Create Project
            </Button>
          </div>
        </PageContent>
      </PageLayout>
    );
  }


  return (
    <PageLayout>
      <PageNavbar title="Economy" />
      <PageContent>
        <div className="space-y-6">
          {/* Main Grid: Stats + Chart + Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* Left Column - Stats + Chart (3/4 width) */}
            <div className="lg:col-span-3 space-y-4" ref={captureRef}>
              {/* Overview Stats - 4 Cards */}
              {loading || permissionsLoading ? (
                <EconomyStatsSkeleton />
              ) : (
                <div ref={statsRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Income</p>
                        <p className="text-2xl font-bold text-foreground">{formatCurrency(totalIncome)}</p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <Wallet size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Expenses</p>
                        <p className="text-2xl font-bold text-foreground">{formatCurrency(totalExpenses)}</p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <CreditCard size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Net Profit</p>
                        <p className="text-2xl font-bold text-foreground">
                          {formatCurrency(netProfit)}
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <PiggyBank size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Profit Margin</p>
                        <p className="text-2xl font-bold text-foreground">
                          {profitMargin}%
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <Percent size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Analytics Chart */}
              {loading || permissionsLoading ? (
                <EconomyChartSkeleton />
              ) : (
                <div ref={chartRef}>
                  <EconomyChart
                    income={income}
                    expenses={expenses}
                    chartType={chartType}
                    onChartTypeChange={setChartType}
                    headerAction={
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5 text-xs rounded-lg"
                        onClick={() => setShareModalOpen(true)}
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Share
                      </Button>
                    }
                  />
                </div>
              )}
            </div>

            {/* Right Column - Overview & History (1/4 width) */}
            <div className="flex flex-col gap-4 h-full">
              {/* Active Subscriptions */}
              {loading || permissionsLoading ? (
                <EconomySubscriptionsSkeleton />
              ) : (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col">
                  <div className="px-5 py-4 border-b border-gray-100">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Subscriptions</h3>
                      <span className="text-xs text-muted-foreground">{recurringCount} active</span>
                    </div>
                  </div>
                  <div className="p-4 flex-1">
                    {recurringCount === 0 ? (
                      <p className="text-xs text-muted-foreground">No recurring expenses</p>
                    ) : (
                      <div className="space-y-2">
                        {expenses
                          .filter(e => e.is_recurring)
                          .slice(0, 8)
                          .map(exp => (
                            <div key={exp.id} className="flex items-center justify-between">
                              <span className="text-sm text-muted-foreground truncate flex-1 mr-2">{exp.name}</span>
                              <span className="text-sm font-medium">{formatCurrency(exp.amount)}</span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Recent Activity */}
              {loading || permissionsLoading ? (
                <EconomyActivitySkeleton />
              ) : (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col">
                  <div className="px-5 py-4 border-b border-gray-100">
                    <h3 className="text-sm font-semibold">Recent Activity</h3>
                  </div>
                  <div className="p-4 flex-1">
                    {transactionCount === 0 ? (
                      <p className="text-xs text-muted-foreground">No transactions yet</p>
                    ) : (
                      <div className="space-y-2">
                        {[...income.map(i => ({ ...i, type: 'income' as const })), ...expenses.map(e => ({ ...e, type: 'expense' as const }))]
                          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                          .slice(0, 12)
                          .map(item => (
                            <div key={item.id} className="flex items-center gap-2">
                              {item.type === 'income' ? (
                                <ArrowUpRight className="h-3 w-3 text-green-600 flex-shrink-0" />
                              ) : (
                                <ArrowDownRight className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                              )}
                              <span className="text-xs text-muted-foreground truncate flex-1">{item.name}</span>
                              <span className={`text-xs font-medium ${item.type === 'income' ? 'text-green-600' : ''}`}>
                                {item.type === 'income' ? '+' : '-'}{formatCurrency(item.amount)}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Income and Expenses Side by Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Income Section */}
            {loading || permissionsLoading ? (
              <EconomyIncomeSkeleton />
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-5 flex items-center justify-between border-b border-gray-100">
                  <h3 className="text-base font-semibold flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                      <Wallet size={16} className="text-muted-foreground" />
                    </div>
                    Income
                  </h3>
                  <Button size="sm" className="h-9 gap-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white" onClick={() => { setSelectedIncome(null); setIncomeModalOpen(true); }}>
                    <Plus className="h-4 w-4" />
                    Add Income
                  </Button>
                </div>
                <div className="p-4">
                  {income.length === 0 ? (
                    <div className="text-center py-12">
                      <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
                        <Wallet size={20} className="text-muted-foreground" />
                      </div>
                      <p className="text-sm font-medium text-foreground mb-1">No income entries yet</p>
                      <p className="text-xs text-muted-foreground">Add your first income to get started</p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {income.slice(0, 10).map((item) => {
                        const category = incomeCategories.find((c) => c.id === item.category_id);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between py-3 px-4 rounded-xl hover:bg-gray-50 group transition-all duration-200"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium truncate">{item.name}</span>
                                {category && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-gray-100 text-muted-foreground">
                                    {category.name}
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-muted-foreground">{formatDate(item.date)}</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-semibold text-foreground">{formatCurrency(item.amount)}</span>
                              <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => { setSelectedIncome(item); setIncomeModalOpen(true); }}>
                                  <Edit2 className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover:bg-gray-200" onClick={() => handleDeleteIncome(item.id)}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Expenses Section */}
            {loading || permissionsLoading ? (
              <EconomyExpensesSkeleton />
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-5 flex items-center justify-between border-b border-gray-100">
                  <h3 className="text-base font-semibold flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                      <CreditCard size={16} className="text-muted-foreground" />
                    </div>
                    Expenses
                  </h3>
                  <Button size="sm" className="h-9 gap-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white" onClick={() => { setSelectedExpense(null); setExpenseModalOpen(true); }}>
                    <Plus className="h-4 w-4" />
                    Add Expense
                  </Button>
                </div>
                <div className="p-4">
                  {expenses.length === 0 ? (
                    <div className="text-center py-12">
                      <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
                        <CreditCard size={20} className="text-muted-foreground" />
                      </div>
                      <p className="text-sm font-medium text-foreground mb-1">No expenses yet</p>
                      <p className="text-xs text-muted-foreground">Add your first expense to track spending</p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {expenses.slice(0, 10).map((item) => {
                        const category = expenseCategories.find((c) => c.id === item.category_id);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between py-3 px-4 rounded-xl hover:bg-gray-50 group transition-all duration-200"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium truncate">{item.name}</span>
                                {category && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-gray-100 text-muted-foreground">
                                    {category.name}
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-muted-foreground">{formatDate(item.date)}</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-semibold text-foreground">{formatCurrency(item.amount)}</span>
                              <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => { setSelectedExpense(item); setExpenseModalOpen(true); }}>
                                  <Edit2 className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover:bg-gray-200" onClick={() => handleDeleteExpense(item.id)}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modals */}
        <IncomeModal
          isOpen={incomeModalOpen}
          onClose={() => { setIncomeModalOpen(false); setSelectedIncome(null); }}
          onSuccess={async () => { await loadData(currentProjectId); setSelectedIncome(null); }}
          projectId={currentProjectId}
          income={selectedIncome}
        />

        <ExpenseModal
          isOpen={expenseModalOpen}
          onClose={() => { setExpenseModalOpen(false); setSelectedExpense(null); }}
          onSuccess={async () => { await loadData(currentProjectId); setSelectedExpense(null); }}
          projectId={currentProjectId}
          expense={selectedExpense}
        />

        {/* Share Screenshot Modal */}
        <Dialog open={shareModalOpen} onOpenChange={(open) => {
          setShareModalOpen(open);
          if (!open) setShowCustomize(false);
        }}>
          <DialogContent className="p-0 gap-0 max-w-sm overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogHeader className="sr-only">
              <DialogTitle>Share Analytics</DialogTitle>
              <DialogDescription className="sr-only">Export your financial data as image or copy to clipboard.</DialogDescription>
            </DialogHeader>

            {/* Header */}
            <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                <Share2 className="h-4 w-4 text-gray-500" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-gray-900">Share Analytics</h2>
                <p className="text-sm text-gray-500">Export your financial data</p>
              </div>
            </div>

            {/* Content */}
            <div className="px-5 py-4 space-y-4">
              {/* Main action buttons */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => captureAnalytics('copy')}
                  disabled={isCapturing || !Object.values(shareOptions).some(Boolean)}
                  className="flex flex-col items-center justify-center gap-2 h-20 rounded-xl border border-[#E4E7EB] bg-white hover:bg-[#ebebf0] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCapturing && captureMode === 'copy' ? (
                    <Loader2 className="h-5 w-5 animate-spin text-gray-600" />
                  ) : (
                    <Copy className="h-5 w-5 text-gray-600" />
                  )}
                  <span className="text-sm font-medium text-gray-700">Copy</span>
                </button>
                <button
                  onClick={() => captureAnalytics('download')}
                  disabled={isCapturing || !Object.values(shareOptions).some(Boolean)}
                  className="flex flex-col items-center justify-center gap-2 h-20 rounded-xl border border-[#E4E7EB] bg-white hover:bg-[#ebebf0] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCapturing && captureMode === 'download' ? (
                    <Loader2 className="h-5 w-5 animate-spin text-gray-600" />
                  ) : (
                    <Download className="h-5 w-5 text-gray-600" />
                  )}
                  <span className="text-sm font-medium text-gray-700">Download</span>
                </button>
              </div>

              {/* Include section */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Include in export</p>
                <div className="space-y-1">
                  {[
                    { key: 'chart', label: 'Chart' },
                    { key: 'totalIncome', label: 'Total Income' },
                    { key: 'totalExpenses', label: 'Total Expenses' },
                    { key: 'netProfit', label: 'Net Profit' },
                    { key: 'profitMargin', label: 'Profit Margin' },
                  ].map((option) => (
                    <label
                      key={option.key}
                      className="flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-[#ebebf0] cursor-pointer transition-colors"
                    >
                      <Checkbox
                        checked={shareOptions[option.key as keyof typeof shareOptions]}
                        onCheckedChange={() => setShareOptions(prev => ({ ...prev, [option.key]: !prev[option.key as keyof typeof prev] }))}
                      />
                      <span className="text-sm text-gray-700">{option.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </PageContent>
    </PageLayout>
  );
}
