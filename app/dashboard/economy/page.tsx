"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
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
  ChevronRight,
  Clock,
  CheckCircle2,
  X,
  HandCoins,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { PageAccessDenied } from "@/components/page-access-denied";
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
import { AddPayoutModal, type PayoutFormData } from "@/components/economy/add-payout-modal";
import { useAuth } from "@/contexts/auth-context";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { toPng } from "html-to-image";
import type { PermissionKey } from "@/lib/permissions/types";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";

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

interface PayoutEntry {
  id: string;
  freelancer_name: string;
  freelancer_email: string;
  avatar_url?: string;
  video_title: string;
  amount: number;
  status: "pending_approval" | "approved_unpaid" | "link_sent" | "paid" | "denied";
  created_at: string;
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
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [payouts, setPayouts] = useState<PayoutEntry[]>([]);
  const [payoutsLoading, setPayoutsLoading] = useState(false);
  const [selectedPayout, setSelectedPayout] = useState<PayoutEntry | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [captureMode, setCaptureMode] = useState<'copy' | 'download' | null>(null);
  const [payingPayoutId, setPayingPayoutId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    action: (paymentMethod?: "wallet" | "dots") => void | Promise<void>;
    isPayment?: boolean;
  } | null>(null);
  const [confirmPaymentMethod, setConfirmPaymentMethod] = useState<"wallet" | "dots">("dots");
  const [confirmActionLoading, setConfirmActionLoading] = useState(false);
  const [denyTarget, setDenyTarget] = useState<{ id: string; name: string; amount: number } | null>(null);
  const [denyLoading, setDenyLoading] = useState(false);
  const [denyReason, setDenyReason] = useState("");
  const [selectedPayoutIds, setSelectedPayoutIds] = useState<Set<string>>(new Set());

  // Refs for screenshot capture
  const captureRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { can, loading: permissionsLoading } = useProjectPermissions(currentProjectId);
  const { user: authUser } = useAuth();

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000/api";

  const loadPayoutsFromApi = useCallback(async (projectId: string) => {
    setPayoutsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(
        `${baseUrl}/projects/${projectId}/economy/payout-lines?status=pending_approval,approved_unpaid,link_sent,paid,denied&limit=200`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
        }
      );
      if (!res.ok) {
        setPayouts([]);
        return;
      }
      const data = await res.json();
      const lines = (data.payout_lines ?? []) as Array<{
        id: string;
        amount: number;
        status: string;
        freelancer_email?: string | null;
        freelancer_name?: string | null;
        video_title?: string | null;
        created_at?: string;
      }>;
      setPayouts(
        lines.map((raw) => ({
          id: raw.id,
          freelancer_name: raw.freelancer_name ?? "Unknown",
          freelancer_email: raw.freelancer_email ?? "",
          video_title: raw.video_title ?? "",
          amount: Number(raw.amount),
          status: raw.status as PayoutEntry["status"],
          created_at: raw.created_at ?? new Date().toISOString(),
        }))
      );
    } catch (e) {
      console.error("Load payouts error:", e);
      setPayouts([]);
    } finally {
      setPayoutsLoading(false);
    }
  }, [supabase]);

  const loadData = useCallback(async (projectId: string) => {
    // Get date 12 months ago for chart data
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
    const dateFilter = twelveMonthsAgo.toISOString().split("T")[0];

    const [incomeRes, expensesRes, incomeCatRes, expenseCatRes, _] = await Promise.all([
      supabase.from("income").select("*").eq("project_id", projectId).gte("date", dateFilter).order("date", { ascending: false }),
      supabase.from("expenses").select("*").eq("project_id", projectId).gte("date", dateFilter).order("date", { ascending: false }),
      supabase.from("categories").select("*").eq("type", "income"),
      supabase.from("categories").select("*").eq("type", "expense"),
      loadPayoutsFromApi(projectId),
    ]);

    if (incomeRes.data) setIncome(incomeRes.data);
    if (expensesRes.data) setExpenses(expensesRes.data);
    if (incomeCatRes.data) setIncomeCategories(incomeCatRes.data);
    if (expenseCatRes.data) setExpenseCategories(expenseCatRes.data);
  }, [supabase, loadPayoutsFromApi]);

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

  useEffect(() => {
    router.prefetch("/dashboard/payouts");
  }, [router]);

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

  // API helper for approve/payout (mirrors payouts page)
  const payoutApiCall = useCallback(
    async (
      endpoint: "payout-lines/approve" | "payout-lines/payout",
      payoutLineIds: string[],
      extraBody?: Record<string, unknown>
    ): Promise<boolean> => {
      if (!currentProjectId) return false;
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(
        `${baseUrl}/projects/${currentProjectId}/economy/${endpoint}`,
        {
          method: "POST",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ payout_line_ids: payoutLineIds, ...(extraBody ?? {}) }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = (err as { message?: string })?.message ?? res.statusText;
        toast({ title: "Action failed", description: msg, variant: "destructive" });
        return false;
      }
      return true;
    },
    [currentProjectId, baseUrl, supabase, toast]
  );

  // Payout confirmation helpers
  const requestApprove = (payout: PayoutEntry) => {
    setConfirmAction({
      title: "Approve payout",
      description: `Approve ${formatCurrency(payout.amount)} payout for ${payout.freelancer_name}? This will move it to the payment queue.`,
      action: async () => {
        setConfirmActionLoading(true);
        try {
          const ok = await payoutApiCall("payout-lines/approve", [payout.id]);
          if (ok) {
            setPayouts((prev) =>
              prev.map((p) => (p.id === payout.id ? { ...p, status: "approved_unpaid" as const } : p))
            );
            await loadPayoutsFromApi(currentProjectId);
            toast({ title: "Approved", description: `${payout.freelancer_name}'s payout approved` });
          }
        } finally {
          setConfirmActionLoading(false);
        }
      },
    });
  };

  const requestDeny = (payout: PayoutEntry) => {
    setDenyTarget({ id: payout.id, name: payout.freelancer_name, amount: payout.amount });
    setDenyReason("");
  };

  const confirmDeny = async () => {
    if (!denyTarget || !denyReason.trim()) return;
    if (!currentProjectId) {
      toast({ title: "Denied", description: `${denyTarget.name}'s payout denied` });
      setDenyTarget(null);
      setDenyReason("");
      return;
    }
    setDenyLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(
        `${baseUrl}/projects/${currentProjectId}/economy/payout-lines/deny`,
        {
          method: "POST",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ payout_line_ids: [denyTarget.id] }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = (err as { message?: string })?.message ?? res.statusText;
        toast({ title: "Action failed", description: msg, variant: "destructive" });
        return;
      }
      setPayouts((prev) =>
        prev.map((p) => (p.id === denyTarget.id ? { ...p, status: "denied" as const } : p))
      );
      setDenyTarget(null);
      setDenyReason("");
      toast({ title: "Denied", description: `${denyTarget.name}'s payout denied` });
      await loadPayoutsFromApi(currentProjectId);
    } catch (e) {
      console.error("Deny payout error:", e);
      toast({ title: "Action failed", description: "Failed to deny payout", variant: "destructive" });
    } finally {
      setDenyLoading(false);
    }
  };

  const requestPay = (payout: PayoutEntry) => {
    setConfirmPaymentMethod("dots");
    setConfirmAction({
      title: "Confirm payment",
      description: `Pay ${formatCurrency(payout.amount)} to ${payout.freelancer_name}? This will initiate the transfer.`,
      isPayment: true,
      action: async (paymentMethod) => {
        setPayingPayoutId(payout.id);
        setConfirmActionLoading(true);
        try {
          const ok = await payoutApiCall("payout-lines/payout", [payout.id], { payment_method: paymentMethod ?? "dots" });
          if (ok) {
            setPayouts((prev) =>
              prev.map((p) => (p.id === payout.id ? { ...p, status: "link_sent" as const } : p))
            );
            await loadPayoutsFromApi(currentProjectId);
            toast({ title: "Link sent", description: `${payout.freelancer_name}'s payout link was sent; it will show as Paid once claimed.` });
          }
        } finally {
          setConfirmActionLoading(false);
          setPayingPayoutId(null);
        }
      },
    });
  };

  // Pending payouts: needs review, ready to pay, or link sent (awaiting claim)
  const pendingPayouts = useMemo(
    () => payouts.filter((p) => p.status === "pending_approval" || p.status === "approved_unpaid" || p.status === "link_sent"),
    [payouts]
  );

  const togglePayoutSelect = (id: string) => {
    setSelectedPayoutIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePayoutSelectAll = () => {
    if (selectedPayoutIds.size === pendingPayouts.length) {
      setSelectedPayoutIds(new Set());
    } else {
      setSelectedPayoutIds(new Set(pendingPayouts.map(p => p.id)));
    }
  };

  const selectedPayouts = pendingPayouts.filter(p => selectedPayoutIds.has(p.id));
  const selectedTotal = selectedPayouts.reduce((sum, p) => sum + p.amount, 0);

  const requestBulkApprove = () => {
    const approvePayouts = selectedPayouts.filter(p => p.status === "pending_approval");
    if (approvePayouts.length === 0) return;
    const total = approvePayouts.reduce((s, p) => s + p.amount, 0);
    const ids = approvePayouts.map(p => p.id);
    setConfirmAction({
      title: "Approve selected payouts",
      description: `Approve ${approvePayouts.length} payout${approvePayouts.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}?`,
      action: async () => {
        setConfirmActionLoading(true);
        try {
          const ok = await payoutApiCall("payout-lines/approve", ids);
          if (ok) {
            setPayouts((prev) =>
              prev.map((p) => (ids.includes(p.id) ? { ...p, status: "approved_unpaid" as const } : p))
            );
            await loadPayoutsFromApi(currentProjectId);
            setSelectedPayoutIds(new Set());
            toast({ title: `Approved ${approvePayouts.length} payout${approvePayouts.length > 1 ? "s" : ""}` });
          }
        } finally {
          setConfirmActionLoading(false);
        }
      },
    });
  };

  const requestBulkPay = () => {
    const payPayouts = selectedPayouts.filter(p => p.status === "approved_unpaid");
    if (payPayouts.length === 0) return;
    const total = payPayouts.reduce((s, p) => s + p.amount, 0);
    const ids = payPayouts.map(p => p.id);
    setConfirmAction({
      title: "Pay selected payouts",
      description: `Pay ${payPayouts.length} payout${payPayouts.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}? This will initiate all transfers.`,
      action: async () => {
        setConfirmActionLoading(true);
        try {
          const ok = await payoutApiCall("payout-lines/payout", ids);
          if (ok) {
            setPayouts((prev) =>
              prev.map((p) => (ids.includes(p.id) ? { ...p, status: "link_sent" as const } : p))
            );
            await loadPayoutsFromApi(currentProjectId);
            setSelectedPayoutIds(new Set());
            toast({ title: `Link sent`, description: `${payPayouts.length} payout link${payPayouts.length > 1 ? "s" : ""} sent; they will show as Paid once claimed.` });
          }
        } finally {
          setConfirmActionLoading(false);
        }
      },
    });
  };

  const handleAddPayout = async (data: PayoutFormData) => {
    if (!currentProjectId) {
      toast({ title: "Payout added", description: `${formatCurrency(Number(data.amount))} payout for ${data.name}` });
      setPayoutModalOpen(false);
      return;
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(
        `${baseUrl}/projects/${currentProjectId}/economy/payout-lines`,
        {
          method: "POST",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            freelancer_user_id: data.member_id,
            amount: Number(data.amount),
            reason: data.reason || undefined,
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = (err as { message?: string })?.message ?? res.statusText;
        toast({ title: "Failed to add payout", description: msg, variant: "destructive" });
        return;
      }
      toast({ title: "Payout added", description: `${formatCurrency(Number(data.amount))} payout for ${data.name}` });
      setPayoutModalOpen(false);
      await loadPayoutsFromApi(currentProjectId);
    } catch (e) {
      console.error("Add payout error:", e);
      toast({ title: "Failed to add payout", variant: "destructive" });
    }
  };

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

  const noEconomyAccess = Boolean(
    currentProjectId && !permissionsLoading && !can("page_economy"),
  );

  useEffect(() => {
    if (!noEconomyAccess) return;
    const target = getFirstAccessibleDashboardRoute(
      can as (key: PermissionKey) => boolean,
      currentProjectId,
    );
    if (target) {
      router.replace(target);
    }
  }, [noEconomyAccess, can, currentProjectId, router]);

  if (noEconomyAccess) {
    return null;
  }

  return (
    <PageLayout>
      <PageNavbar
        title="Economy"
        actions={
          <Link href="/dashboard/economy/wallet">
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs border-[#E4E7EB]">
              <Wallet className="h-3.5 w-3.5" />
              Wallet
            </Button>
          </Link>
        }
      />
      <PageContent>
        <div className="flex flex-col min-h-full gap-6">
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

          {/* Payouts + Income + Expenses — 3-column layout */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1">
            {/* Payouts — Left column (2/5 width) */}
            {loading || permissionsLoading ? (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 animate-pulse">
                <div className="h-5 w-24 bg-gray-200 rounded mb-4" />
                <div className="space-y-3">
                  <div className="h-12 bg-gray-100 rounded-lg" />
                  <div className="h-12 bg-gray-100 rounded-lg" />
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100">
                  <h3 className="text-sm font-semibold flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                      <HandCoins size={14} className="text-muted-foreground" />
                    </div>
                    Payouts
                    {pendingPayouts.length > 0 && (
                      <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full min-w-[20px] text-center">
                        {pendingPayouts.length}
                      </span>
                    )}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <Button variant="ghost" size="sm" className="h-7 text-xs rounded-lg gap-1" asChild>
                      <Link href="/dashboard/payouts">
                        View All
                        <ChevronRight className="h-3 w-3" />
                      </Link>
                    </Button>
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => setPayoutModalOpen(true)}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  </div>
                </div>
                <div className="flex-1 overflow-hidden">
                  {payoutsLoading ? (
                    <div className="px-5 py-10 flex items-center justify-center">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : pendingPayouts.length === 0 ? (
                    <div className="px-5 py-10 text-center">
                      <div className="h-10 w-10 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-2">
                        <HandCoins className="h-5 w-5 text-green-500" />
                      </div>
                      <p className="text-xs font-medium text-gray-900">All caught up</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">No pending payouts</p>
                    </div>
                  ) : (
                    <div className="overflow-y-auto max-h-[380px] divide-y divide-gray-100">
                      {pendingPayouts.map((payout) => (
                        <div
                          key={payout.id}
                          className="px-4 py-2.5 hover:bg-gray-50/50 transition-colors cursor-pointer flex items-center gap-3"
                          onClick={() => setSelectedPayout(payout)}
                        >
                          <div className="h-7 w-7 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-[10px] font-semibold text-gray-600">
                            {payout.freelancer_name.split(" ").map(n => n[0]).join("")}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-gray-900 truncate">{payout.freelancer_name}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs font-semibold text-gray-900 tabular-nums">{formatCurrency(payout.amount)}</span>
                              {payout.status === "pending_approval" && (
                                <span className="text-[10px] font-medium text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">Needs review</span>
                              )}
                              {payout.status === "approved_unpaid" && (
                                <span className="text-[10px] font-medium text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">Ready to pay</span>
                              )}
                              {payout.status === "link_sent" && (
                                <span className="text-[10px] font-medium text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded">Pending</span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            {payout.status === "pending_approval" && (
                              <>
                                <button
                                  className="h-6 px-2.5 rounded text-[11px] font-medium text-amber-700 bg-amber-100 hover:bg-amber-200 transition-colors"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    requestApprove(payout);
                                  }}
                                >
                                  Approve
                                </button>
                                <button
                                  className="h-6 px-2 rounded text-[11px] font-medium text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    requestDeny(payout);
                                  }}
                                >
                                  Deny
                                </button>
                              </>
                            )}
                            {payout.status === "approved_unpaid" && (
                              <button
                                className="h-6 px-2.5 rounded text-[11px] font-medium text-blue-700 bg-blue-100 hover:bg-blue-200 transition-colors flex items-center justify-center gap-1.5 min-w-[72px] disabled:opacity-70"
                                disabled={payingPayoutId === payout.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  requestPay(payout);
                                }}
                              >
                                {payingPayoutId === payout.id ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                                    Pay Now
                                  </>
                                ) : (
                                  "Pay Now"
                                )}
                              </button>
                            )}
                            {payout.status === "link_sent" && (
                              <span className="text-[11px] text-muted-foreground">Awaiting claim</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Income — Middle column (1.5/5 width) */}
            {loading || permissionsLoading ? (
              <EconomyIncomeSkeleton />
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100">
                  <h3 className="text-sm font-semibold flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                      <Wallet size={14} className="text-muted-foreground" />
                    </div>
                    Income
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs rounded-lg gap-1"
                      onClick={() => router.push("/dashboard/income")}
                    >
                      View All
                      <ChevronRight className="h-3 w-3" />
                    </Button>
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => { setSelectedIncome(null); setIncomeModalOpen(true); }}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto px-3 py-2">
                  {income.length === 0 ? (
                    <div className="text-center py-8">
                      <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-2">
                        <Wallet size={16} className="text-muted-foreground" />
                      </div>
                      <p className="text-xs font-medium text-foreground mb-0.5">No income yet</p>
                      <p className="text-[11px] text-muted-foreground">Add your first income</p>
                    </div>
                  ) : (
                    <div>
                      {income.slice(0, 8).map((item) => {
                        const category = incomeCategories.find((c) => c.id === item.category_id);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between py-2.5 px-3 rounded-lg hover:bg-gray-50 group transition-all cursor-pointer"
                            onClick={() => { setSelectedIncome(item); setIncomeModalOpen(true); }}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium truncate">{item.name}</span>
                                {category && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-full font-medium bg-gray-100 text-muted-foreground hidden xl:inline-block">
                                    {category.name}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-muted-foreground">{formatDate(item.date)}</span>
                            </div>
                            <span className="text-xs font-semibold text-foreground">{formatCurrency(item.amount)}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Expenses — Right column (1.5/5 width) */}
            {loading || permissionsLoading ? (
              <EconomyExpensesSkeleton />
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100">
                  <h3 className="text-sm font-semibold flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                      <CreditCard size={14} className="text-muted-foreground" />
                    </div>
                    Expenses
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs rounded-lg gap-1"
                      onClick={() => router.push("/dashboard/expenses")}
                    >
                      View All
                      <ChevronRight className="h-3 w-3" />
                    </Button>
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => { setSelectedExpense(null); setExpenseModalOpen(true); }}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto px-3 py-2">
                  {expenses.length === 0 ? (
                    <div className="text-center py-8">
                      <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-2">
                        <CreditCard size={16} className="text-muted-foreground" />
                      </div>
                      <p className="text-xs font-medium text-foreground mb-0.5">No expenses yet</p>
                      <p className="text-[11px] text-muted-foreground">Add your first expense</p>
                    </div>
                  ) : (
                    <div>
                      {expenses.slice(0, 8).map((item) => {
                        const category = expenseCategories.find((c) => c.id === item.category_id);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between py-2.5 px-3 rounded-lg hover:bg-gray-50 group transition-all cursor-pointer"
                            onClick={() => { setSelectedExpense(item); setExpenseModalOpen(true); }}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium truncate">{item.name}</span>
                                {category && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-full font-medium bg-gray-100 text-muted-foreground hidden xl:inline-block">
                                    {category.name}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-muted-foreground">{formatDate(item.date)}</span>
                            </div>
                            <span className="text-xs font-semibold text-foreground">{formatCurrency(item.amount)}</span>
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

        <AddPayoutModal
          isOpen={payoutModalOpen}
          onClose={() => setPayoutModalOpen(false)}
          onSubmit={handleAddPayout}
          projectId={currentProjectId}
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

        {/* Payout Quick Action Modal */}
        <Dialog open={!!selectedPayout} onOpenChange={(open) => { if (!open) setSelectedPayout(null); }}>
          <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogTitle className="sr-only">Payout Details</DialogTitle>
            <DialogDescription className="sr-only">Quick action for this payout.</DialogDescription>

            {selectedPayout && (
              <>
                {/* Header */}
                <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
                  <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-xs font-semibold text-gray-600">
                    {selectedPayout.freelancer_name.split(" ").map(n => n[0]).join("")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-base font-semibold text-gray-900">{selectedPayout.freelancer_name}</h2>
                    <p className="text-sm text-gray-500 truncate">{selectedPayout.video_title}</p>
                  </div>
                  {selectedPayout.status === "pending_approval" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-700 flex-shrink-0">
                      Needs review
                    </span>
                  )}
                  {selectedPayout.status === "approved_unpaid" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-100 text-blue-700 flex-shrink-0">
                      Ready to pay
                    </span>
                  )}
                  {selectedPayout.status === "link_sent" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-700 flex-shrink-0">
                      Pending
                    </span>
                  )}
                </div>

                {/* Content */}
                <div className="px-5 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Amount</p>
                      <p className="text-xl font-bold text-gray-900">{formatCurrency(selectedPayout.amount)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Date</p>
                      <p className="text-sm font-medium text-gray-900">
                        {new Date(selectedPayout.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Email</p>
                      <p className="text-sm text-gray-900">{selectedPayout.freelancer_email}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Description</p>
                      <p className="text-sm text-gray-400 italic">None</p>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                {(selectedPayout.status === "pending_approval" || selectedPayout.status === "approved_unpaid" || selectedPayout.status === "link_sent") && (
                  <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
                    {selectedPayout.status === "pending_approval" && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-gray-500 border border-gray-200 hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                          onClick={() => {
                            const p = selectedPayout;
                            setSelectedPayout(null);
                            requestDeny(p);
                          }}
                        >
                          Deny
                        </Button>
                        <Button
                          size="sm"
                          className="bg-amber-100 text-amber-700 hover:bg-amber-200 shadow-none"
                          onClick={() => {
                            const p = selectedPayout;
                            setSelectedPayout(null);
                            requestApprove(p);
                          }}
                        >
                          Approve Payout
                        </Button>
                      </>
                    )}
                    {selectedPayout.status === "approved_unpaid" && (
                      <Button
                        size="sm"
                        className="bg-gray-900 text-white hover:bg-gray-800 shadow-none"
                        onClick={() => {
                          const p = selectedPayout;
                          setSelectedPayout(null);
                          requestPay(p);
                        }}
                      >
                        Pay Now
                      </Button>
                    )}
                    {selectedPayout.status === "link_sent" && (
                      <p className="text-xs text-muted-foreground">Link sent; payout will show as Paid once the recipient claims it.</p>
                    )}
                  </div>
                )}
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* Confirmation Dialog */}
        <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirmAction?.title}</AlertDialogTitle>
              <AlertDialogDescription>{confirmAction?.description}</AlertDialogDescription>
            </AlertDialogHeader>
            {confirmAction?.isPayment && (
              <div className="py-2">
                <Label className="text-sm font-medium text-gray-700">Payment method</Label>
                <RadioGroup
                  value={confirmPaymentMethod}
                  onValueChange={(v) => setConfirmPaymentMethod(v as "wallet" | "dots")}
                  className="grid grid-cols-2 gap-3 pt-2"
                >
                  <Label
                    htmlFor="economy-payment-wallet"
                    className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 cursor-pointer hover:bg-gray-50 has-[:checked]:border-gray-900 has-[:checked]:ring-1 has-[:checked]:ring-gray-900"
                  >
                    <RadioGroupItem value="wallet" id="economy-payment-wallet" />
                    <Wallet className="h-4 w-4 text-gray-600" />
                    <span>Wallet</span>
                  </Label>
                  <Label
                    htmlFor="economy-payment-dots"
                    className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 cursor-pointer hover:bg-gray-50 has-[:checked]:border-gray-900 has-[:checked]:ring-1 has-[:checked]:ring-gray-900"
                  >
                    <RadioGroupItem value="dots" id="economy-payment-dots" />
                    <span>Bank transfer</span>
                  </Label>
                </RadioGroup>
              </div>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-gray-900 hover:bg-gray-800 text-white flex items-center gap-2"
                disabled={confirmActionLoading}
                onClick={async () => {
                  const action = confirmAction?.action;
                  if (!action) return;
                  await Promise.resolve(action(confirmAction?.isPayment ? confirmPaymentMethod : undefined));
                  setConfirmAction(null);
                }}
              >
                {confirmActionLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Confirm
                  </>
                ) : (
                  "Confirm"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Deny Dialog with Reason */}
        <Dialog open={!!denyTarget} onOpenChange={(open) => { if (!open) { setDenyTarget(null); setDenyReason(""); } }}>
          <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogTitle className="sr-only">Deny Payout</DialogTitle>
            <DialogDescription className="sr-only">Deny a payout and provide a reason.</DialogDescription>

            {/* Header */}
            <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-gray-900">Deny Payout</h2>
                <p className="text-sm text-gray-500">
                  {denyTarget ? `${formatCurrency(denyTarget.amount)} for ${denyTarget.name}` : ""}
                </p>
              </div>
            </div>

            {/* Content */}
            <div className="px-5 py-4 space-y-4">
              <p className="text-sm text-gray-500">
                This payout will be denied and the freelancer will be notified. This action cannot be undone.
              </p>

              <div>
                <label htmlFor="economy-deny-reason" className="text-xs font-medium text-gray-500 mb-1.5 block">
                  Reason
                </label>
                <textarea
                  id="economy-deny-reason"
                  value={denyReason}
                  onChange={(e) => setDenyReason(e.target.value)}
                  placeholder="Let them know why this was denied..."
                  rows={3}
                  autoFocus
                  className="w-full rounded-lg border border-[#E4E7EB] bg-white px-3.5 py-2.5 text-sm shadow-sm placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => { setDenyTarget(null); setDenyReason(""); }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-red-600 hover:bg-red-700 text-white flex items-center gap-2"
                onClick={confirmDeny}
                disabled={!denyReason.trim() || denyLoading}
              >
                {denyLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Deny Payout
                  </>
                ) : (
                  "Deny Payout"
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageContent>
    </PageLayout>
  );
}