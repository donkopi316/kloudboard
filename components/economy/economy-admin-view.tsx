"use client";

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  Plus,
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
  Share2,
  ChevronRight,
  CheckCircle2,
  X,
  HandCoins,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  TITLE_PAYMENT_FAILED,
  TITLE_APPROVE_PAYOUT_FAILED,
  TITLE_APPROVE_PAYOUTS_FAILED,
  TITLE_DENY_FAILED,
  TITLE_SIGN_IN,
  MSG_SIGN_IN_PAYOUT,
  describePayoutFailure,
} from "@/lib/payout-errors";
import {
  clipboardWritePngAndHtmlPromise,
  dataUrlToPlainPngBlob,
  htmlClipboardBlobForPngDataUrl,
} from "@/lib/utils/clipboard-image";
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
import {
  TimeFilterSelect,
  getDateRange,
  type TimeFilter,
} from "@/components/economy/time-filter-select";
import { AddPayoutModal, type PayoutFormData } from "@/components/economy/add-payout-modal";
import { useAuth } from "@/contexts/auth-context";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { apiFetch, getBackendUrl } from "@/lib/api-client";
import {
  getEconomyCacheKey,
  getCachedEconomyData,
  setCachedEconomyData,
} from "@/lib/economy/cache";
import { fetchPlatformIncomeFromSocialStats } from "@/lib/economy/platform-income-from-social";
import {
  expandRecurring,
  calendarMonthKey,
  formatCalendarDateShort,
  calendarMonthLongLabel,
} from "@/lib/economy/recurring";
import { SOCIAL_CHANNEL_STATS_UPDATED_EVENT } from "@/lib/social/stats-events";
import { PayMethodModal } from "@/components/economy/pay-method-modal";
import { LinkAppAchModal } from "@/components/economy/link-app-ach-modal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { computeWalletSummary } from "@/lib/mock-data/wallet";
import type { WalletTransaction } from "@/lib/types/wallet.types";
import { SiYoutube, SiInstagram, SiTiktok, SiFacebook, SiX } from "react-icons/si";
import type { PermissionKey } from "@/lib/permissions/types";

const PLATFORM_ICON_MAP: Record<string, React.ReactNode> = {
  youtube: <SiYoutube className="h-3 w-3 text-red-600" />,
  instagram: <SiInstagram className="h-3 w-3 text-pink-600" />,
  tiktok: <SiTiktok className="h-3 w-3" />,
  facebook: <SiFacebook className="h-3 w-3 text-blue-600" />,
  twitter: <SiX className="h-3 w-3" />,
};

/** Rows shown in Income / Expenses economy cards; full lists are on the dedicated pages. */
const ECONOMY_INCOME_EXPENSE_PREVIEW_ROWS = 6;

interface Income {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  project_id: string;
  _platform?: string;
  recurring_interval?: string;
  recurring_start_date?: string;
  recurring_cancelled_at?: string;
}

interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  project_id: string;
  recurring_interval?: string;
  recurring_start_date?: string;
  recurring_cancelled_at?: string;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
}

interface PayoutEntry {
  id: string;
  freelancer_user_id?: string;
  freelancer_name: string;
  freelancer_email: string;
  avatar_url?: string;
  video_title: string;
  amount: number;
  status:
  | "pending_approval"
  | "approved_unpaid"
  | "pending_payout"
  | "link_sent"
  | "paid"
  | "denied";
  created_at: string;
}


interface EconomyAdminViewProps {
  projectId: string;
  can: (key: PermissionKey) => boolean;
  /** From /economy?projectId=&payoutLineId= — scroll and emphasize the pending payout row */
  highlightPayoutLineId?: string;
}

export function EconomyAdminView({ projectId, can, highlightPayoutLineId }: EconomyAdminViewProps) {
  const [income, setIncome] = useState<Income[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<Category[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [selectedIncome, setSelectedIncome] = useState<Income | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [platformIncome, setPlatformIncome] = useState<Income[]>([]);
  const [chartType, setChartType] = useState<"area" | "bar">("area");
  const [chartTimeFilter, setChartTimeFilter] = useState<TimeFilter>("all_time");
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareOptions, setShareOptions] = useState({
    chart: true,
    totalIncome: true,
    totalExpenses: true,
    netProfit: true,
    profitMargin: true,
  });
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [selectedPayout, setSelectedPayout] = useState<PayoutEntry | null>(null);
  const [payoutDetailTab, setPayoutDetailTab] = useState<"details" | "history">("details");
  const [freelancerHistory, setFreelancerHistory] = useState<PayoutEntry[]>([]);
  const [freelancerHistoryLoading, setFreelancerHistoryLoading] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [captureMode, setCaptureMode] = useState<'copy' | 'download' | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    action: () => void | Promise<void>;
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [denyTarget, setDenyTarget] = useState<{
    id: string;
    name: string;
    amount: number;
    context?: "deny" | "cancel";
  } | null>(null);
  const [denyReason, setDenyReason] = useState("");
  const [denyingPayout, setDenyingPayout] = useState(false);
  const [selectedPayoutIds, setSelectedPayoutIds] = useState<Set<string>>(new Set());
  const [pendingPayouts, setPendingPayouts] = useState<PayoutEntry[]>([]);
  const [payMethodTarget, setPayMethodTarget] = useState<{ id: string; name: string; amount: number } | null>(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [linkAppAchOpen, setLinkAppAchOpen] = useState(false);
  const [payoutProjectMode, setPayoutProjectMode] = useState<"immediate" | "accrual">("accrual");
  const [payoutModeSaving, setPayoutModeSaving] = useState(false);

  // Refs for screenshot capture
  const captureRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  // Dynamic max items based on actual content area height
  const cardsGridRef = useRef<HTMLDivElement>(null);
  const payoutsContentRef = useRef<HTMLDivElement>(null);
  const [maxPayoutItems, setMaxPayoutItems] = useState(6);
  const maxPayoutItemsRef = useRef(maxPayoutItems);
  maxPayoutItemsRef.current = maxPayoutItems;
  const loadingProjectIdRef = useRef<string | null>(null);
  const freelancerHistoryRequestIdRef = useRef<string | null>(null);
  const pendingPayoutsLoadGenRef = useRef(0);

  // Deep link: scroll pending payout list to the highlighted row once data is present
  useEffect(() => {
    const id = highlightPayoutLineId?.trim();
    if (!id || pendingPayouts.length === 0) return;
    if (!pendingPayouts.some((p) => p.id === id)) return;
    const t = window.setTimeout(() => {
      const escaped =
        typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id.replace(/"/g, '\\"');
      document
        .querySelector(`[data-admin-payout-line-id="${escaped}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 100);
    return () => window.clearTimeout(t);
  }, [highlightPayoutLineId, pendingPayouts]);

  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { user: authUser } = useAuth();

  const loadData = useCallback(
    async (
      pid: string
    ): Promise<{
      income: Income[];
      expenses: Expense[];
      incomeCategories: Category[];
      expenseCategories: Category[];
      platformIncome: Income[];
    }> => {
      const twelveMonthsAgo = new Date();
      twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
      const dateFilter = twelveMonthsAgo.toISOString().split("T")[0];

      const [incomeRes, expensesRes, incomeCatRes, expenseCatRes, socialIncome] =
        await Promise.all([
          supabase
            .from("income")
            .select("*")
            .eq("project_id", pid)
            .order("date", { ascending: false }),
          supabase
            .from("expenses")
            .select("*")
            .eq("project_id", pid)
            .gte("date", dateFilter)
            .order("date", { ascending: false }),
          supabase.from("categories").select("*").eq("type", "income"),
          supabase.from("categories").select("*").eq("type", "expense"),
          fetchPlatformIncomeFromSocialStats(supabase, pid),
        ]);

      const income = incomeRes.data || [];
      const expenses = expensesRes.data || [];
      const incomeCategories = incomeCatRes.data || [];
      const expenseCategories = expenseCatRes.data || [];
      setIncome(income);
      setExpenses(expenses);
      setIncomeCategories(incomeCategories);
      setExpenseCategories(expenseCategories);
      setPlatformIncome(socialIncome);

      return {
        income,
        expenses,
        incomeCategories,
        expenseCategories,
        platformIncome: socialIncome,
      };
    },
    [supabase]
  );

  const loadPendingPayouts = useCallback(async (): Promise<PayoutEntry[]> => {
    if (!projectId) return [];
    const gen = ++pendingPayoutsLoadGenRef.current;
    try {
      const limit = maxPayoutItemsRef.current;
      const res = await apiFetch(
        `/api/projects/${projectId}/economy/payout-lines?status=pending_approval,approved_unpaid,pending_payout,link_sent&limit=${limit}`,
        { credentials: "include" },
      );
      if (!res.ok) {
        console.error("Error loading pending payouts:", res.status, res.statusText);
        if (pendingPayoutsLoadGenRef.current === gen) {
          toast({
            title: "Couldn't refresh payouts",
            description: "Showing last loaded data. Try again in a moment.",
            variant: "destructive",
          });
        }
        return [];
      }
      const data = await res.json();
      const payouts = data.payout_lines || [];
      if (pendingPayoutsLoadGenRef.current === gen) {
        setPendingPayouts(payouts);
      }
      return payouts;
    } catch (err) {
      console.error("Error loading pending payouts:", err);
      if (pendingPayoutsLoadGenRef.current === gen) {
        toast({
          title: "Couldn't refresh payouts",
          description: "Showing last loaded data. Try again in a moment.",
          variant: "destructive",
        });
      }
      return [];
    }
  }, [projectId, toast]);

  const markFundingPendingForPay = useCallback(async () => {
    if (!payMethodTarget || !projectId) return;
    const { data: sessionResult } = await supabase.auth.getSession();
    const token = sessionResult.session?.access_token;
    if (!token) {
      throw new Error("You must be signed in to continue.");
    }
    const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
    const res = await fetch(
      `${baseUrl}/projects/${projectId}/economy/payout-lines/mark-funding-pending`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ payout_line_ids: [payMethodTarget.id] }),
      },
    );
    if (!res.ok) {
      let description = "Could not update payout status.";
      try {
        const errBody = await res.json();
        description = errBody?.message ?? errBody?.error ?? description;
      } catch {
        // ignore
      }
      throw new Error(description);
    }
    await loadPendingPayouts();
  }, [payMethodTarget, projectId, supabase, loadPendingPayouts]);

  const loadFreelancerHistory = useCallback(
    async (freelancerUserId: string | null | undefined, requestPayoutId: string) => {
      if (!projectId) return;

      // Guard against out-of-order responses when user clicks multiple payouts quickly.
      if (freelancerHistoryRequestIdRef.current !== requestPayoutId) return;

      if (!freelancerUserId) {
        setFreelancerHistory([]);
        setFreelancerHistoryLoading(false);
        return;
      }

      setFreelancerHistoryLoading(true);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token) {
          setFreelancerHistory([]);
          return;
        }

        const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
        const res = await fetch(
          `${baseUrl}/projects/${projectId}/economy/payout-lines?status=paid,denied&freelancer_user_id=${encodeURIComponent(
            freelancerUserId,
          )}&limit=10`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            credentials: "include",
          },
        );

        if (!res.ok) {
          setFreelancerHistory([]);
          return;
        }

        const data = await res.json().catch(() => ({}));
        const payouts = (data?.payout_lines ?? []) as PayoutEntry[];

        const sorted = Array.isArray(payouts)
          ? [...payouts].sort(
            (a, b) =>
              new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
          )
          : [];

        if (freelancerHistoryRequestIdRef.current === requestPayoutId) {
          setFreelancerHistory(sorted);
        }
      } catch (err) {
        console.error("[EconomyAdminView] loadFreelancerHistory error:", err);
        if (freelancerHistoryRequestIdRef.current === requestPayoutId) {
          setFreelancerHistory([]);
        }
      } finally {
        if (freelancerHistoryRequestIdRef.current === requestPayoutId) {
          setFreelancerHistoryLoading(false);
        }
      }
    },
    [projectId, supabase],
  );

  const loadPayoutProjectMode = useCallback(async () => {
    if (!projectId) return;
    try {
      const res = await apiFetch(`/api/projects/${projectId}/economy/overview`, {
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      const mode = json?.payout_mode === "immediate" ? "immediate" : "accrual";
      setPayoutProjectMode(mode);
    } catch {
      setPayoutProjectMode("accrual");
    }
  }, [projectId]);

  const loadWalletBalance = useCallback(async (): Promise<number> => {
    try {
      const cacheBust = `?t=${Date.now()}`;
      const res = await apiFetch(`/api/wallet/transactions${cacheBust}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWalletBalance(0);
        return 0;
      }
      const list = Array.isArray(json.transactions) ? json.transactions : [];
      const txs: WalletTransaction[] = list.map(
        (t: {
          id: string;
          type: string;
          amount: number;
          description: string;
          date: string;
          status?: string;
        }) => ({
          id: t.id,
          type: (t.type === "withdrawal"
            ? "withdrawal"
            : t.type === "payout"
              ? "payout"
              : "deposit") as WalletTransaction["type"],
          amount: t.amount,
          description: t.description,
          date: t.date,
          balance_after: 0,
          status: t.status,
        })
      );
      const summary = computeWalletSummary(txs);
      setWalletBalance(summary.balance);
      return summary.balance;
    } catch {
      setWalletBalance(0);
      return 0;
    }
  }, []);

  useEffect(() => {
    if (!projectId) return;
    const cacheKey = getEconomyCacheKey({ projectId, view: "admin" });
    // Cache blob includes pendingPayouts from current maxPayoutItems; restored snapshot may differ in length until refetch completes.
    type AdminCacheBlob = {
      income: Income[];
      expenses: Expense[];
      incomeCategories: Category[];
      expenseCategories: Category[];
      platformIncome: Income[];
      pendingPayouts: PayoutEntry[];
      walletBalance: number;
    };
    const cached = getCachedEconomyData<AdminCacheBlob>(cacheKey);
    if (cached) {
      setIncome(cached.income ?? []);
      setExpenses(cached.expenses ?? []);
      setIncomeCategories(cached.incomeCategories ?? []);
      setExpenseCategories(cached.expenseCategories ?? []);
      setPlatformIncome(cached.platformIncome ?? []);
      setPendingPayouts(cached.pendingPayouts ?? []);
      setWalletBalance(cached.walletBalance ?? 0);
      setLoading(false);
      return;
    }
    if (loadingProjectIdRef.current === projectId) return;
    loadingProjectIdRef.current = projectId;
    Promise.all([
      loadData(projectId),
      loadPendingPayouts(),
      loadWalletBalance(),
      loadPayoutProjectMode(),
    ])
      .then(([data, pendingPayouts, walletBalance]) =>
        setCachedEconomyData(cacheKey, { ...data, pendingPayouts, walletBalance })
      )
      .finally(() => {
        loadingProjectIdRef.current = null;
        setLoading(false);
      });
  }, [projectId, loadData, loadPendingPayouts, loadWalletBalance, loadPayoutProjectMode]);

  useEffect(() => {
    if (!projectId) return;
    const onSocialStatsUpdated = () => {
      const cacheKey = getEconomyCacheKey({ projectId, view: "admin" });
      void Promise.all([loadData(projectId), loadPendingPayouts(), loadWalletBalance()]).then(
        ([data, pendingPayouts, walletBalance]) => {
          setCachedEconomyData(cacheKey, { ...data, pendingPayouts, walletBalance });
        }
      );
    };
    window.addEventListener(SOCIAL_CHANNEL_STATS_UPDATED_EVENT, onSocialStatsUpdated);
    return () => window.removeEventListener(SOCIAL_CHANNEL_STATS_UPDATED_EVENT, onSocialStatsUpdated);
  }, [projectId, loadData, loadPendingPayouts, loadWalletBalance]);

  // Refresh wallet balance when opening Pay Method modal so Wallet option reflects current balance
  useEffect(() => {
    if (payMethodTarget) loadWalletBalance();
  }, [payMethodTarget, loadWalletBalance]);

  useEffect(() => {
    if (!selectedPayout) {
      freelancerHistoryRequestIdRef.current = null;
      setFreelancerHistory([]);
      setFreelancerHistoryLoading(false);
      setPayoutDetailTab("details");
      return;
    }

    freelancerHistoryRequestIdRef.current = selectedPayout.id;
    void loadFreelancerHistory(selectedPayout.freelancer_user_id, selectedPayout.id);
  }, [selectedPayout, loadFreelancerHistory]);

  // Cap pending payout fetch size from the payouts card content area (viewport-bounded)
  useEffect(() => {
    const calculate = () => {
      const PAYOUT_ITEM_H = 44;

      /** Card body can grow with content; cap fetch limits to viewport so API stays bounded */
      const capH = (h: number) =>
        typeof window !== "undefined" ? Math.min(h, window.innerHeight * 0.55) : Math.min(h, 520);
      if (payoutsContentRef.current) {
        const h = capH(payoutsContentRef.current.clientHeight);
        setMaxPayoutItems(Math.max(1, Math.min(40, Math.floor(h / PAYOUT_ITEM_H))));
      }
    };

    if (!loading) {
      requestAnimationFrame(() => requestAnimationFrame(calculate));
    }

    window.addEventListener("resize", calculate);
    return () => window.removeEventListener("resize", calculate);
  }, [loading]);

  // Combine manual income with social platform revenue
  const allIncome = useMemo(() =>
    [...income, ...platformIncome].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [income, platformIncome]
  );

  const previewIncome = useMemo(
    () => allIncome.slice(0, ECONOMY_INCOME_EXPENSE_PREVIEW_ROWS),
    [allIncome],
  );
  const previewExpenses = useMemo(
    () => expenses.slice(0, ECONOMY_INCOME_EXPENSE_PREVIEW_ROWS),
    [expenses],
  );

  /** One row per occurrence through end of current month (matches income/expenses pages). */
  const expandedIncomeForChart = useMemo(
    () => expandRecurring([...income, ...platformIncome]),
    [income, platformIncome],
  );
  const expandedExpensesForChart = useMemo(() => expandRecurring(expenses), [expenses]);

  const chartFilteredIncome = useMemo(() => {
    const { start, end } = getDateRange(chartTimeFilter);
    return expandedIncomeForChart.filter(
      (i) => new Date(i.date) >= start && new Date(i.date) <= end,
    );
  }, [expandedIncomeForChart, chartTimeFilter]);

  const chartFilteredExpenses = useMemo(() => {
    const { start, end } = getDateRange(chartTimeFilter);
    return expandedExpensesForChart.filter(
      (e) => new Date(e.date) >= start && new Date(e.date) <= end,
    );
  }, [expandedExpensesForChart, chartTimeFilter]);

  // Calculations (recurring items count once per scheduled occurrence, not only the template row)
  const totalIncome = useMemo(
    () => expandedIncomeForChart.reduce((sum, i) => sum + Number(i.amount), 0),
    [expandedIncomeForChart],
  );
  const totalExpenses = useMemo(
    () => expandedExpensesForChart.reduce((sum, e) => sum + Number(e.amount), 0),
    [expandedExpensesForChart],
  );
  const netProfit = totalIncome - totalExpenses;
  const profitMargin = totalIncome > 0 ? Math.round((netProfit / totalIncome) * 100) : 0;

  // Transaction counts
  const transactionCount = allIncome.length + expenses.length;
  const recurringCount = allIncome.filter(i => i.is_recurring).length + expenses.filter(e => e.is_recurring).length;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(Number(amount));
  };

  const formatCompact = (value: number): string => {
    const abs = Math.abs(value);
    const sign = value < 0 ? "-" : "";
    if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(1)}B`;
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
    return `${sign}$${abs.toFixed(0)}`;
  };

  const captureAnalyticsToPngDataUrl = useCallback(async (): Promise<string> => {
    if (!captureRef.current) {
      throw new Error("Capture target missing");
    }

    const fmtUsd = (amount: number) =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(Number(amount));

    const chartIncluded = shareOptions.chart && chartRef.current;
    const chartEl = chartIncluded ? chartRef.current! : null;
    const chartW = chartEl ? Math.max(chartEl.offsetWidth, chartEl.scrollWidth) : 0;
    const exportWidthPx = chartIncluded ? Math.max(800, chartW) : 800;

    const container = document.createElement("div");
    container.style.padding = "24px";
    container.style.backgroundColor = "#f4f4f5";
    container.style.width = `${exportWidthPx}px`;
    container.style.boxSizing = "border-box";

    if (
      shareOptions.totalIncome ||
      shareOptions.totalExpenses ||
      shareOptions.netProfit ||
      shareOptions.profitMargin
    ) {
      const statsContainer = document.createElement("div");
      statsContainer.style.display = "grid";
      statsContainer.style.gridTemplateColumns = "repeat(4, 1fr)";
      statsContainer.style.gap = "16px";
      statsContainer.style.marginBottom = "16px";

      const stats = [
        { key: "totalIncome" as const, label: "Total Income", value: fmtUsd(totalIncome) },
        { key: "totalExpenses" as const, label: "Total Expenses", value: fmtUsd(totalExpenses) },
        { key: "netProfit" as const, label: "Net Profit", value: fmtUsd(netProfit) },
        { key: "profitMargin" as const, label: "Profit Margin", value: `${profitMargin}%` },
      ];

      stats.forEach((stat) => {
        if (shareOptions[stat.key]) {
          const card = document.createElement("div");
          card.style.backgroundColor = "white";
          card.style.borderRadius = "16px";
          card.style.padding = "24px";
          card.style.boxShadow = "0 1px 2px rgba(0,0,0,0.05)";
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
      chartClone.style.backgroundColor = "white";
      chartClone.style.borderRadius = "16px";
      chartClone.style.overflow = "hidden";
      chartClone.style.width = "100%";
      chartClone.style.maxWidth = "100%";
      container.appendChild(chartClone);
    }

    document.body.appendChild(container);

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

    const { toPng } = await import("html-to-image");
    const dataUrl = await toPng(container, {
      quality: 1,
      pixelRatio: 2,
      backgroundColor: "#f4f4f5",
    });

    document.body.removeChild(container);
    return dataUrl;
  }, [shareOptions, totalIncome, totalExpenses, netProfit, profitMargin]);

  const captureAnalyticsDownload = async () => {
    if (!captureRef.current) return;
    setIsCapturing(true);
    setCaptureMode("download");
    try {
      const dataUrl = await captureAnalyticsToPngDataUrl();
      const link = document.createElement("a");
      link.download = `analytics-${new Date().toISOString().split("T")[0]}.png`;
      link.href = dataUrl;
      link.click();
      toast({ title: "Downloaded!", description: "Analytics image saved" });
      setShareModalOpen(false);
      setShowCustomize(false);
    } catch (error) {
      console.error("Screenshot error:", error);
      toast({
        title: "Error",
        description: "Failed to capture screenshot",
        variant: "destructive",
      });
    } finally {
      setIsCapturing(false);
      setCaptureMode(null);
    }
  };

  /**
   * Single click: call clipboard.write in the same synchronous turn as the click with Promise-based
   * ClipboardItem entries (keeps transient user activation). PNG is canvas-re-encoded; HTML helps Office apps.
   */
  const captureAnalyticsCopy = () => {
    if (!captureRef.current) return;
    setIsCapturing(true);
    setCaptureMode("copy");
    window.focus();

    const dataUrlPromise = captureAnalyticsToPngDataUrl();
    const pngBlobPromise = dataUrlPromise.then((dataUrl) => dataUrlToPlainPngBlob(dataUrl));
    const htmlBlobPromise = dataUrlPromise.then((dataUrl) =>
      htmlClipboardBlobForPngDataUrl(dataUrl),
    );

    let writePromise: Promise<void>;
    try {
      writePromise = clipboardWritePngAndHtmlPromise(pngBlobPromise, htmlBlobPromise);
    } catch (syncErr) {
      console.error("Clipboard setup failed:", syncErr);
      setIsCapturing(false);
      setCaptureMode(null);
      toast({
        title: "Could not copy image",
        description:
          "Your browser may not support copying images this way. Use Download to save the PNG.",
        variant: "destructive",
      });
      return;
    }

    writePromise
      .then(() => {
        toast({
          title: "Copied!",
          description: "Analytics image copied — paste with Ctrl+V (try Download if OneNote is empty).",
        });
        setShareModalOpen(false);
        setShowCustomize(false);
      })
      .catch((clipErr) => {
        console.error("Clipboard copy failed:", clipErr);
        toast({
          title: "Could not copy image",
          description:
            "Allow clipboard access when your browser asks, or use Download to save the PNG.",
          variant: "destructive",
        });
      })
      .finally(() => {
        setIsCapturing(false);
        setCaptureMode(null);
      });
  };

  const formatDate = formatCalendarDateShort;

  // Payout confirmation helpers
  const requestApprove = (payout: PayoutEntry) => {
    setConfirmAction({
      title: "Approve payout",
      description: `Approve ${formatCurrency(payout.amount)} payout for ${payout.freelancer_name}? This will move it to the payment queue.`,
      action: async () => {
        try {
          const { data: sessionResult } = await supabase.auth.getSession();
          const token = sessionResult.session?.access_token;
          if (!token) {
            toast({
              title: TITLE_SIGN_IN,
              description: MSG_SIGN_IN_PAYOUT,
              variant: "destructive",
            });
            return;
          }
          const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
          const res = await fetch(
            `${baseUrl}/projects/${projectId}/economy/payout-lines/approve`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              credentials: "include",
              body: JSON.stringify({ payout_line_ids: [payout.id] }),
            },
          );
          if (!res.ok) {
            let apiMsg = "";
            try {
              const errBody = await res.json();
              apiMsg = errBody?.message || errBody?.error || "";
            } catch {
              // ignore
            }
            toast({
              title: TITLE_APPROVE_PAYOUT_FAILED,
              description: describePayoutFailure(apiMsg, "We couldn't approve this payout. Please try again."),
              variant: "destructive",
            });
            return;
          }
          toast({
            title: "Approved",
            description: `${payout.freelancer_name}'s payout approved`,
          });
          await loadPendingPayouts();
        } catch (err) {
          console.error("Error approving payout:", err);
          toast({
            title: TITLE_APPROVE_PAYOUT_FAILED,
            description: "Something went wrong. Please try again.",
            variant: "destructive",
          });
        }
      },
    });
  };

  const requestDeny = (payout: PayoutEntry, context: "deny" | "cancel" = "deny") => {
    setDenyTarget({ id: payout.id, name: payout.freelancer_name, amount: payout.amount, context });
    setDenyReason("");
  };

  const confirmDeny = async () => {
    if (!denyTarget) return;
    setDenyingPayout(true);
    const deniedId = denyTarget.id;
    const deniedName = denyTarget.name;
    const denyContext = denyTarget.context ?? "deny";
    try {
      const res = await apiFetch(`/api/projects/${projectId}/economy/payout-lines/deny`, {
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ payout_line_ids: [deniedId] }),
      });
      if (res.status === 401) {
        toast({
          title: TITLE_SIGN_IN,
          description: MSG_SIGN_IN_PAYOUT,
          variant: "destructive",
        });
        return;
      }
      if (!res.ok) {
        let apiMsg = "";
        try {
          const errBody = await res.json();
          apiMsg = errBody?.message || errBody?.error || "";
        } catch {
          // ignore
        }
        toast({
          title: TITLE_DENY_FAILED,
          description: describePayoutFailure(apiMsg, "We couldn't update this payout. Please try again."),
          variant: "destructive",
        });
        return;
      }
      toast({
        title: denyContext === "cancel" ? "Payment cancelled" : "Denied",
        description:
          denyContext === "cancel"
            ? `Cancelled payment for ${deniedName}`
            : `${deniedName}'s payout denied`,
      });
      setDenyTarget(null);
      setDenyReason("");
      setPendingPayouts((prev) => prev.filter((p) => p.id !== deniedId));
      setSelectedPayoutIds((prev) => {
        const next = new Set(prev);
        next.delete(deniedId);
        return next;
      });
      setSelectedPayout((current) => (current?.id === deniedId ? null : current));
      void loadPendingPayouts();
    } catch (err) {
      console.error("Error denying payout:", err);
      toast({
        title: "Unable to deny payout",
        description: "An unexpected error occurred while denying the payout.",
        variant: "destructive",
      });
    } finally {
      setDenyingPayout(false);
    }
  };

  // Checkbox multi-select helpers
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
    setConfirmAction({
      title: "Approve selected payouts",
      description: `Approve ${approvePayouts.length} payout${approvePayouts.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}?`,
      action: async () => {
        try {
          const { data: sessionResult } = await supabase.auth.getSession();
          const token = sessionResult.session?.access_token;
          if (!token) {
            toast({
              title: TITLE_SIGN_IN,
              description: MSG_SIGN_IN_PAYOUT,
              variant: "destructive",
            });
            return;
          }
          const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
          const res = await fetch(
            `${baseUrl}/projects/${projectId}/economy/payout-lines/approve`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              credentials: "include",
              body: JSON.stringify({ payout_line_ids: approvePayouts.map(p => p.id) }),
            },
          );
          if (!res.ok) {
            let apiMsg = "";
            try {
              const errBody = await res.json();
              apiMsg = errBody?.message || errBody?.error || "";
            } catch {
              // ignore
            }
            toast({
              title: TITLE_APPROVE_PAYOUTS_FAILED,
              description: describePayoutFailure(apiMsg, "We couldn't approve these payouts. Please try again."),
              variant: "destructive",
            });
            return;
          }
          toast({
            title: "Approved",
            description: `Approved ${approvePayouts.length} payout${approvePayouts.length > 1 ? "s" : ""}`,
          });
          setSelectedPayoutIds(new Set());
          await loadPendingPayouts();
        } catch (err) {
          console.error("Error approving payouts:", err);
          toast({
            title: TITLE_APPROVE_PAYOUTS_FAILED,
            description: "Something went wrong. Please try again.",
            variant: "destructive",
          });
        }
      },
    });
  };

  const executePayout = async (payout: PayoutEntry, method: "wallet" | "dots") => {
    try {
      const { data: sessionResult } = await supabase.auth.getSession();
      const token = sessionResult.session?.access_token;
      if (!token) {
        toast({
          title: TITLE_SIGN_IN,
          description: MSG_SIGN_IN_PAYOUT,
          variant: "destructive",
        });
        return;
      }
      const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
      const res = await fetch(
        `${baseUrl}/projects/${projectId}/economy/payout-lines/payout`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ payout_line_ids: [payout.id], payment_method: method }),
        },
      );
      let data: any = null;
      if (!res.ok) {
        let apiMsg = "";
        try {
          const errBody = await res.json();
          apiMsg = errBody?.message || errBody?.error || "";
        } catch {
          // ignore
        }
        toast({
          title: TITLE_PAYMENT_FAILED,
          description: describePayoutFailure(apiMsg, "We couldn't start this payment. Please try again."),
          variant: "destructive",
        });
        return;
      } else {
        try {
          data = await res.json();
        } catch {
          data = null;
        }
      }

      toast({
        title: "Payout started",
        description: `${formatCurrency(payout.amount)} payout for ${payout.freelancer_name} is being processed.`,
      });
      await loadPendingPayouts();
    } catch (err) {
      console.error("Error executing payout:", err);
      toast({
        title: TITLE_PAYMENT_FAILED,
        description: "Something went wrong. Please try again.",
        variant: "destructive",
      });
    }
  };

  const executePayoutWithCard = async (payoutId: string, paymentIntentId: string) => {
    try {
      const { data: sessionResult } = await supabase.auth.getSession();
      const token = sessionResult.session?.access_token;
      if (!token) {
        toast({ title: TITLE_SIGN_IN, description: MSG_SIGN_IN_PAYOUT, variant: "destructive" });
        return;
      }
      const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
      const res = await fetch(
        `${baseUrl}/projects/${projectId}/economy/payout-lines/payout-with-card`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ payout_line_ids: [payoutId], payment_intent_id: paymentIntentId }),
        },
      );
      if (!res.ok) {
        let apiMsg = "";
        try {
          const errBody = await res.json();
          apiMsg = errBody?.message || errBody?.error || "";
        } catch { /* ignore */ }
        toast({
          title: TITLE_PAYMENT_FAILED,
          description: describePayoutFailure(apiMsg, "We couldn't process the card payment. Please try again."),
          variant: "destructive",
        });
        return;
      }
      const payout = pendingPayouts.find(p => p.id === payoutId);
      toast({
        title: "Payout started",
        description: `${formatCurrency(payout?.amount ?? 0)} payout is being processed.`,
      });
      await loadPendingPayouts();
    } catch (err) {
      console.error("Error executing card payout:", err);
      toast({ title: TITLE_PAYMENT_FAILED, description: "Something went wrong. Please try again.", variant: "destructive" });
    }
  };

  const handlePayNow = (payout: PayoutEntry) => {
    setPayMethodTarget({ id: payout.id, name: payout.freelancer_name, amount: payout.amount });
  };

  // Handlers
  const handleAddPayout = async (data: PayoutFormData) => {
    try {
      const { data: sessionResult } = await supabase.auth.getSession();
      const token = sessionResult.session?.access_token;
      if (!token) {
        toast({
          title: "Unable to add payout",
          description: "You must be signed in to add a payout.",
          variant: "destructive",
        });
        return;
      }

      const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
      const res = await fetch(
        `${baseUrl}/projects/${projectId}/economy/payout-lines`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            freelancer_user_id: data.member_id,
            amount: Number(data.amount),
            reason: data.reason,
          }),
        },
      );

      if (!res.ok) {
        let description = "Failed to create payout.";
        try {
          const errBody = await res.json();
          description = errBody?.message || errBody?.error || description;
        } catch {
          // ignore JSON parse errors
        }
        toast({
          title: "Unable to add payout",
          description,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Payout added",
        description: `${formatCurrency(Number(data.amount))} payout for ${data.name}`,
      });
      setPayoutModalOpen(false);
      await loadPendingPayouts();
    } catch (err) {
      console.error("Error adding payout:", err);
      toast({
        title: "Unable to add payout",
        description: "An unexpected error occurred while creating the payout.",
        variant: "destructive",
      });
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

  const handleDeleteIncomeFromModal = async (id: string) => {
    const { error } = await supabase.from("income").delete().eq("id", id);
    if (error) {
      toast({ title: "Error", description: "Failed to delete income.", variant: "destructive" });
      return;
    }
    setIncome(income.filter((i) => i.id !== id));
    toast({ title: "Income deleted" });
    setIncomeModalOpen(false);
    setSelectedIncome(null);
  };

  const handleDeleteExpenseFromModal = async (id: string) => {
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) {
      toast({ title: "Error", description: "Failed to delete expense.", variant: "destructive" });
      return;
    }
    setExpenses(expenses.filter((e) => e.id !== id));
    toast({ title: "Expense deleted" });
    setExpenseModalOpen(false);
    setSelectedExpense(null);
  };

  // Permission-based visibility
  const showChart = can("economy_view_chart");
  const showSubscriptions = can("economy_view_subscriptions");
  const showActivity = can("economy_view_activity");
  const showShareAnalytics = can("economy_share_analytics");
  const showAddPayout = can("economy_add_payout");
  const showIncomeCard = can("economy_view_income");
  const showExpensesCard = can("economy_view_expenses");

  // Stat cards visibility
  const statCards: { key: string; label: string; value: string; icon: any }[] = [];
  if (showIncomeCard) statCards.push({ key: "income", label: "Total Income", value: formatCompact(totalIncome), icon: Wallet });
  if (showExpensesCard) statCards.push({ key: "expenses", label: "Total Expenses", value: formatCompact(totalExpenses), icon: CreditCard });
  if (showIncomeCard && showExpensesCard) {
    statCards.push({ key: "profit", label: "Net Profit", value: formatCompact(netProfit), icon: PiggyBank });
    statCards.push({ key: "margin", label: "Profit Margin", value: `${profitMargin}%`, icon: Percent });
  }

  const showRightColumn = showSubscriptions || showActivity;

  // Permission-based visibility for the bottom 3-column section
  const showPayouts = can("economy_view_payouts");
  const showIncome = can("economy_view_income");
  const showExpenses = can("economy_view_expenses");
  const visibleColumns = [showPayouts, showIncome, showExpenses].filter(Boolean).length;

  const gridColsClass =
    visibleColumns === 3 ? "lg:grid-cols-3" :
      visibleColumns === 2 ? "lg:grid-cols-2" :
        visibleColumns === 1 ? "lg:grid-cols-1" : "";

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Main Grid: Stats + Chart + Sidebar */}
      <div className={`grid grid-cols-1 ${showRightColumn ? "lg:grid-cols-4" : ""} gap-4 shrink-0`}>
        {/* Left Column - Stats + Chart */}
        <div className={`${showRightColumn ? "lg:col-span-3" : ""} space-y-4`} ref={captureRef}>
          {/* Overview Stats - Dynamic Cards */}
          {statCards.length > 0 && (
            loading ? (
              <EconomyStatsSkeleton />
            ) : (
              <div ref={statsRef} className={`grid gap-3 ${
                statCards.length <= 2 ? "grid-cols-2" :
                statCards.length === 3 ? "grid-cols-2 lg:grid-cols-3" :
                "grid-cols-2 lg:grid-cols-4"
              }`}>
                {statCards.map(card => {
                  const CardIcon = card.icon;
                  return (
                    <div key={card.key} className="bg-white rounded-lg p-3 border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] min-w-0 overflow-hidden">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <CardIcon size={12} className="text-muted-foreground shrink-0 sm:hidden" />
                          <p className="text-[10px] sm:text-[11px] font-medium text-muted-foreground uppercase tracking-wider leading-tight">{card.label}</p>
                          <div className="ml-auto h-6 w-6 sm:h-7 sm:w-7 shrink-0 rounded bg-gray-50 hidden sm:flex items-center justify-center">
                            <CardIcon size={13} className="text-muted-foreground shrink-0" />
                          </div>
                        </div>
                        <p
                          className="text-sm sm:text-base md:text-lg font-semibold text-foreground tabular-nums"
                          title={card.value}
                        >
                          {card.value}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* Analytics Chart */}
          {showChart && (
            loading ? (
              <EconomyChartSkeleton />
            ) : (
              <div ref={chartRef}>
                <EconomyChart
                  income={chartFilteredIncome}
                  expenses={chartFilteredExpenses}
                  chartType={chartType}
                  onChartTypeChange={setChartType}
                  timeFilter={chartTimeFilter}
                  headerAction={
                    <>
                      <TimeFilterSelect
                        value={chartTimeFilter}
                        onChange={setChartTimeFilter}
                      />
                      {showShareAnalytics ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 gap-1.5 text-xs rounded-lg"
                          onClick={() => setShareModalOpen(true)}
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Share
                        </Button>
                      ) : null}
                    </>
                  }
                />
              </div>
            )
          )}
        </div>

        {/* Right Column - Overview & History (1/4 width) */}
        {showRightColumn && (
          <div className="relative overflow-hidden">
            <div className="absolute inset-0 flex flex-col gap-4 overflow-hidden">
              {/* Active Subscriptions */}
              {showSubscriptions && (
                loading ? (
                  <EconomySubscriptionsSkeleton />
                ) : (
                  <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex-1 flex flex-col min-h-0">
                    <div className="px-5 py-4 border-b border-gray-100 flex-shrink-0">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold">Subscriptions</h3>
                        <span className="text-xs text-muted-foreground">{recurringCount} active</span>
                      </div>
                    </div>
                    <div className="p-4 flex-1 min-h-0 overflow-hidden">
                      {recurringCount === 0 ? (
                        <p className="text-xs text-muted-foreground">No recurring expenses</p>
                      ) : (
                        <div className="space-y-2">
                          {expenses
                            .filter(e => e.is_recurring)
                            .map(exp => (
                              <div key={exp.id} className="flex items-center justify-between">
                                <span className="text-xs text-muted-foreground truncate flex-1 mr-2">{exp.name}</span>
                                <span className="text-xs font-medium">{formatCurrency(exp.amount)}</span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                    <div className="border-t border-gray-100 mx-4 mb-4" />
                  </div>
                )
              )}

              {/* Recent Activity */}
              {showActivity && (
                loading ? (
                  <EconomyActivitySkeleton />
                ) : (
                  <div className="bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex-1 flex flex-col min-h-0">
                    <div className="px-5 py-4 border-b border-gray-100 flex-shrink-0">
                      <h3 className="text-sm font-semibold">Recent Activity</h3>
                    </div>
                    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-4 [scrollbar-gutter:stable]">
                      {transactionCount === 0 ? (
                        <p className="text-xs text-muted-foreground">No transactions yet</p>
                      ) : (
                        <div className="space-y-2">
                          {[...allIncome.map(i => ({ ...i, type: 'income' as const })), ...expenses.map(e => ({ ...e, type: 'expense' as const }))]
                            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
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
                    <div className="border-t border-gray-100 mx-4 mb-4" />
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </div>

      {/* Payouts + Income + Expenses — dynamic column layout */}
      {visibleColumns > 0 && (
        <div ref={cardsGridRef} className={`grid grid-cols-1 ${gridColsClass} gap-4`}>
          {/* Payouts */}
          {showPayouts && (
            loading ? (
              <div className="flex h-full min-h-[200px] flex-col bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-6 animate-pulse">
                <div className="h-5 w-24 shrink-0 bg-gray-200 rounded mb-4" />
                <div className="min-h-0 flex-1 space-y-3">
                  <div className="h-12 bg-gray-100 rounded-lg" />
                  <div className="h-12 bg-gray-100 rounded-lg" />
                </div>
              </div>
            ) : (
              <div className="flex max-h-[420px] min-h-0 flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-3">
                  <h3 className="flex items-center gap-2.5 text-sm font-semibold">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100">
                      <HandCoins size={14} className="text-muted-foreground" />
                    </div>
                    Payouts
                    {pendingPayouts.length > 0 && (
                      <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full min-w-[20px] text-center">
                        {pendingPayouts.length}
                      </span>
                    )}
                  </h3>
                  {showAddPayout && (
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => setPayoutModalOpen(true)}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  )}
                </div>
                <div className="shrink-0 border-b border-gray-50 px-5 py-2 space-y-1">
                  <label className="text-[11px] text-muted-foreground">Freelancer payout routing</label>
                  <Select
                    value={payoutProjectMode}
                    disabled={payoutModeSaving}
                    onValueChange={async (v: "immediate" | "accrual") => {
                      setPayoutModeSaving(true);
                      try {
                        const { data: sessionResult } = await supabase.auth.getSession();
                        const token = sessionResult.session?.access_token;
                        if (!token) {
                          toast({ title: "Sign in required", variant: "destructive" });
                          return;
                        }
                        const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
                        const res = await fetch(`${baseUrl}/projects/${projectId}`, {
                          method: "PUT",
                          headers: {
                            Authorization: `Bearer ${token}`,
                            "Content-Type": "application/json",
                          },
                          credentials: "include",
                          body: JSON.stringify({ payout_mode: v }),
                        });
                        if (!res.ok) {
                          const errBody = await res.json().catch(() => ({}));
                          throw new Error(errBody?.message ?? errBody?.error ?? "Update failed");
                        }
                        setPayoutProjectMode(v);
                        toast({ title: "Saved", description: v === "accrual" ? "Payments accrue in freelancer wallets until they withdraw." : "Each payment routes through Dots when executed." });
                      } catch (e) {
                        toast({
                          title: "Could not save",
                          description: e instanceof Error ? e.message : "Try again",
                          variant: "destructive",
                        });
                      } finally {
                        setPayoutModeSaving(false);
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs w-full max-w-[280px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="immediate">Dots per payment</SelectItem>
                      <SelectItem value="accrual">Accrue in Kloudboard (withdraw later)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div ref={payoutsContentRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
                  {pendingPayouts.length === 0 ? (
                    <div className="flex min-h-[140px] h-full flex-col items-center justify-center px-6 py-10 text-center">
                      <div className="h-12 w-12 rounded-full bg-emerald-50 flex items-center justify-center mb-4">
                        <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                      </div>
                      <p className="text-sm font-semibold text-gray-900">All caught up</p>
                      <p className="text-[13px] text-gray-400 mt-1 max-w-[200px]">No pending payouts need your attention right now</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {pendingPayouts.map((payout) => {
                        const status = (payout as any).status as string;
                        const isPendingApproval = status === "pending_approval";
                        const isReadyToPay = status === "approved_unpaid";
                        const isPendingPayout = status === "pending_payout";
                        const isAwaitingClaim = isPendingPayout || status === "link_sent";
                        let badgeLabel = "Needs review";
                        let badgeClass = "text-amber-700 bg-amber-100";
                        if (isReadyToPay) {
                          badgeLabel = "Ready to pay";
                          badgeClass = "text-blue-700 bg-blue-100";
                        } else if (isAwaitingClaim) {
                          badgeLabel = "Pending";
                          badgeClass = "text-violet-700 bg-violet-100";
                        }
                        const isHighlighted =
                          !!highlightPayoutLineId?.trim() && payout.id === highlightPayoutLineId.trim();
                        return (
                          <div
                            key={payout.id}
                            data-admin-payout-line-id={payout.id}
                            className={`px-4 py-2 hover:bg-gray-50/50 transition-colors cursor-pointer flex items-center gap-3 ${
                              isHighlighted ? "ring-2 ring-inset ring-blue-400/80 bg-blue-50/40" : ""
                            }`}
                            onClick={() => {
                              setPayoutDetailTab("details");
                              setSelectedPayout(payout);
                            }}
                          >
                            <Avatar className="h-7 w-7 shrink-0">
                              {payout.avatar_url && (
                                <AvatarImage src={payout.avatar_url} alt={payout.freelancer_name} />
                              )}
                              <AvatarFallback className="text-[10px] font-semibold text-gray-600 bg-gray-100">
                                {payout.freelancer_name
                                  ? payout.freelancer_name.trim().split(/\s+/).map((n) => n[0]).join("").slice(0, 2).toUpperCase()
                                  : "?"}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-gray-900 truncate">{payout.freelancer_name}</p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xs font-semibold text-gray-900 tabular-nums">{formatCurrency(payout.amount)}</span>
                                <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${badgeClass}`}>{badgeLabel}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              {isPendingApproval && can("economy_approve_payouts") && (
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
                                    className="h-6 px-2 rounded text-[11px] font-medium1 text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      requestDeny(payout);
                                    }}
                                  >
                                    Deny
                                  </button>
                                </>
                              )}
                              {isReadyToPay && can("economy_execute_payouts") && (
                                <button
                                  className="h-6 px-2.5 rounded text-[11px] font-medium text-white bg-gray-900 hover:bg-gray-800 transition-colors"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePayNow(payout);
                                  }}
                                >
                                  Pay Now
                                </button>
                              )}
                              {/* pending_payout: deny API supported. link_sent: not in deny allowed statuses — see economy.service denyPayoutLines */}
                              {isPendingPayout && can("economy_reject_payouts") && (
                                <button
                                  type="button"
                                  className="h-6 px-2 rounded text-[11px] font-medium text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    requestDeny(payout, "cancel");
                                  }}
                                >
                                  Cancel
                                </button>
                              )}
                              {isAwaitingClaim && !(isPendingPayout && can("economy_reject_payouts")) && (
                                <span className="text-[11px] text-gray-400">
                                  Awaiting claim
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => router.push("/dashboard/payouts")}
                  className="px-5 py-2 border-t border-gray-100 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition-colors flex-shrink-0"
                >
                  View All
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )
          )}

          {/* Income */}
          {showIncome && (
            loading ? (
              <EconomyIncomeSkeleton />
            ) : (
              <div className="flex max-h-[420px] min-h-0 flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-3">
                  <h3 className="flex items-center gap-2.5 text-sm font-semibold">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100">
                      <Wallet size={14} className="text-muted-foreground" />
                    </div>
                    Income
                  </h3>
                  {can("economy_add_income") && (
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => { setSelectedIncome(null); setIncomeModalOpen(true); }}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  )}
                </div>
                <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-3 py-1">
                  {allIncome.length === 0 ? (
                    <div className="flex h-full min-h-[120px] flex-col items-center justify-center text-center py-8">
                      <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-2">
                        <Wallet size={16} className="text-muted-foreground" />
                      </div>
                      <p className="text-xs font-medium text-foreground mb-0.5">No income yet</p>
                      <p className="text-[11px] text-muted-foreground">Add your first income</p>
                    </div>
                  ) : (
                    <div>
                      {previewIncome.map((item, idx, arr) => {
                        const category = incomeCategories.find((c) => c.id === item.category_id);
                        const isPlatform = !!item._platform;
                        const itemMonthKey = calendarMonthKey(item.date);
                        const prevMonthKey = idx > 0 ? calendarMonthKey(arr[idx - 1].date) : null;
                        const showMonthHeader = prevMonthKey === null || itemMonthKey !== prevMonthKey;
                        const monthLabel = calendarMonthLongLabel(item.date);
                        return (
                          <div key={item.id}>
                            {showMonthHeader && (
                              <div className="px-3 pt-2 pb-0.5">
                                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
                                  {monthLabel}
                                </span>
                              </div>
                            )}
                            <div
                              className={`flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-gray-50 group transition-all ${isPlatform ? "" : "cursor-pointer"}`}
                              onClick={() => { if (!isPlatform) { setSelectedIncome(item); setIncomeModalOpen(true); } }}
                            >
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {isPlatform && PLATFORM_ICON_MAP[item._platform!]}
                                  <span className="text-xs font-medium truncate">{item.name}</span>
                                  {category && !isPlatform && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded-full font-medium bg-gray-100 text-muted-foreground hidden xl:inline-block">
                                      {category.name}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-muted-foreground">{formatDate(item.date)}</span>
                              </div>
                              <span className="text-xs font-semibold text-foreground">{formatCurrency(item.amount)}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => router.push("/income")}
                  className="px-5 py-2 border-t border-gray-100 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition-colors flex-shrink-0"
                >
                  View All
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )
          )}

          {/* Expenses */}
          {showExpenses && (
            loading ? (
              <EconomyExpensesSkeleton />
            ) : (
              <div className="flex max-h-[420px] min-h-0 flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-3">
                  <h3 className="flex items-center gap-2.5 text-sm font-semibold">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100">
                      <CreditCard size={14} className="text-muted-foreground" />
                    </div>
                    Expenses
                  </h3>
                  {can("economy_add_expense") && (
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => { setSelectedExpense(null); setExpenseModalOpen(true); }}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  )}
                </div>
                <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-3 py-1">
                  {expenses.length === 0 ? (
                    <div className="flex h-full min-h-[120px] flex-col items-center justify-center text-center py-8">
                      <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-2">
                        <CreditCard size={16} className="text-muted-foreground" />
                      </div>
                      <p className="text-xs font-medium text-foreground mb-0.5">No expenses yet</p>
                      <p className="text-[11px] text-muted-foreground">Add your first expense</p>
                    </div>
                  ) : (
                    <div>
                      {previewExpenses.map((item, idx, arr) => {
                        const category = expenseCategories.find((c) => c.id === item.category_id);
                        const itemMonthKey = calendarMonthKey(item.date);
                        const prevMonthKey = idx > 0 ? calendarMonthKey(arr[idx - 1].date) : null;
                        const showMonthHeader = prevMonthKey === null || itemMonthKey !== prevMonthKey;
                        const monthLabel = calendarMonthLongLabel(item.date);
                        return (
                          <div key={item.id}>
                            {showMonthHeader && (
                              <div className="px-3 pt-2 pb-0.5">
                                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
                                  {monthLabel}
                                </span>
                              </div>
                            )}
                            <div
                              className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-gray-50 group transition-all cursor-pointer"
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
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => router.push("/expenses")}
                  className="px-5 py-2 border-t border-gray-100 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition-colors flex-shrink-0"
                >
                  View All
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )
          )}
        </div>
      )}

      {/* Modals */}
      <IncomeModal
        isOpen={incomeModalOpen}
        onClose={() => { setIncomeModalOpen(false); setSelectedIncome(null); }}
        onSuccess={async () => { await loadData(projectId); setSelectedIncome(null); }}
        onDelete={handleDeleteIncomeFromModal}
        projectId={projectId}
        income={selectedIncome}
      />

      <ExpenseModal
        isOpen={expenseModalOpen}
        onClose={() => { setExpenseModalOpen(false); setSelectedExpense(null); }}
        onSuccess={async () => { await Promise.all([loadData(projectId), loadPendingPayouts()]); setSelectedExpense(null); }}
        onDelete={handleDeleteExpenseFromModal}
        projectId={projectId}
        expense={selectedExpense}
      />

      <PayMethodModal
        isOpen={!!payMethodTarget}
        onClose={() => setPayMethodTarget(null)}
        payoutName={payMethodTarget?.name || ""}
        payoutAmount={payMethodTarget?.amount || 0}
        walletBalance={walletBalance}
        onFundingPending={markFundingPendingForPay}
        onSelectWallet={async () => {
          if (!payMethodTarget) return;
          const payout = pendingPayouts.find(p => p.id === payMethodTarget.id);
          if (!payout) return;
          await executePayout(payout, "wallet");
        }}
        onSelectCardDirect={async (paymentIntentId: string) => {
          if (!payMethodTarget) return;
          await executePayoutWithCard(payMethodTarget.id, paymentIntentId);
        }}
        onRefreshBalance={async () => { await loadWalletBalance(); }}
        onLinkBankAccount={() => {
          setPayMethodTarget(null);
          setLinkAppAchOpen(true);
        }}
      />

      <LinkAppAchModal
        isOpen={linkAppAchOpen}
        onClose={() => setLinkAppAchOpen(false)}
      />

      <AddPayoutModal
        isOpen={payoutModalOpen}
        onClose={() => setPayoutModalOpen(false)}
        onSubmit={handleAddPayout}
        projectId={projectId}
        currentUserId={authUser?.id}
      />

      {/* Share Screenshot Modal */}
      <Dialog open={shareModalOpen} onOpenChange={(open) => {
        setShareModalOpen(open);
        if (!open) setShowCustomize(false);
      }}>
        <DialogContent className="p-0 gap-0 max-w-sm overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Share Analytics</DialogTitle>
          <DialogDescription className="sr-only">Export your financial data as image or copy to clipboard.</DialogDescription>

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
                onClick={() => captureAnalyticsCopy()}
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
                onClick={() => void captureAnalyticsDownload()}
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
                      onCheckedChange={() =>
                        setShareOptions((prev) => ({
                          ...prev,
                          [option.key]: !prev[option.key as keyof typeof prev],
                        }))
                      }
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
      <Dialog
        open={!!selectedPayout}
        onOpenChange={(open) => {
          if (open) return;
          freelancerHistoryRequestIdRef.current = null;
          setPayoutDetailTab("details");
          setFreelancerHistory([]);
          setFreelancerHistoryLoading(false);
          setSelectedPayout(null);
        }}
      >
        <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Payout Details</DialogTitle>
          <DialogDescription className="sr-only">Quick action for this payout.</DialogDescription>

          {selectedPayout && (() => {
            const payoutStatus = (selectedPayout as any).status as string;
            const isReadyToPay = payoutStatus === "approved_unpaid";
            const isModalPendingPayout = payoutStatus === "pending_payout";
            const isAwaitingClaim = isModalPendingPayout || payoutStatus === "link_sent";
            let statusLabel = "Needs review";
            let statusClass = "bg-amber-100 text-amber-700";
            if (isReadyToPay) {
              statusLabel = "Ready to pay";
              statusClass = "bg-blue-100 text-blue-700";
            } else if (isAwaitingClaim) {
              statusLabel = "Pending";
              statusClass = "bg-violet-100 text-violet-700";
            }
            return (
              <>
                {/* Header */}
                <div className="flex items-center gap-4 pl-5 pr-12 py-4 border-b border-[#E4E7EB]">
                  <Avatar className="h-9 w-9 shrink-0">
                    {selectedPayout.avatar_url && (
                      <AvatarImage src={selectedPayout.avatar_url} alt={selectedPayout.freelancer_name} />
                    )}
                    <AvatarFallback className="text-xs font-semibold text-gray-600 bg-gray-100">
                      {selectedPayout.freelancer_name
                        ? selectedPayout.freelancer_name.trim().split(/\s+/).map((n) => n[0]).join("").slice(0, 2).toUpperCase()
                        : "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-base font-semibold text-gray-900">{selectedPayout.freelancer_name}</h2>
                    <p className="text-sm text-gray-500 truncate">{selectedPayout.video_title}</p>
                  </div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${statusClass} flex-shrink-0`}>
                    {statusLabel}
                  </span>
                </div>

                {/* Tab bar */}
                <div className="flex items-center gap-0 px-5 border-b border-[#E4E7EB]">
                  {(["details", "history"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setPayoutDetailTab(tab)}
                      className={`px-4 py-2.5 text-[13px] font-medium border-b-2 transition-colors -mb-px ${payoutDetailTab === tab
                          ? "border-gray-900 text-gray-900"
                          : "border-transparent text-gray-400 hover:text-gray-600"
                        }`}
                    >
                      {tab === "details" ? "Details" : "History"}
                    </button>
                  ))}
                </div>

                {/* Content */}
                {payoutDetailTab === "details" ? (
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
                ) : (
                  <div className="px-5 py-4">
                    {freelancerHistoryLoading ? (
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading history...
                      </div>
                    ) : freelancerHistory.length === 0 ? (
                      <div className="flex items-center justify-center py-10">
                        <p className="text-xs text-gray-400">No previous payments</p>
                      </div>
                    ) : (
                      <div className="space-y-0">
                        {freelancerHistory.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="text-[13px] font-medium text-gray-900 truncate">
                                {entry.video_title || "Unknown project"}
                              </p>
                              <p className="text-[12px] text-gray-400 mt-0.5 tabular-nums">
                                {new Date(entry.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 flex-shrink-0">
                              <p className="text-[14px] font-semibold text-gray-900 tabular-nums w-16 text-right">
                                {formatCurrency(entry.amount)}
                              </p>
                              <span
                                className={`text-[10px] font-medium px-2 py-0.5 rounded-full flex-shrink-0 ${entry.status === "paid"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-red-100 text-red-700"
                                  }`}
                              >
                                {entry.status === "paid" ? "Paid" : "Denied"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Footer */}
                {payoutDetailTab === "details" && isReadyToPay && can("economy_approve_payouts") && (
                  <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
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
                      className="bg-gray-900 text-white hover:bg-gray-800"
                      onClick={() => {
                        const p = selectedPayout;
                        setSelectedPayout(null);
                        handlePayNow(p);
                      }}
                    >
                      Pay Now
                    </Button>
                  </div>
                )}
                {payoutDetailTab === "details" && !isReadyToPay && !isAwaitingClaim && can("economy_approve_payouts") && (
                  <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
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
                  </div>
                )}
                {payoutDetailTab === "details" && isModalPendingPayout && can("economy_reject_payouts") && (
                  <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-gray-500 border border-gray-200 hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                      onClick={() => {
                        const p = selectedPayout;
                        setSelectedPayout(null);
                        requestDeny(p, "cancel");
                      }}
                    >
                      Cancel payment
                    </Button>
                  </div>
                )}
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog */}
      <AlertDialog
        open={!!confirmAction}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
            setConfirming(false);
          }
        }}
      >
        <AlertDialogContent onClose={() => setConfirmAction(null)}>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmAction?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmAction?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={confirming}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              className="bg-gray-900 hover:bg-gray-800 text-white"
              disabled={confirming}
              onClick={async (e) => {
                e.preventDefault();
                if (!confirmAction) return;
                setConfirming(true);
                try {
                  await Promise.resolve(confirmAction.action());
                } finally {
                  setConfirmAction(null);
                  setConfirming(false);
                }
              }}
            >
              {confirming && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              Confirm
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Deny Dialog with Reason */}
      <Dialog open={!!denyTarget} onOpenChange={(open) => { if (!open) { setDenyTarget(null); setDenyReason(""); setDenyingPayout(false); } }}>
        <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">
            {denyTarget?.context === "cancel" ? "Cancel payment" : "Deny payout"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {denyTarget?.context === "cancel"
              ? "Cancel an in-progress payment; reason is optional."
              : "Deny a payout; reason is optional."}
          </DialogDescription>

          {/* Header */}
          <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-gray-900">
                {denyTarget?.context === "cancel" ? "Cancel payment" : "Deny payout"}
              </h2>
              <p className="text-sm text-gray-500">
                {denyTarget ? `${formatCurrency(denyTarget.amount)} for ${denyTarget.name}` : ""}
              </p>
            </div>
          </div>

          {/* Content */}
          <div className="px-5 py-4 space-y-4">
            <p className="text-sm text-gray-500">
              {denyTarget?.context === "cancel"
                ? "This will cancel the in-progress payment and mark the payout as denied. The freelancer will be notified."
                : "This payout will be denied and the freelancer will be notified. This action cannot be undone."}
            </p>

            <div>
              <label htmlFor="economy-deny-reason" className="text-xs font-medium text-gray-500 mb-1.5 block">
                Reason (optional)
              </label>
              <textarea
                id="economy-deny-reason"
                value={denyReason}
                onChange={(e) => setDenyReason(e.target.value)}
                placeholder={
                  denyTarget?.context === "cancel"
                    ? "Reason for cancelling payment…"
                    : "Add context for the freelancer if you want…"
                }
                rows={3}
                autoFocus
                disabled={denyingPayout}
                className="w-full rounded-lg border border-[#E4E7EB] bg-white px-3.5 py-2.5 text-sm shadow-sm placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={denyingPayout}
              onClick={() => { setDenyTarget(null); setDenyReason(""); setDenyingPayout(false); }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={confirmDeny}
              disabled={denyingPayout}
            >
              {denyingPayout && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {denyTarget?.context === "cancel" ? "Cancel payment" : "Deny payout"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
