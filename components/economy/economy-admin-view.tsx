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
import { SocialConnection, SocialChannelStats, SocialPlatform, PLATFORM_CONFIGS } from "@/lib/types/social.types";
import { PayMethodModal } from "@/components/economy/pay-method-modal";
import { LinkAppAchModal } from "@/components/economy/link-app-ach-modal";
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

interface Income {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  project_id: string;
  _platform?: string;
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
}

export function EconomyAdminView({ projectId, can }: EconomyAdminViewProps) {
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

  // Refs for screenshot capture
  const captureRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  // Dynamic max items based on actual content area height
  const cardsGridRef = useRef<HTMLDivElement>(null);
  const payoutsContentRef = useRef<HTMLDivElement>(null);
  const incomeContentRef = useRef<HTMLDivElement>(null);
  const expensesContentRef = useRef<HTMLDivElement>(null);
  const [maxPayoutItems, setMaxPayoutItems] = useState(6);
  const [maxIncomeItems, setMaxIncomeItems] = useState(6);
  const [maxExpenseItems, setMaxExpenseItems] = useState(6);
  const maxPayoutItemsRef = useRef(maxPayoutItems);
  maxPayoutItemsRef.current = maxPayoutItems;
  const loadingProjectIdRef = useRef<string | null>(null);
  const freelancerHistoryRequestIdRef = useRef<string | null>(null);
  const pendingPayoutsLoadGenRef = useRef(0);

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

      const fetchSocialRevenue = async (): Promise<Income[]> => {
        try {
          const connRes = await apiFetch("/api/social/connections");
          if (!connRes.ok) return [];
          const conns: SocialConnection[] = await connRes.json();
          const activeConns = Array.isArray(conns)
            ? conns.filter((c) => c.is_connected)
            : [];
          if (activeConns.length === 0) return [];

          const connIds = activeConns.map((c) => c.id);
          const { data: statsData } = await supabase
            .from("social_channel_stats")
            .select("*")
            .in("connection_id", connIds)
            .gte("fetched_at", dateFilter);

          if (!statsData || statsData.length === 0) return [];

          const latestByConn = new Map<string, SocialChannelStats>();
          (statsData as SocialChannelStats[]).forEach((stat) => {
            const prev = latestByConn.get(stat.connection_id);
            if (
              !prev ||
              new Date(stat.fetched_at) > new Date(prev.fetched_at)
            ) {
              latestByConn.set(stat.connection_id, stat);
            }
          });

          const entries: Income[] = [];
          const now = new Date();

          latestByConn.forEach((stat, connId) => {
            if (!stat.estimated_revenue || stat.estimated_revenue <= 0) return;
            const conn = activeConns.find((c) => c.id === connId);
            if (!conn) return;

            const platformName =
              PLATFORM_CONFIGS[conn.platform as SocialPlatform]?.name ||
              conn.platform;
            const monthlyAmount =
              Math.round((stat.estimated_revenue / 12) * 100) / 100;

            for (let i = 0; i < 12; i++) {
              const d = new Date(now.getFullYear(), now.getMonth() - i, 15);
              const monthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
              entries.push({
                id: `platform-${conn.platform}-${monthStr}`,
                name: `${platformName} Revenue`,
                amount: monthlyAmount,
                date: `${monthStr}-15`,
                is_recurring: false,
                project_id: pid,
                _platform: conn.platform,
              });
            }
          });

          return entries;
        } catch {
          return [];
        }
      };

      const [incomeRes, expensesRes, incomeCatRes, expenseCatRes, socialIncome] =
        await Promise.all([
          supabase
            .from("income")
            .select("*")
            .eq("project_id", pid)
            .gte("date", dateFilter)
            .order("date", { ascending: false }),
          supabase
            .from("expenses")
            .select("*")
            .eq("project_id", pid)
            .gte("date", dateFilter)
            .order("date", { ascending: false }),
          supabase.from("categories").select("*").eq("type", "income"),
          supabase.from("categories").select("*").eq("type", "expense"),
          fetchSocialRevenue(),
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
    ])
      .then(([data, pendingPayouts, walletBalance]) =>
        setCachedEconomyData(cacheKey, { ...data, pendingPayouts, walletBalance })
      )
      .finally(() => {
        loadingProjectIdRef.current = null;
        setLoading(false);
      });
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

  // Calculate how many items fully fit in each card's content area
  useEffect(() => {
    const calculate = () => {
      const PAYOUT_ITEM_H = 44;
      const INCOME_ITEM_H = 40;
      const EXPENSE_ITEM_H = 40;

      if (payoutsContentRef.current) {
        const h = payoutsContentRef.current.clientHeight;
        setMaxPayoutItems(Math.max(1, Math.floor(h / PAYOUT_ITEM_H)));
      }
      if (incomeContentRef.current) {
        const h = incomeContentRef.current.clientHeight;
        setMaxIncomeItems(Math.max(1, Math.floor(h / INCOME_ITEM_H)));
      }
      if (expensesContentRef.current) {
        const h = expensesContentRef.current.clientHeight;
        setMaxExpenseItems(Math.max(1, Math.floor(h / EXPENSE_ITEM_H)));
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

  // Calculations
  const totalIncome = useMemo(() => allIncome.reduce((sum, i) => sum + i.amount, 0), [allIncome]);
  const totalExpenses = useMemo(() => expenses.reduce((sum, e) => sum + e.amount, 0), [expenses]);
  const netProfit = totalIncome - totalExpenses;
  const profitMargin = totalIncome > 0 ? Math.round((netProfit / totalIncome) * 100) : 0;

  // Transaction counts
  const transactionCount = allIncome.length + expenses.length;
  const recurringCount = allIncome.filter(i => i.is_recurring).length + expenses.filter(e => e.is_recurring).length;

  // Screenshot capture function
  const captureAnalytics = async (mode: 'copy' | 'download') => {
    if (!captureRef.current) return;

    setIsCapturing(true);
    setCaptureMode(mode);
    try {
      const container = document.createElement('div');
      container.style.padding = '24px';
      container.style.backgroundColor = '#f4f4f5';
      container.style.width = '800px';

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

      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(container, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: '#f4f4f5',
      });

      document.body.removeChild(container);

      if (mode === 'copy') {
        const response = await fetch(dataUrl);
        const blob = await response.blob();
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob })
        ]);
        toast({ title: "Copied!", description: "Analytics image copied to clipboard" });
      } else {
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
              title: "Unable to approve payout",
              description: "You must be signed in to approve payouts.",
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
            let description = "Failed to approve payout.";
            try {
              const errBody = await res.json();
              description = errBody?.message || errBody?.error || description;
            } catch {
              // ignore
            }
            toast({
              title: "Unable to approve payout",
              description,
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
            title: "Unable to approve payout",
            description: "An unexpected error occurred while approving the payout.",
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
          title: "Unable to deny payout",
          description: "You must be signed in to deny payouts.",
          variant: "destructive",
        });
        return;
      }
      if (!res.ok) {
        let description = "Failed to deny payout.";
        try {
          const errBody = await res.json();
          description = errBody?.message || errBody?.error || description;
        } catch {
          // ignore
        }
        toast({
          title: "Unable to deny payout",
          description,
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
              title: "Unable to approve payouts",
              description: "You must be signed in to approve payouts.",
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
            let description = "Failed to approve payouts.";
            try {
              const errBody = await res.json();
              description = errBody?.message || errBody?.error || description;
            } catch {
              // ignore
            }
            toast({
              title: "Unable to approve payouts",
              description,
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
            title: "Unable to approve payouts",
            description: "An unexpected error occurred while approving payouts.",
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
          title: "Unable to pay out",
          description: "You must be signed in to execute payouts.",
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
        let description = "Failed to start payout.";
        try {
          const errBody = await res.json();
          description = errBody?.message || errBody?.error || description;
        } catch {
          // ignore
        }
        toast({
          title: "Unable to pay out",
          description,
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
        title: "Unable to pay out",
        description: "An unexpected error occurred while starting the payout.",
        variant: "destructive",
      });
    }
  };

  const executePayoutWithCard = async (payoutId: string, paymentIntentId: string) => {
    try {
      const { data: sessionResult } = await supabase.auth.getSession();
      const token = sessionResult.session?.access_token;
      if (!token) {
        toast({ title: "Unable to pay out", description: "You must be signed in.", variant: "destructive" });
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
        let description = "Failed to process card payout.";
        try { const errBody = await res.json(); description = errBody?.message || errBody?.error || description; } catch {}
        toast({ title: "Unable to pay out", description, variant: "destructive" });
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
      toast({ title: "Unable to pay out", description: "An unexpected error occurred.", variant: "destructive" });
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
  if (showIncomeCard) statCards.push({ key: "income", label: "Total Income", value: formatCurrency(totalIncome), icon: Wallet });
  if (showExpensesCard) statCards.push({ key: "expenses", label: "Total Expenses", value: formatCurrency(totalExpenses), icon: CreditCard });
  if (showIncomeCard && showExpensesCard) {
    statCards.push({ key: "profit", label: "Net Profit", value: formatCurrency(netProfit), icon: PiggyBank });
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
    <div className="flex flex-col h-full gap-4 overflow-hidden">
      {/* Main Grid: Stats + Chart + Sidebar */}
      <div className={`grid grid-cols-1 ${showRightColumn ? "lg:grid-cols-4" : ""} gap-4 flex-shrink-0`}>
        {/* Left Column - Stats + Chart */}
        <div className={`${showRightColumn ? "lg:col-span-3" : ""} space-y-4`} ref={captureRef}>
          {/* Overview Stats - Dynamic Cards */}
          {statCards.length > 0 && (
            loading ? (
              <EconomyStatsSkeleton />
            ) : (
              <div ref={statsRef} className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-${statCards.length} gap-4`}>
                {statCards.map(card => {
                  const CardIcon = card.icon;
                  return (
                    <div key={card.key} className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">{card.label}</p>
                          <p className="text-2xl font-bold text-foreground">{card.value}</p>
                        </div>
                        <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                          <CardIcon size={16} className="text-muted-foreground" />
                        </div>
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
                  income={allIncome}
                  expenses={expenses}
                  chartType={chartType}
                  onChartTypeChange={setChartType}
                  headerAction={
                    showShareAnalytics ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5 text-xs rounded-lg"
                        onClick={() => setShareModalOpen(true)}
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Share
                      </Button>
                    ) : undefined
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
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col min-h-0">
                    <div className="px-5 py-4 border-b border-gray-100 flex-shrink-0">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold">Subscriptions</h3>
                        <span className="text-xs text-muted-foreground">{recurringCount} active</span>
                      </div>
                    </div>
                    <div className="p-4 flex-1 min-h-0 overflow-y-auto">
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
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col min-h-0">
                    <div className="px-5 py-4 border-b border-gray-100 flex-shrink-0">
                      <h3 className="text-sm font-semibold">Recent Activity</h3>
                    </div>
                    <div className="p-4 flex-1 min-h-0 overflow-hidden">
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
        <div ref={cardsGridRef} className={`grid grid-cols-1 ${gridColsClass} gap-4 flex-1 min-h-0`}>
          {/* Payouts */}
          {showPayouts && (
            loading ? (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 animate-pulse">
                <div className="h-5 w-24 bg-gray-200 rounded mb-4" />
                <div className="space-y-3">
                  <div className="h-12 bg-gray-100 rounded-lg" />
                  <div className="h-12 bg-gray-100 rounded-lg" />
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col min-h-0">
                <div className="px-5 py-3 flex items-center justify-between border-b border-gray-100 flex-shrink-0">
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
                  {showAddPayout && (
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => setPayoutModalOpen(true)}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  )}
                </div>
                <div ref={payoutsContentRef} className="flex-1 min-h-0 overflow-y-auto">
                  {pendingPayouts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-10 text-center h-full">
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
                        return (
                          <div
                            key={payout.id}
                            className="px-4 py-2 hover:bg-gray-50/50 transition-colors cursor-pointer flex items-center gap-3"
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
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col min-h-0">
                <div className="px-5 py-3 flex items-center justify-between border-b border-gray-100 flex-shrink-0">
                  <h3 className="text-sm font-semibold flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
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
                <div ref={incomeContentRef} className="px-3 py-1 flex-1 min-h-0 overflow-y-auto">
                  {allIncome.length === 0 ? (
                    <div className="text-center py-8">
                      <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-2">
                        <Wallet size={16} className="text-muted-foreground" />
                      </div>
                      <p className="text-xs font-medium text-foreground mb-0.5">No income yet</p>
                      <p className="text-[11px] text-muted-foreground">Add your first income</p>
                    </div>
                  ) : (
                    <div>
                      {allIncome.map((item, idx, arr) => {
                        const category = incomeCategories.find((c) => c.id === item.category_id);
                        const isPlatform = !!item._platform;
                        const itemDate = new Date(item.date);
                        const prevDate = idx > 0 ? new Date(arr[idx - 1].date) : null;
                        const showMonthHeader = !prevDate ||
                          itemDate.getMonth() !== prevDate.getMonth() ||
                          itemDate.getFullYear() !== prevDate.getFullYear();
                        const monthLabel = itemDate.toLocaleDateString("en-US", { month: "long" });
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
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col min-h-0">
                <div className="px-5 py-3 flex items-center justify-between border-b border-gray-100 flex-shrink-0">
                  <h3 className="text-sm font-semibold flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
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
                <div ref={expensesContentRef} className="px-3 py-1 flex-1 min-h-0 overflow-y-auto">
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
                      {expenses.map((item, idx, arr) => {
                        const category = expenseCategories.find((c) => c.id === item.category_id);
                        const itemDate = new Date(item.date);
                        const prevDate = idx > 0 ? new Date(arr[idx - 1].date) : null;
                        const showMonthHeader = !prevDate ||
                          itemDate.getMonth() !== prevDate.getMonth() ||
                          itemDate.getFullYear() !== prevDate.getFullYear();
                        const monthLabel = itemDate.toLocaleDateString("en-US", { month: "long" });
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
                    className={`px-4 py-2.5 text-[13px] font-medium border-b-2 transition-colors -mb-px ${
                      payoutDetailTab === tab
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
                              className={`text-[10px] font-medium px-2 py-0.5 rounded-full flex-shrink-0 ${
                                entry.status === "paid"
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
