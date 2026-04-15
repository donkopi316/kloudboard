 "use client";

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import NextDynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Plus,
  MoreHorizontal,
  Check,
  X,
  Banknote,
  ShieldX,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ArrowDownRight,
  ArrowUpRight,
  CalendarIcon,
  Users,
  ListFilter,
  CheckCircle2,
  History,
  Clock,
  ChevronDown,
  ChevronRight,
  Search,
  Wallet,
  Loader2,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import Link from "next/link";
import { format, startOfMonth, endOfMonth, subMonths, subDays, startOfQuarter, startOfYear } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import {
  TITLE_PAYMENT_FAILED,
  TITLE_APPROVE_PAYOUT_FAILED,
  TITLE_APPROVE_PAYOUTS_FAILED,
  TITLE_SIGN_IN,
  MSG_SIGN_IN_PAYOUT,
  describePayoutFailure,
} from "@/lib/payout-errors";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { useMultiSelect } from "@/hooks/use-multi-select";
import { SelectionToolbar } from "@/components/economy/selection-toolbar";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { computeWalletSummary } from "@/lib/mock-data/wallet";
import { apiFetch } from "@/lib/api-client";
import { getNestErrorMessage } from "@/lib/nest-error-message";
import type { WalletTransaction } from "@/lib/types/wallet.types";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import type { DateRange } from "react-day-picker";
import type { PayoutFormData } from "@/components/economy/add-payout-modal";
import type { AddFundsFormData } from "@/components/economy/add-funds-modal";
import type { WithdrawFormData } from "@/components/economy/withdraw-modal";
import { createClient } from "@/lib/supabase/client";
import { getBackendUrl } from "@/lib/api-client";

// Lazy-load heavy components that are only shown on interaction
const PayoutsChart = NextDynamic(
  () => import("@/components/economy/payouts-chart").then((m) => m.PayoutsChart),
  { ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-gray-100 rounded-lg" /> },
);
const AddPayoutModal = NextDynamic(
  () => import("@/components/economy/add-payout-modal").then((m) => m.AddPayoutModal),
  { ssr: false },
);
const PayMethodModal = NextDynamic(
  () => import("@/components/economy/pay-method-modal").then((m) => m.PayMethodModal),
  { ssr: false },
);
const AddFundsModal = NextDynamic(
  () => import("@/components/economy/add-funds-modal").then((m) => m.AddFundsModal),
  { ssr: false },
);
const WithdrawModal = NextDynamic(
  () => import("@/components/economy/withdraw-modal").then((m) => m.WithdrawModal),
  { ssr: false },
);
const LinkAppAchModal = NextDynamic(
  () => import("@/components/economy/link-app-ach-modal").then((m) => m.LinkAppAchModal),
  { ssr: false },
);

// Lazy-load export utilities (only needed on user action)
const loadExportCSV = () => import("@/lib/economy/export-csv");
const loadReceiptPDF = () => import("@/lib/economy/generate-receipt-pdf");
const loadReceiptsZip = () => import("@/lib/economy/generate-receipts-zip");

// ─── Types ───────────────────────────────────────────────────────────────────

type PayoutStatus = "pending_approval" | "approved_unpaid" | "pending_payout" | "link_sent" | "paid" | "denied";

interface PayoutEntry {
  id: string;
  freelancer_name: string;
  freelancer_email: string;
  video_title: string;
  amount: number;
  status: PayoutStatus;
  type: "task" | "bonus";
  created_at: string;
  deny_reason?: string;
}


// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const STATUS_SORT_ORDER: Record<PayoutStatus, number> = {
  pending_approval: 0,
  approved_unpaid: 1,
  pending_payout: 2,
  link_sent: 2,
  paid: 3,
  denied: 4,
};

// ─── Status Badge ────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: PayoutStatus }) {
  if (status === "paid") {
    return (
      <span className="h-6 px-2.5 rounded-full bg-emerald-50 border border-emerald-100 text-[11px] font-medium text-emerald-700 flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Paid
      </span>
    );
  }
  if (status === "denied") {
    return (
      <span className="h-6 px-2.5 rounded-full bg-red-50 border border-red-100 text-[11px] font-medium text-red-600 flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
        Denied
      </span>
    );
  }
  if (status === "approved_unpaid") {
    return (
      <span className="h-6 px-2.5 rounded-full bg-blue-50 border border-blue-100 text-[11px] font-medium text-blue-700 flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
        Ready
      </span>
    );
  }
  if (status === "pending_payout") {
    return (
      <span className="h-6 px-2.5 rounded-full bg-amber-50 border border-amber-100 text-[11px] font-medium text-amber-800 flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        Pending
      </span>
    );
  }
  if (status === "link_sent") {
    return (
      <span className="h-6 px-2.5 rounded-full bg-violet-50 border border-violet-100 text-[11px] font-medium text-violet-700 flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
        Link sent
      </span>
    );
  }
  return (
    <span className="h-6 px-2.5 rounded-full bg-amber-50 border border-amber-100 text-[11px] font-medium text-amber-700 flex items-center gap-1.5">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
      Pending
    </span>
  );
}

// ─── Sort types ──────────────────────────────────────────────────────────────

type SortField = "name" | "amount" | "date" | "status";
type SortDir = "asc" | "desc";

// ─── Page Component ──────────────────────────────────────────────────────────

function PayoutsPageInner() {
  const router = useRouter();
  const { toast } = useToast();
  const { user: authUser, loading: authLoading } = useAuth();
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const { can } = useProjectPermissions(currentProjectId || null);
  const canAddPayout = can("economy_add_payout");
  const [payouts, setPayouts] = useState<PayoutEntry[]>([]);
  const [bonusModalOpen, setBonusModalOpen] = useState(false);
  const [chartRange, setChartRange] = useState<"6m" | "12m" | "all">("6m");
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    action: () => void | Promise<void>;
    variant: "default" | "destructive";
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [denyTarget, setDenyTarget] = useState<{ id: string; name: string; amount: number; context?: "deny" | "revoke" | "cancel" } | null>(null);
  const [denyReason, setDenyReason] = useState("");
  const [selectedPayout, setSelectedPayout] = useState<PayoutEntry | null>(null);
  const [detailMode, setDetailMode] = useState<"full" | "compact">("full");
  const [detailTab, setDetailTab] = useState<"details" | "history">("details");
  const [selectedPerson, setSelectedPerson] = useState<string | null>(null);
  const [payMethodTarget, setPayMethodTarget] = useState<{ id: string; name: string; amount: number } | null>(null);
  const [addFundsOpen, setAddFundsOpen] = useState(false);
  const [addFundsFromPay, setAddFundsFromPay] = useState<{ id: string; name: string; amount: number } | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [linkAppAchOpen, setLinkAppAchOpen] = useState(false);
  const [appBankConnected, setAppBankConnected] = useState<boolean | null>(null);

  const recentDeposits = useMemo(() =>
    walletTransactions.filter(t => t.type === "deposit").slice(0, 3),
    [walletTransactions]
  );

  const [initialLoading, setInitialLoading] = useState(true);

  const loadWallet = useCallback(async () => {
    try {
      const res = await apiFetch("/api/wallet/transactions", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? json.error ?? "Failed to load wallet transactions");
      const list = Array.isArray(json.transactions) ? json.transactions : [];
      const txs: WalletTransaction[] = list.map(
        (t: { id: string; type: string; amount: number; description: string; date: string; status?: string }) => ({
          id: t.id,
          type: (t.type === "withdrawal" ? "withdrawal" : t.type === "payout" ? "payout" : "deposit") as WalletTransaction["type"],
          amount: t.amount,
          description: t.description,
          date: t.date,
          balance_after: 0,
          status: t.status,
        })
      );
      const summary = computeWalletSummary(txs);
      setWalletBalance(summary.balance);
      setWalletTransactions(txs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
    } catch {
      setWalletBalance(0);
      setWalletTransactions([]);
    }
  }, []);

  const loadAppBankStatus = useCallback(async () => {
    try {
      const res = await apiFetch("/api/wallet/app-ach-account/status", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.ok && typeof json.connected === "boolean") {
        setAppBankConnected(json.connected);
      } else {
        setAppBankConnected(null);
      }
    } catch {
      setAppBankConnected(null);
    }
  }, []);

  const handleAddFunds = async (data: AddFundsFormData) => {
    const amount = Number(data.amount);
    const methodLabel = data.method === "bank_transfer" ? "Bank Transfer" : "Card";
    try {
      const res = await apiFetch("/api/wallet/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          method: data.method,
          note: data.note || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(getNestErrorMessage(json, "Deposit failed"));
      }

      const status = (json.transaction as { status?: string } | undefined)?.status as string | undefined;
      if (status && status.toLowerCase() === "pending") {
        toast({
          title: "Deposit pending",
          description: `${formatCurrency(amount)} deposit via ${methodLabel} is being processed.`,
        });
      } else {
        toast({
          title: "Funds added",
          description: `${formatCurrency(amount)} deposited to wallet`,
        });
      }

      await loadAppBankStatus();
      setAddFundsOpen(false);
      await loadWallet();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Deposit failed";
      const needsAppAch =
        typeof message === "string" && message.includes("No payment method registered");
      if (needsAppAch) {
        setAppBankConnected(false);
        setAddFundsOpen(false);
        setLinkAppAchOpen(true);
        toast({
          title: "Link app bank account first",
          description:
            "Your app needs a bank account linked to receive deposits. Complete the form to fix this.",
          variant: "destructive",
        });
        return;
      }
      toast({ title: "Deposit failed", description: message, variant: "destructive" });
      throw e;
    }
  };

  const handleWithdraw = async (data: WithdrawFormData) => {
    const amount = Number(data.amount);
    try {
      const res = await apiFetch("/api/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          note: data.note || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message ?? json.error ?? "Withdrawal failed");
      }
      toast({
        title: "Withdrawal initiated",
        description: `${formatCurrency(amount)} withdrawn from wallet`,
      });
      setWithdrawOpen(false);
      await loadWallet();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Withdrawal failed";
      toast({ title: "Withdrawal failed", description: message, variant: "destructive" });
    }
  };

  const freelancerHistory = useMemo(() => {
    if (!selectedPayout) return [];
    return payouts
      .filter(p => p.freelancer_name === selectedPayout.freelancer_name && p.id !== selectedPayout.id && (p.status === "paid" || p.status === "denied"))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 3);
  }, [selectedPayout, payouts]);

  const personPayouts = useMemo(() => {
    if (!selectedPerson) return [];
    return payouts
      .filter(p => p.freelancer_name === selectedPerson)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [selectedPerson, payouts]);

  const personStats = useMemo(() => {
    if (!selectedPerson) return { total: 0, paid: 0, pending: 0, email: "" };
    const personEntries = payouts.filter(p => p.freelancer_name === selectedPerson);
    return {
      total: personEntries.reduce((s, p) => s + p.amount, 0),
      paid: personEntries.filter(p => p.status === "paid").reduce((s, p) => s + p.amount, 0),
      pending: personEntries.filter(p => p.status !== "paid" && p.status !== "denied").reduce((s, p) => s + p.amount, 0),
      email: personEntries[0]?.freelancer_email || "",
    };
  }, [selectedPerson, payouts]);

  // ─── View tab state ──────────────────────────────────────────────────────────

  type ViewTab = "all" | "needs_review" | "ready" | "history";
  const [viewTab, setViewTab] = useState<ViewTab>("all");

  // ─── Filter state ────────────────────────────────────────────────────────────

  const [filterStatuses, setFilterStatuses] = useState<Set<PayoutStatus>>(new Set());
  const [filterMembers, setFilterMembers] = useState<Set<string>>(new Set());
  const [filterDateRange, setFilterDateRange] = useState<DateRange | undefined>(undefined);
  const [filterSearch, setFilterSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filterSearch), 200);
    return () => clearTimeout(timer);
  }, [filterSearch]);

  // ─── Sort state ──────────────────────────────────────────────────────────────

  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDir, setSortDir] = useState<SortDir | null>(null);

  useEffect(() => {
    // Wait for auth to finish loading before deciding to redirect
    if (authLoading) return;

    if (!authUser) {
      router.push("/login");
      return;
    }

    const savedProjectId = localStorage.getItem("selectedProjectId");
    if (savedProjectId) setCurrentProjectId(savedProjectId);

    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setCurrentProjectId(customEvent.detail);
    };
    window.addEventListener("projectChanged", handleProjectChange);
    return () => window.removeEventListener("projectChanged", handleProjectChange);
  }, [authUser, authLoading, router]);

  // Reusable Supabase client ref to avoid re-creating on every action
  const supabaseRef = useRef(createClient());
  const payoutsFetchGenRef = useRef(0);
  const payoutsProjectRef = useRef<string>("");
  const payoutsEverSucceededRef = useRef(false);

  const loadPayouts = useCallback(async () => {
    if (!currentProjectId) return;
    if (payoutsProjectRef.current !== currentProjectId) {
      payoutsProjectRef.current = currentProjectId;
      payoutsEverSucceededRef.current = false;
      setPayouts([]);
    }
    const gen = ++payoutsFetchGenRef.current;
    try {
      const { data: { session } } = await supabaseRef.current.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        if (payoutsFetchGenRef.current === gen && !payoutsEverSucceededRef.current) {
          setPayouts([]);
        }
        return;
      }

      const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
      const res = await fetch(
        `${baseUrl}/projects/${currentProjectId}/economy/payout-lines?status=pending_approval,approved_unpaid,pending_payout,link_sent,paid,denied&limit=200`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
        },
      );

      if (!res.ok) {
        if (payoutsFetchGenRef.current === gen) {
          if (!payoutsEverSucceededRef.current) {
            setPayouts([]);
          } else {
            toast({
              title: "Couldn't refresh payouts",
              description: "Showing last loaded data. Try again in a moment.",
              variant: "destructive",
            });
          }
        }
        return;
      }

      const data = await res.json().catch(() => ({}));
      const raw = (data?.payout_lines ?? []) as any[];

      const mapped: PayoutEntry[] = raw.map((l) => ({
        id: l.id,
        freelancer_name: l.freelancer_name || l.freelancer_email || "Unknown",
        freelancer_email: l.freelancer_email || "",
        video_title: l.video_title || "",
        amount: Number(l.amount) || 0,
        status: (l.status as PayoutStatus) ?? "pending_approval",
        type: "task",
        created_at: l.created_at,
      }));

      if (payoutsFetchGenRef.current === gen) {
        setPayouts(mapped);
        payoutsEverSucceededRef.current = true;
      }
    } catch {
      if (payoutsFetchGenRef.current === gen) {
        if (!payoutsEverSucceededRef.current) {
          setPayouts([]);
        } else {
          toast({
            title: "Couldn't refresh payouts",
            description: "Showing last loaded data. Try again in a moment.",
            variant: "destructive",
          });
        }
      }
    }
  }, [currentProjectId, toast]);

  // Fire all three data loads in parallel on mount / project change
  useEffect(() => {
    if (!currentProjectId) return;
    setInitialLoading(true);
    Promise.all([loadPayouts(), loadWallet(), loadAppBankStatus()])
      .finally(() => setInitialLoading(false));
  }, [loadPayouts, loadWallet, loadAppBankStatus, currentProjectId]);

  // ─── Unique members for filter ─────────────────────────────────────────────

  const uniqueMembers = useMemo(() => {
    const names = new Set(payouts.map(p => p.freelancer_name));
    return Array.from(names).sort();
  }, [payouts]);

  // ─── Filter + sort logic ──────────────────────────────────────────────────

  const hasActiveFilters = filterStatuses.size > 0 || filterMembers.size > 0 || !!filterDateRange?.from || debouncedSearch !== "";

  // Pre-filter by view tab
  const tabFilteredPayouts = useMemo(() => {
    switch (viewTab) {
      case "needs_review":
        return payouts.filter(p => p.status === "pending_approval");
      case "ready":
        return payouts.filter(p => p.status === "approved_unpaid" || p.status === "pending_payout" || p.status === "link_sent");
      case "history":
        return payouts.filter(p => p.status === "paid" || p.status === "denied");
      default:
        return payouts;
    }
  }, [payouts, viewTab]);

  // Tab counts
  const tabCounts = useMemo(() => ({
    all: payouts.length,
    needs_review: payouts.filter(p => p.status === "pending_approval").length,
    ready: payouts.filter(p => p.status === "approved_unpaid" || p.status === "pending_payout" || p.status === "link_sent").length,
    history: payouts.filter(p => p.status === "paid" || p.status === "denied").length,
  }), [payouts]);

  // Status totals for summary cards
  const statusTotals = useMemo(() => ({
    pending: payouts.filter(p => p.status === "pending_approval").reduce((s, p) => s + p.amount, 0),
    toPay: payouts.filter(p => p.status === "approved_unpaid" || p.status === "pending_payout" || p.status === "link_sent").reduce((s, p) => s + p.amount, 0),
    paid: payouts.filter(p => p.status === "paid").reduce((s, p) => s + p.amount, 0),
  }), [payouts]);

  // People summary
  const peopleSummary = useMemo(() => {
    const map = new Map<string, { name: string; total: number; pending: number }>();
    payouts.forEach(p => {
      const existing = map.get(p.freelancer_name) || { name: p.freelancer_name, total: 0, pending: 0 };
      existing.total += p.amount;
      if (p.status !== "paid" && p.status !== "denied") existing.pending += p.amount;
      map.set(p.freelancer_name, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [payouts]);

  const filteredPayouts = useMemo(() => {
    let result = tabFilteredPayouts;

    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      result = result.filter(p => p.freelancer_name.toLowerCase().includes(q) || p.video_title.toLowerCase().includes(q));
    }
    if (filterStatuses.size > 0) {
      result = result.filter(p => filterStatuses.has(p.status));
    }
    if (filterMembers.size > 0) {
      result = result.filter(p => filterMembers.has(p.freelancer_name));
    }
    if (filterDateRange?.from) {
      const from = filterDateRange.from;
      const to = filterDateRange.to || filterDateRange.from;
      result = result.filter(p => {
        const d = new Date(p.created_at);
        return d >= from && d <= new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59);
      });
    }
    return result;
  }, [tabFilteredPayouts, filterStatuses, filterMembers, filterDateRange, debouncedSearch]);

  const sortedPayouts = useMemo(() => {
    if (!sortField || !sortDir) return filteredPayouts;

    const sorted = [...filteredPayouts];
    const dir = sortDir === "asc" ? 1 : -1;

    sorted.sort((a, b) => {
      switch (sortField) {
        case "name":
          return dir * a.freelancer_name.localeCompare(b.freelancer_name);
        case "amount":
          return dir * (a.amount - b.amount);
        case "date":
          return dir * (new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        case "status":
          return dir * (STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status]);
        default:
          return 0;
      }
    });

    return sorted;
  }, [filteredPayouts, sortField, sortDir]);

  const currentPayouts = sortedPayouts;

  const clearAllFilters = useCallback(() => {
    setFilterStatuses(new Set());
    setFilterMembers(new Set());
    setFilterDateRange(undefined);
    setFilterSearch("");
  }, []);

  const handleTabChange = useCallback((tab: ViewTab) => {
    setViewTab(tab);
    clearAllFilters();
  }, [clearAllFilters]);

  const toggleSort = useCallback((field: SortField) => {
    setSortField(prev => {
      if (prev !== field) {
        setSortDir("asc");
        return field;
      }
      setSortDir(d => {
        if (d === "asc") return "desc";
        // desc -> clear
        return null;
      });
      return field;
    });
  }, []);

  // Clear sort when direction becomes null
  useEffect(() => {
    if (sortDir === null) setSortField(null);
  }, [sortDir]);

  // ─── Actions ────────────────────────────────────────────────────────────────

  const updateStatus = (
    id: string,
    newStatus: PayoutStatus,
    message: string,
    reason?: string,
    toastDescription?: string,
  ) => {
    setPayouts(prev => prev.map(p => p.id === id ? { ...p, status: newStatus, ...(reason ? { deny_reason: reason } : {}) } : p));
    toast({ title: message, ...(toastDescription ? { description: toastDescription } : {}) });
  };

  const requestApprove = (id: string, name: string, amount: number) => {
    setConfirmAction({
      title: "Approve payout",
      description: `Approve ${formatCurrency(amount)} payout for ${name}? This will move it to the payment queue.`,
      variant: "default",
      action: async () => {
        const { data: { session } } = await supabaseRef.current.auth.getSession();
        const token = session?.access_token;
        if (!token) {
          toast({ title: TITLE_SIGN_IN, description: MSG_SIGN_IN_PAYOUT, variant: "destructive" });
          return;
        }
        const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
        const res = await fetch(
          `${baseUrl}/projects/${currentProjectId}/economy/payout-lines/approve`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({ payout_line_ids: [id] }),
          },
        );
        if (!res.ok) {
          let apiMsg = "";
          try {
            const errBody = await res.json();
            apiMsg = errBody?.message ?? errBody?.error ?? "";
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
        toast({ title: "Approved", description: `Approved ${name}'s payout` });
        await loadPayouts();
      },
    });
  };

  const requestDeny = (id: string, name: string, amount: number) => {
    setDenyTarget({ id, name, amount, context: "deny" });
    setDenyReason("");
  };

  const requestRevoke = (id: string, name: string, amount: number) => {
    setDenyTarget({ id, name, amount, context: "revoke" });
    setDenyReason("");
  };

  const requestCancel = (id: string, name: string, amount: number) => {
    setDenyTarget({ id, name, amount, context: "cancel" });
    setDenyReason("");
  };

  const confirmDeny = () => {
    if (!denyTarget || !denyReason.trim()) return;
    const ctx = denyTarget.context || "deny";
    const message = ctx === "revoke"
      ? `Revoked approval for ${denyTarget.name}'s payout`
      : ctx === "cancel"
        ? `Cancelled payment for ${denyTarget.name}`
        : `Denied ${denyTarget.name}'s payout`;
    updateStatus(denyTarget.id, "denied", message, denyReason.trim());
    setDenyTarget(null);
    setDenyReason("");
  };

  const requestPay = (id: string, name: string, amount: number) => {
    setPayMethodTarget({ id, name, amount });
  };

  const markFundingPendingForPay = useCallback(async () => {
    if (!payMethodTarget || !currentProjectId) return;
    const { data: { session } } = await supabaseRef.current.auth.getSession();
    const token = session?.access_token;
    if (!token) {
      throw new Error("Not signed in.");
    }
    const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
    const res = await fetch(
      `${baseUrl}/projects/${currentProjectId}/economy/payout-lines/mark-funding-pending`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ payout_line_ids: [payMethodTarget.id] }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message ?? err.error ?? "Could not update payout status");
    }
    setPayouts((prev) =>
      prev.map((p) => (p.id === payMethodTarget.id ? { ...p, status: "pending_payout" } : p)),
    );
  }, [payMethodTarget, currentProjectId]);

  const handlePayViaWallet = async () => {
    if (!payMethodTarget || !currentProjectId) return;
    try {
      const { data: { session } } = await supabaseRef.current.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        toast({ title: TITLE_SIGN_IN, description: MSG_SIGN_IN_PAYOUT, variant: "destructive" });
        return;
      }
      const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
      const res = await fetch(
        `${baseUrl}/projects/${currentProjectId}/economy/payout-lines/payout`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            payout_line_ids: [payMethodTarget.id],
            payment_method: "wallet",
          }),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const apiMsg = err.message ?? err.error ?? "";
        throw new Error(describePayoutFailure(apiMsg, "We couldn't process this payment. Please try again."));
      }
      updateStatus(
        payMethodTarget.id,
        "paid",
        "Payment has been made successfully",
        undefined,
        `Paid ${formatCurrency(payMethodTarget.amount)} to ${payMethodTarget.name} via Wallet`,
      );
      setPayMethodTarget(null);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Something went wrong. Please try again.";
      toast({ title: TITLE_PAYMENT_FAILED, description: message, variant: "destructive" });
    }
  };

  const handlePayViaCardDirect = async (paymentIntentId: string) => {
    if (!payMethodTarget || !currentProjectId) return;
    try {
      const { data: { session } } = await supabaseRef.current.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        toast({ title: TITLE_SIGN_IN, description: MSG_SIGN_IN_PAYOUT, variant: "destructive" });
        return;
      }
      const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
      const res = await fetch(
        `${baseUrl}/projects/${currentProjectId}/economy/payout-lines/payout-with-card`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            payout_line_ids: [payMethodTarget.id],
            payment_intent_id: paymentIntentId,
          }),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const apiMsg = err.message ?? err.error ?? "";
        throw new Error(describePayoutFailure(apiMsg, "We couldn't process the card payment. Please try again."));
      }
      updateStatus(
        payMethodTarget.id,
        "paid",
        "Payment completed",
        undefined,
        `Card payment completed for ${payMethodTarget.name}`,
      );
      setPayMethodTarget(null);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Something went wrong. Please try again.";
      toast({ title: TITLE_PAYMENT_FAILED, description: message, variant: "destructive" });
    }
  };

  const requestConfirmPaid = (id: string, name: string, amount: number) => {
    setConfirmAction({
      title: "Confirm payment",
      description: `Confirm that ${formatCurrency(amount)} has been paid to ${name}?`,
      variant: "default",
      action: () => updateStatus(id, "paid", `Paid ${name}`),
    });
  };

  const handleAddPayout = (data: PayoutFormData) => {
    const newPayout: PayoutEntry = {
      id: `bonus-${Date.now()}`,
      freelancer_name: data.name,
      freelancer_email: data.email,
      video_title: data.reason,
      amount: Number(data.amount),
      status: "approved_unpaid",
      type: "bonus",
      created_at: new Date().toISOString(),
    };
    setPayouts(prev => [newPayout, ...prev]);
    toast({ title: "Payout added", description: `${formatCurrency(Number(data.amount))} payout for ${data.name}` });
    setBonusModalOpen(false);
  };

  // Recent paid payouts for the sidebar — uses filtered data
  const recentPaidPayouts = useMemo(() => {
    return [...payouts]
      .filter(p => p.status === "paid")
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 4);
  }, [payouts]);

  // Chart data - monthly aggregation (uses filtered data)
  const chartData = useMemo(() => {
    const months = chartRange === "6m" ? 6 : chartRange === "12m" ? 12 : 24;
    const now = new Date();
    const data: { month: string; paid: number; pending: number }[] = [];

    for (let i = months - 1; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const label = date.toLocaleDateString("en-US", { month: "short", year: "2-digit" });

      let paid = 0;
      let pending = 0;
      filteredPayouts.forEach((p) => {
        const pDate = new Date(p.created_at);
        const pKey = `${pDate.getFullYear()}-${String(pDate.getMonth() + 1).padStart(2, "0")}`;
        if (pKey === key) {
          if (p.status === "paid") paid += p.amount;
          else if (p.status !== "denied") pending += p.amount;
        }
      });

      data.push({ month: label, paid, pending });
    }
    return data;
  }, [filteredPayouts, chartRange]);

  const totalAll = useMemo(() => filteredPayouts.reduce((s, p) => s + p.amount, 0), [filteredPayouts]);

  // ─── Multi-select via shared hook ──────────────────────────────────────────

  const flatItemIds = useMemo(() => currentPayouts.map(p => p.id), [currentPayouts]);
  const {
    selectedIds,
    selectedCount,
    toggleItem,
    toggleAll,
    clearSelection,
    isSelected,
    getCheckState,
  } = useMultiSelect({ flatItemIds });

  const selectedItems = useMemo(
    () => currentPayouts.filter(p => selectedIds.has(p.id)),
    [currentPayouts, selectedIds],
  );
  const selectedTotal = useMemo(
    () => selectedItems.reduce((s, p) => s + p.amount, 0),
    [selectedItems],
  );

  useEffect(() => {
    clearSelection();
  }, [filterStatuses, filterMembers, filterDateRange, debouncedSearch, sortField, sortDir, viewTab, clearSelection]);

  const requestBulkApprove = useCallback(() => {
    const items = selectedItems.filter(p => p.status === "pending_approval");
    if (items.length === 0) return;
    const total = items.reduce((s, p) => s + p.amount, 0);
    const ids = items.map(p => p.id);
    setConfirmAction({
      title: "Approve selected payouts",
      description: `Approve ${items.length} payout${items.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}?`,
      variant: "default",
      action: async () => {
        const { data: { session } } = await supabaseRef.current.auth.getSession();
        const token = session?.access_token;
        if (!token) {
          toast({ title: TITLE_SIGN_IN, description: MSG_SIGN_IN_PAYOUT, variant: "destructive" });
          return;
        }
        const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
        const res = await fetch(
          `${baseUrl}/projects/${currentProjectId}/economy/payout-lines/approve`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({ payout_line_ids: ids }),
          },
        );
        if (!res.ok) {
          let apiMsg = "";
          try {
            const errBody = await res.json();
            apiMsg = errBody?.message ?? errBody?.error ?? "";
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
        toast({ title: `Approved ${items.length} payout${items.length > 1 ? "s" : ""}` });
        clearSelection();
        await loadPayouts();
      },
    });
  }, [selectedItems, toast, clearSelection, currentProjectId, loadPayouts]);

  const requestBulkPay = useCallback(() => {
    const items = selectedItems.filter(p => p.status === "approved_unpaid");
    if (items.length === 0) return;
    const total = items.reduce((s, p) => s + p.amount, 0);
    setConfirmAction({
      title: "Initiate payments",
      description: `Initiate ${items.length} payment${items.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}? They will be moved to processing.`,
      variant: "default",
      action: () => {
        const ids = new Set(items.map(p => p.id));
        setPayouts(prev => prev.map(p => ids.has(p.id) ? { ...p, status: "pending_payout" as PayoutStatus } : p));
        toast({ title: `${items.length} payment${items.length > 1 ? "s" : ""} processing` });
        clearSelection();
      },
    });
  }, [selectedItems, toast, clearSelection]);

  // ─── Smart CSV export: selected rows or all visible ──────────────────────

  const handleExportCSV = useCallback(async () => {
    const source = selectedCount > 0 ? selectedItems : currentPayouts;
    const items = source.map((p) => ({
      id: p.id,
      name: p.freelancer_name,
      amount: p.amount,
      date: p.created_at,
      category_name: p.video_title,
    }));
    const { exportItemsToCSV } = await loadExportCSV();
    exportItemsToCSV(items, "payout");
  }, [selectedItems, selectedCount, currentPayouts]);

  // ─── Receipt logic: only for paid items ──────────────────────────────────

  const paidSelectedItems = useMemo(
    () => selectedItems.filter(p => p.status === "paid"),
    [selectedItems],
  );

  const getSelectedReceiptItems = useCallback(() => {
    return paidSelectedItems.map((p) => ({
      date: p.created_at,
      name: p.freelancer_name,
      category_name: p.video_title,
      amount: p.amount,
      slug: p.freelancer_name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    }));
  }, [paidSelectedItems]);

  const handleGenerateReceipt = useCallback(async () => {
    const { generateReceiptPDF } = await loadReceiptPDF();
    generateReceiptPDF({ title: "Payout Receipt", items: getSelectedReceiptItems() });
  }, [getSelectedReceiptItems]);

  const handleGenerateIndividualReceipts = useCallback(async () => {
    const { generateIndividualReceipts } = await loadReceiptsZip();
    generateIndividualReceipts({ title: "Payout Invoice", items: getSelectedReceiptItems() });
  }, [getSelectedReceiptItems]);

  const handleGenerateIndividualReceiptsNoZip = useCallback(async () => {
    const { generateIndividualReceiptsNoZip } = await loadReceiptsZip();
    generateIndividualReceiptsNoZip({ title: "Payout Invoice", items: getSelectedReceiptItems() });
  }, [getSelectedReceiptItems]);

  // ─── Extra toolbar actions ─────────────────────────────────────────────────

  const extraActions = useMemo(() => {
    const canApprove = selectedItems.some(p => p.status === "pending_approval");
    const canPay = selectedItems.some(p => p.status === "approved_unpaid");
    if (!canApprove && !canPay) return undefined;
    return (
      <>
        {canApprove && (
          <button
            onClick={requestBulkApprove}
            className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-sm font-medium text-amber-900 bg-amber-400 hover:bg-amber-500 transition-colors"
          >
            <Check className="h-3.5 w-3.5" />
            Approve
          </button>
        )}
        {canPay && (
          <button
            onClick={requestBulkPay}
            className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
          >
            <Banknote className="h-3.5 w-3.5" />
            Pay
          </button>
        )}
      </>
    );
  }, [selectedItems, requestBulkApprove, requestBulkPay]);

  // ─── Sort header helper ────────────────────────────────────────────────────

  const SortHeader = ({ field, label, className }: { field: SortField; label: string; className?: string }) => {
    const active = sortField === field;
    return (
      <button
        onClick={() => toggleSort(field)}
        className={`flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider transition-colors ${active ? "text-gray-700" : "text-gray-400 hover:text-gray-600"} ${className || ""}`}
      >
        {label}
        {active && sortDir === "asc" ? (
          <ArrowUp className="h-3 w-3" />
        ) : active && sortDir === "desc" ? (
          <ArrowDown className="h-3 w-3" />
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-40" />
        )}
      </button>
    );
  };

  // ─── Filter bar helpers ────────────────────────────────────────────────────

  const allStatuses: { value: PayoutStatus; label: string }[] = [
    { value: "pending_approval", label: "Pending" },
    { value: "approved_unpaid", label: "Ready" },
    { value: "pending_payout", label: "Pending" },
    { value: "link_sent", label: "Link sent" },
    { value: "paid", label: "Paid" },
    { value: "denied", label: "Denied" },
  ];

  const toggleFilterStatus = (s: PayoutStatus) => {
    setFilterStatuses(prev => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  };

  const toggleFilterMember = (name: string) => {
    setFilterMembers(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const datePresets = useMemo(() => {
    const now = new Date();
    return [
      { label: "Last 7 days", from: subDays(now, 6), to: now },
      { label: "Last 30 days", from: subDays(now, 29), to: now },
      { label: "This month", from: startOfMonth(now), to: endOfMonth(now) },
      { label: "Last month", from: startOfMonth(subMonths(now, 1)), to: endOfMonth(subMonths(now, 1)) },
      { label: "This quarter", from: startOfQuarter(now), to: now },
      { label: "This year", from: startOfYear(now), to: now },
    ] as const;
  }, []);

  const activePresetLabel = useMemo(() => {
    if (!filterDateRange?.from) return null;
    const from = filterDateRange.from.getTime();
    const to = (filterDateRange.to || filterDateRange.from).getTime();
    return datePresets.find(p => p.from.getTime() === from && p.to.getTime() === to)?.label ?? null;
  }, [filterDateRange, datePresets]);

  if (initialLoading && payouts.length === 0) {
    return (
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              <Link href="/economy" className="text-gray-400 hover:text-gray-600 transition-colors">Economy</Link>
              <span className="text-gray-300 mx-0.5">/</span>
              <span>Payouts</span>
            </div>
          }
        />
        <PageContent scrollable={false}>
          <div className="flex flex-col h-full gap-4">
            <div className="grid grid-cols-12 gap-4 flex-shrink-0">
              <div className="col-span-7 bg-white rounded-xl border border-[#E4E7EB] px-6 py-5 h-[280px]">
                <div className="h-4 w-28 bg-gray-100 rounded animate-pulse mb-3" />
                <div className="h-8 w-24 bg-gray-100 rounded animate-pulse mb-6" />
                <div className="h-full max-h-[180px] bg-gray-50 rounded-lg animate-pulse" />
              </div>
              <div className="col-span-5 flex flex-col gap-4 h-[280px]">
                <div className="grid grid-cols-3 gap-3 flex-shrink-0">
                  {[0, 1, 2].map(i => (
                    <div key={i} className="bg-white rounded-xl border border-[#E4E7EB] px-4 py-3.5">
                      <div className="h-3 w-16 bg-gray-100 rounded animate-pulse mb-2" />
                      <div className="h-6 w-14 bg-gray-100 rounded animate-pulse" />
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded-xl border border-[#E4E7EB] flex-1">
                  <div className="px-4 py-3 border-b border-[#E4E7EB]">
                    <div className="h-4 w-16 bg-gray-100 rounded animate-pulse" />
                  </div>
                  <div className="p-4 space-y-3">
                    {[0, 1].map(i => (
                      <div key={i} className="flex items-center gap-3">
                        <div className="h-7 w-7 rounded-full bg-gray-100 animate-pulse" />
                        <div className="h-4 flex-1 bg-gray-100 rounded animate-pulse" />
                        <div className="h-4 w-12 bg-gray-100 rounded animate-pulse" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-xl border border-[#E4E7EB] flex-1">
              <div className="px-5 py-3 border-b border-[#E4E7EB]">
                <div className="flex items-center gap-4">
                  {[0, 1, 2, 3].map(i => (
                    <div key={i} className="h-4 w-16 bg-gray-100 rounded animate-pulse" />
                  ))}
                </div>
              </div>
              <div className="p-4 space-y-3">
                {[0, 1, 2, 3, 4].map(i => (
                  <div key={i} className="flex items-center gap-4 py-2">
                    <div className="h-4 w-4 bg-gray-100 rounded animate-pulse" />
                    <div className="h-8 w-8 rounded-full bg-gray-100 animate-pulse" />
                    <div className="flex-1 space-y-1">
                      <div className="h-4 w-28 bg-gray-100 rounded animate-pulse" />
                      <div className="h-3 w-20 bg-gray-50 rounded animate-pulse" />
                    </div>
                    <div className="h-4 w-12 bg-gray-100 rounded animate-pulse" />
                    <div className="h-4 w-12 bg-gray-100 rounded animate-pulse" />
                    <div className="h-6 w-16 bg-gray-100 rounded-full animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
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
            <span>Payouts</span>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <button className="h-7 px-2.5 rounded-lg bg-gray-100 hover:bg-gray-200/80 transition-colors flex items-center gap-2 group">
                  <div className="h-4.5 w-4.5 rounded-md bg-gray-900 flex items-center justify-center">
                    <Wallet className="h-2.5 w-2.5 text-white" />
                  </div>
                  <span className="text-xs font-semibold text-gray-900 tabular-nums">{formatCurrency(walletBalance)}</span>
                  <ChevronDown className="h-3 w-3 text-gray-400 group-hover:text-gray-600 transition-colors" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" sideOffset={8} className="w-64 p-0 rounded-xl shadow-lg border-[#E4E7EB]">
                {/* Balance header */}
                <div className="px-4 pt-4 pb-3">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="h-6 w-6 rounded-lg bg-gray-900 flex items-center justify-center">
                      <Wallet className="h-3 w-3 text-white" />
                    </div>
                    <p className="text-[13px] font-semibold text-gray-900">Wallet</p>
                  </div>
                  <p className="text-2xl font-bold text-gray-900 tabular-nums tracking-tight">{formatCurrency(walletBalance)}</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">Available balance</p>
                </div>

                {/* Actions */}
                <div className="px-3 pb-3 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setAddFundsOpen(true)}
                    className="h-8 rounded-lg text-[12px] font-medium bg-gray-900 text-white hover:bg-gray-800 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Plus className="h-3 w-3" />
                    Add Funds
                  </button>
                  <button
                    onClick={() => setWithdrawOpen(true)}
                    className="h-8 rounded-lg text-[12px] font-medium border border-[#E4E7EB] text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <ArrowDownRight className="h-3 w-3" />
                    Withdraw
                  </button>
                </div>

                {/* Recent activity */}
                {recentDeposits.length > 0 && (
                  <div className="border-t border-[#E4E7EB]">
                    <div className="px-4 pt-2.5 pb-1.5">
                      <p className="text-[10px] text-gray-400 uppercase tracking-wider font-medium">Recent</p>
                    </div>
                    <div className="px-2 pb-2">
                      {recentDeposits.map((tx) => (
                        <div key={tx.id} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg">
                          <div className="h-5 w-5 rounded-md bg-emerald-50 flex items-center justify-center flex-shrink-0">
                            <ArrowUpRight className="h-2.5 w-2.5 text-emerald-500" />
                          </div>
                          <span className="text-[12px] text-gray-500 truncate flex-1">{tx.description}</span>
                          <span className="text-[12px] font-medium text-emerald-600 tabular-nums flex-shrink-0">
                            +{formatCurrency(tx.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* View all link */}
                <div className="border-t border-[#E4E7EB] px-3 py-2">
                  <Link
                    href="/economy/wallet"
                    className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-gray-500 hover:text-gray-900 transition-colors rounded-lg py-1.5 hover:bg-gray-50"
                  >
                    View all transactions
                    <ChevronRight className="h-3 w-3" />
                  </Link>
                </div>
              </PopoverContent>
            </Popover>
            {canAddPayout && (
              <Button
                size="sm"
                className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
                onClick={() => setBonusModalOpen(true)}
              >
                <Plus className="h-3 w-3" />
                Add Payout
              </Button>
            )}
          </div>
        }
      />
      <PageContent scrollable={false}>
        <div className="flex flex-col h-full gap-4">

          {/* Analytics + Status Cards + People */}
          <div className="grid grid-cols-12 gap-4 flex-shrink-0">
            {/* Chart */}
            <div className="col-span-7 bg-white rounded-xl border border-[#E4E7EB] px-6 py-5 flex flex-col h-[280px]">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <p className="text-[11px] text-gray-400 uppercase tracking-widest font-medium mb-1">Total Payouts</p>
                  <p className="text-3xl font-semibold text-gray-900 tabular-nums tracking-tight">{formatCurrency(totalAll)}</p>
                </div>
                <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
                  {(["6m", "12m", "all"] as const).map((range) => (
                    <button
                      key={range}
                      onClick={() => setChartRange(range)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${chartRange === range
                        ? "bg-white text-gray-900 shadow-sm"
                        : "text-gray-400 hover:text-gray-600"
                        }`}
                    >
                      {range === "all" ? "All" : range.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex-1 min-h-0">
                <PayoutsChart chartData={chartData} />
              </div>
            </div>

            {/* Right column: Status Cards + People */}
            <div className="col-span-5 flex flex-col gap-4 h-[280px]">
              {/* Status summary cards + Wallet */}
              <div className="grid grid-cols-3 gap-3 flex-shrink-0">
                <button
                  onClick={() => handleTabChange("needs_review")}
                  className="bg-white rounded-xl border border-[#E4E7EB] px-4 py-3.5 text-left hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    <p className="text-[10px] text-gray-400 uppercase tracking-wider font-medium">Pending</p>
                  </div>
                  <p className="text-xl font-bold text-gray-900 tabular-nums leading-tight">{formatCurrency(statusTotals.pending)}</p>
                </button>
                <button
                  onClick={() => handleTabChange("ready")}
                  className="bg-white rounded-xl border border-[#E4E7EB] px-4 py-3.5 text-left hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <span className="h-2 w-2 rounded-full bg-blue-400" />
                    <p className="text-[10px] text-gray-400 uppercase tracking-wider font-medium">To Pay</p>
                  </div>
                  <p className="text-xl font-bold text-gray-900 tabular-nums leading-tight">{formatCurrency(statusTotals.toPay)}</p>
                </button>
                <button
                  onClick={() => handleTabChange("history")}
                  className="bg-white rounded-xl border border-[#E4E7EB] px-4 py-3.5 text-left hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <p className="text-[10px] text-gray-400 uppercase tracking-wider font-medium">Paid</p>
                  </div>
                  <p className="text-xl font-bold text-gray-900 tabular-nums leading-tight">{formatCurrency(statusTotals.paid)}</p>
                </button>
              </div>

              {/* People */}
              <div className="bg-white rounded-xl border border-[#E4E7EB] overflow-hidden flex flex-col flex-1 min-h-0">
                <div className="px-4 py-3 border-b border-[#E4E7EB] flex items-center justify-between flex-shrink-0">
                  <p className="text-[13px] font-semibold text-gray-900">People</p>
                  <p className="text-[11px] text-gray-400">{peopleSummary.length} contributor{peopleSummary.length !== 1 ? "s" : ""}</p>
                </div>
                <div className="flex-1 overflow-y-auto">
                  {peopleSummary.length === 0 ? (
                    <div className="flex items-center justify-center h-full">
                      <p className="text-xs text-gray-400">No contributors yet</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {peopleSummary.map((person) => (
                        <button
                          key={person.name}
                          onClick={() => setSelectedPerson(person.name)}
                          className="group w-full px-4 py-2.5 flex items-center gap-3 text-left transition-colors hover:bg-gray-50 cursor-pointer"
                        >
                          <div className="h-7 w-7 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-[10px] font-semibold text-gray-500">
                            {person.name.split(" ").map(n => n[0]).join("")}
                          </div>
                          <p className="text-[13px] font-medium text-gray-900 truncate flex-1">{person.name}</p>
                          <div className="text-right flex-shrink-0">
                            <p className="text-[13px] font-semibold text-gray-900 tabular-nums">{formatCurrency(person.total)}</p>
                            {person.pending > 0 && (
                              <p className="text-[11px] text-gray-400 tabular-nums">{formatCurrency(person.pending)} pending</p>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Main Card */}
          <div className="bg-white rounded-xl border border-[#E4E7EB] overflow-hidden flex flex-col flex-1 min-h-0">
            {/* Tabs + Filters */}
            <div className="flex items-center justify-between px-5 border-b border-[#E4E7EB] flex-shrink-0">
              {/* View tabs (left) */}
              <div className="flex items-center gap-0">
                {([
                  { key: "all" as ViewTab, label: "All" },
                  { key: "needs_review" as ViewTab, label: "Needs Review", count: tabCounts.needs_review },
                  { key: "ready" as ViewTab, label: "Ready to Pay" },
                  { key: "history" as ViewTab, label: "History" },
                ]).map(({ key, label, count }) => (
                  <button
                    key={key}
                    onClick={() => handleTabChange(key)}
                    className={`px-4 py-3 text-[13px] font-medium border-b-2 transition-colors -mb-px ${viewTab === key
                      ? "border-gray-900 text-gray-900"
                      : "border-transparent text-gray-400 hover:text-gray-600"
                      }`}
                  >
                    {label}
                    {count != null && count > 0 && (
                      <span className={`ml-1.5 text-[11px] tabular-nums ${viewTab === key ? "text-gray-500" : "text-gray-300"}`}>
                        {count}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* Filters (right) */}
              <div className="flex items-center gap-2 py-2">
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

                {/* Status Filter */}
                <Popover>
                  <PopoverTrigger asChild>
                    <button className={`flex items-center gap-1 h-8 px-3 rounded-lg text-xs font-medium transition-colors ${filterStatuses.size > 0
                      ? "bg-gray-900 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}>
                      Status
                      {filterStatuses.size > 0 ? (
                        <span className="ml-0.5 h-4 min-w-[16px] px-1 rounded-full bg-white/20 text-[10px] font-semibold flex items-center justify-center">
                          {filterStatuses.size}
                        </span>
                      ) : (
                        <ChevronDown className="h-3 w-3 opacity-50" />
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-52 p-2">
                    <div className="space-y-1">
                      {allStatuses.map(({ value, label }) => (
                        <div
                          key={value}
                          role="button"
                          tabIndex={0}
                          onClick={() => toggleFilterStatus(value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              toggleFilterStatus(value);
                            }
                          }}
                          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md text-sm hover:bg-gray-50 transition-colors cursor-pointer"
                        >
                          <Checkbox
                            checked={filterStatuses.has(value)}
                            onCheckedChange={() => toggleFilterStatus(value)}
                            className="pointer-events-none"
                          />
                          <StatusBadge status={value} />
                        </div>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>

                {/* Member Filter */}
                <Popover>
                  <PopoverTrigger asChild>
                    <button className={`flex items-center gap-1 h-8 px-3 rounded-lg text-xs font-medium transition-colors ${filterMembers.size > 0
                      ? "bg-gray-900 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}>
                      Member
                      {filterMembers.size > 0 ? (
                        <span className="ml-0.5 h-4 min-w-[16px] px-1 rounded-full bg-white/20 text-[10px] font-semibold flex items-center justify-center">
                          {filterMembers.size}
                        </span>
                      ) : (
                        <ChevronDown className="h-3 w-3 opacity-50" />
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-56 p-2">
                    <div className="space-y-1">
                      {uniqueMembers.map((name) => (
                        <div
                          key={name}
                          role="button"
                          tabIndex={0}
                          onClick={() => toggleFilterMember(name)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              toggleFilterMember(name);
                            }
                          }}
                          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md text-sm hover:bg-gray-50 transition-colors cursor-pointer"
                        >
                          <Checkbox
                            checked={filterMembers.has(name)}
                            onCheckedChange={() => toggleFilterMember(name)}
                            className="pointer-events-none"
                          />
                          <div className="h-6 w-6 rounded-full bg-gray-100 flex items-center justify-center text-[9px] font-medium text-gray-500 flex-shrink-0">
                            {name.split(" ").map(n => n[0]).join("")}
                          </div>
                          <span className="text-gray-700 truncate">{name}</span>
                        </div>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>

                {/* Date Filter */}
                <Popover>
                  <PopoverTrigger asChild>
                    <button className={`flex items-center gap-1 h-8 px-3 rounded-lg text-xs font-medium transition-colors ${filterDateRange?.from
                      ? "bg-gray-900 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}>
                      {filterDateRange?.from
                        ? activePresetLabel || `${format(filterDateRange.from, "MMM d")}${filterDateRange.to ? ` – ${format(filterDateRange.to, "MMM d")}` : ""}`
                        : "Date"
                      }
                      {!filterDateRange?.from && <ChevronDown className="h-3 w-3 opacity-50" />}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-auto p-0">
                    <div className="flex">
                      {/* Presets sidebar */}
                      <div className="w-[150px] border-r border-[#E4E7EB] p-2 flex flex-col gap-0.5">
                        {datePresets.map((preset) => (
                          <div
                            key={preset.label}
                            role="button"
                            tabIndex={0}
                            onClick={() => setFilterDateRange({ from: preset.from, to: preset.to })}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setFilterDateRange({ from: preset.from, to: preset.to });
                              }
                            }}
                            className={`px-2.5 py-1.5 rounded-md text-[12px] font-medium text-left transition-colors cursor-pointer ${activePresetLabel === preset.label
                              ? "bg-gray-900 text-white"
                              : "text-gray-600 hover:bg-gray-100"
                              }`}
                          >
                            {preset.label}
                          </div>
                        ))}
                        {filterDateRange?.from && (
                          <>
                            <div className="h-px bg-[#E4E7EB] my-1" />
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={() => setFilterDateRange(undefined)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setFilterDateRange(undefined);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-md text-[12px] font-medium text-red-500 hover:bg-red-50 transition-colors text-left cursor-pointer"
                            >
                              Clear
                            </div>
                          </>
                        )}
                      </div>
                      {/* Calendar */}
                      <div>
                        {filterDateRange?.from && (
                          <div className="px-3 pt-2.5 pb-0">
                            <p className="text-[11px] text-gray-400 font-medium">
                              {format(filterDateRange.from, "MMM d, yyyy")}
                              {filterDateRange.to && filterDateRange.to.getTime() !== filterDateRange.from.getTime()
                                ? ` – ${format(filterDateRange.to, "MMM d, yyyy")}`
                                : ""}
                            </p>
                          </div>
                        )}
                        <Calendar
                          mode="range"
                          selected={filterDateRange}
                          onSelect={setFilterDateRange}
                          numberOfMonths={2}
                        />
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>

                {/* Clear all */}
                {hasActiveFilters && (
                  <button
                    onClick={clearAllFilters}
                    className="h-8 px-3 rounded-lg text-xs font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            {/* Table Header */}
            <div className="grid grid-cols-[auto_auto_1fr_auto_auto_auto_auto_auto] items-center gap-4 px-5 py-2.5 border-b border-[#E4E7EB] bg-gray-50/50 flex-shrink-0">
              <div
                className="w-5 -my-2.5 py-2.5 flex items-center cursor-pointer"
                onClick={() => toggleAll()}
              >
                <Checkbox
                  checked={getCheckState(flatItemIds)}
                  onCheckedChange={toggleAll}
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
              <div className="w-8" />
              <SortHeader field="name" label="Name" />
              <SortHeader field="amount" label="Amount" className="w-16 justify-end" />
              <SortHeader field="date" label="Date" className="w-14 justify-end" />
              <div className="w-24 text-[11px] font-medium text-gray-400 uppercase tracking-wider text-center">Status</div>
              <div className="w-[130px]" />
              <div className="w-8" />
            </div>

            {/* Content */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {currentPayouts.length === 0 ? (
                <div className="py-20 text-center">
                  <p className="text-sm text-gray-400">
                    {hasActiveFilters
                      ? "No payouts match your filters"
                      : viewTab === "history"
                        ? "No payout history yet"
                        : viewTab === "needs_review"
                          ? "No payouts need review"
                          : viewTab === "ready"
                            ? "No payouts ready to pay"
                            : "No payouts yet"}
                  </p>
                </div>
              ) : (
                <div>
                  {currentPayouts.map((payout) => (
                    <div
                      key={payout.id}
                      className={`grid grid-cols-[auto_auto_1fr_auto_auto_auto_auto_auto] items-center gap-4 px-5 py-3 hover:bg-gray-50/50 transition-colors border-b border-gray-50 last:border-b-0 cursor-pointer ${isSelected(payout.id) ? "bg-gray-50/50" : ""
                        }`}
                      onClick={(e) => {
                        if (selectedCount > 0) {
                          toggleItem(payout.id, e);
                        } else {
                          setDetailMode("full");
                          setDetailTab("details");
                          setSelectedPayout(payout);
                        }
                      }}
                    >
                      {/* Checkbox + Avatar selection target */}
                      <div
                        className="col-span-2 -my-3 py-3 -ml-5 pl-5 flex items-center gap-4 cursor-pointer"
                        onClick={(e) => { e.stopPropagation(); toggleItem(payout.id, e); }}
                      >
                        <Checkbox
                          checked={isSelected(payout.id)}
                          onCheckedChange={() => toggleItem(payout.id)}
                          onClick={(e) => e.stopPropagation()}
                        />
                        <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-[11px] font-medium text-gray-500 flex-shrink-0">
                          {payout.freelancer_name.split(" ").map(n => n[0]).join("")}
                        </div>
                      </div>

                      {/* Info */}
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-gray-900 truncate">{payout.freelancer_name}</p>
                        <p className="text-[12px] text-gray-400 truncate mt-0.5">
                          {payout.video_title}
                          {payout.type === "bonus" && <span className="ml-1.5 text-gray-300">&middot; bonus</span>}
                        </p>
                        {payout.status === "denied" && payout.deny_reason && (
                          <p className="text-[11px] text-red-400 truncate mt-0.5">
                            Reason: {payout.deny_reason}
                          </p>
                        )}
                      </div>

                      {/* Amount */}
                      <p className="text-[13px] font-semibold text-gray-900 tabular-nums w-16 text-right">
                        {formatCurrency(payout.amount)}
                      </p>

                      {/* Date */}
                      <p className="text-[12px] text-gray-400 w-14 text-right tabular-nums">
                        {formatDate(payout.created_at)}
                      </p>

                      {/* Status */}
                      <div className="w-24 flex justify-center">
                        <StatusBadge status={payout.status} />
                      </div>

                      {/* Actions */}
                      <div className="w-[130px] flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {payout.status === "pending_approval" && (
                          <>
                            <Button
                              size="sm"
                              className="h-7 px-3 text-xs bg-amber-100 text-amber-800 hover:bg-amber-200 shadow-none border border-amber-200"
                              onClick={() => requestApprove(payout.id, payout.freelancer_name, payout.amount)}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-3 text-xs text-gray-500 border-[#E4E7EB] hover:text-red-600 hover:border-red-200 hover:bg-red-50 shadow-none"
                              onClick={() => requestDeny(payout.id, payout.freelancer_name, payout.amount)}
                            >
                              Deny
                            </Button>
                          </>
                        )}
                        {payout.status === "approved_unpaid" && (
                          <>
                            <Button
                              size="sm"
                              className="h-7 px-3 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-none"
                              onClick={() => requestPay(payout.id, payout.freelancer_name, payout.amount)}
                            >
                              Pay Now
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-3 text-xs text-gray-500 border-[#E4E7EB] hover:text-red-600 hover:border-red-200 hover:bg-red-50 shadow-none"
                              onClick={() => requestRevoke(payout.id, payout.freelancer_name, payout.amount)}
                            >
                              Revoke
                            </Button>
                          </>
                        )}
                        {payout.status === "pending_payout" && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-3 text-xs text-gray-500 border-[#E4E7EB] hover:text-red-600 hover:border-red-200 hover:bg-red-50 shadow-none"
                            onClick={() => requestCancel(payout.id, payout.freelancer_name, payout.amount)}
                          >
                            Cancel
                          </Button>
                        )}
                      </div>

                      {/* 3-dot menu */}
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
                          <DropdownMenuContent align="end" className="min-w-[160px]">
                            <DropdownMenuItem onClick={() => { setDetailMode("full"); setDetailTab("details"); setSelectedPayout(payout); }}>
                              View details
                            </DropdownMenuItem>
                            {payout.status === "approved_unpaid" && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-red-600 focus:text-red-600"
                                  onClick={() => requestRevoke(payout.id, payout.freelancer_name, payout.amount)}
                                >
                                  Revoke approval
                                </DropdownMenuItem>
                              </>
                            )}
                            {payout.status === "pending_payout" && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-red-600 focus:text-red-600"
                                  onClick={() => requestCancel(payout.id, payout.freelancer_name, payout.amount)}
                                >
                                  Cancel payment
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Add Payout Modal */}
        <AddPayoutModal
          isOpen={bonusModalOpen}
          onClose={() => setBonusModalOpen(false)}
          onSubmit={handleAddPayout}
          projectId={currentProjectId}
          currentUserId={authUser?.id}
        />

        {/* Pay Method Modal */}
        <PayMethodModal
          isOpen={!!payMethodTarget}
          onClose={() => setPayMethodTarget(null)}
          payoutName={payMethodTarget?.name || ""}
          payoutAmount={payMethodTarget?.amount || 0}
          walletBalance={walletBalance}
          onFundingPending={markFundingPendingForPay}
          onSelectWallet={handlePayViaWallet}
          onSelectCardDirect={handlePayViaCardDirect}
          onLinkBankAccount={() => {
            setPayMethodTarget(null);
            setLinkAppAchOpen(true);
          }}
        />

        {/* Wallet Modals */}
        <AddFundsModal
          isOpen={addFundsOpen}
          onClose={() => { setAddFundsOpen(false); setAddFundsFromPay(null); }}
          onSubmit={handleAddFunds}
          onOpenLinkAppAch={() => {
            setAddFundsOpen(false);
            setLinkAppAchOpen(true);
          }}
          appBankConnected={appBankConnected}
          onBack={addFundsFromPay ? () => {
            setAddFundsOpen(false);
            setPayMethodTarget(addFundsFromPay);
            setAddFundsFromPay(null);
          } : undefined}
        />
        <WithdrawModal
          isOpen={withdrawOpen}
          onClose={() => setWithdrawOpen(false)}
          onSubmit={handleWithdraw}
          walletBalance={walletBalance}
        />

        <LinkAppAchModal
          isOpen={linkAppAchOpen}
          onClose={() => setLinkAppAchOpen(false)}
          onSuccess={() => {
            setAppBankConnected(true);
          }}
        />

        {/* Shared Selection Toolbar */}
        <SelectionToolbar
          selectedCount={selectedCount}
          selectedTotal={selectedTotal}
          onExportCSV={handleExportCSV}
          onGenerateReceipt={paidSelectedItems.length > 0 ? handleGenerateReceipt : undefined}
          onGenerateIndividualReceipts={paidSelectedItems.length >= 2 ? handleGenerateIndividualReceipts : undefined}
          onGenerateIndividualReceiptsNoZip={paidSelectedItems.length >= 2 ? handleGenerateIndividualReceiptsNoZip : undefined}
          onClearSelection={clearSelection}
          formatCurrency={formatCurrency}
          extraActions={extraActions}
        />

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
        <Dialog open={!!denyTarget} onOpenChange={(open) => { if (!open) { setDenyTarget(null); setDenyReason(""); } }}>
          <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogTitle className="sr-only">
              {denyTarget?.context === "revoke" ? "Revoke Approval" : denyTarget?.context === "cancel" ? "Cancel Payment" : "Deny Payout"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {denyTarget?.context === "revoke" ? "Revoke an approved payout and provide a reason." : denyTarget?.context === "cancel" ? "Cancel a processing payment and provide a reason." : "Deny a payout and provide a reason."}
            </DialogDescription>

            {/* Header */}
            <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-gray-900">
                  {denyTarget?.context === "revoke" ? "Revoke Approval" : denyTarget?.context === "cancel" ? "Cancel Payment" : "Deny Payout"}
                </h2>
                <p className="text-sm text-gray-500">
                  {denyTarget ? `${formatCurrency(denyTarget.amount)} for ${denyTarget.name}` : ""}
                </p>
              </div>
            </div>

            {/* Content */}
            <div className="px-5 py-4 space-y-4">
              <p className="text-sm text-gray-500">
                {denyTarget?.context === "revoke"
                  ? "This will revoke the approval and move the payout back to denied. The freelancer will be notified."
                  : denyTarget?.context === "cancel"
                    ? "This will cancel the in-progress payment and move the payout to denied. The freelancer will be notified."
                    : "This payout will be denied and the freelancer will be notified. This action cannot be undone."}
              </p>

              <div>
                <label htmlFor="deny-reason" className="text-xs font-medium text-gray-500 mb-1.5 block">
                  Reason
                </label>
                <textarea
                  id="deny-reason"
                  value={denyReason}
                  onChange={(e) => setDenyReason(e.target.value)}
                  placeholder={
                    denyTarget?.context === "revoke"
                      ? "Reason for revoking approval..."
                      : denyTarget?.context === "cancel"
                        ? "Reason for cancelling payment..."
                        : "Let them know why this was denied..."
                  }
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
                className="bg-red-600 hover:bg-red-700 text-white"
                onClick={confirmDeny}
                disabled={!denyReason.trim()}
              >
                {denyTarget?.context === "revoke" ? "Revoke Approval" : denyTarget?.context === "cancel" ? "Cancel Payment" : "Deny Payout"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Payout Detail Modal */}
        <Dialog open={!!selectedPayout} onOpenChange={(open) => { if (!open) setSelectedPayout(null); }}>
          <DialogContent className={`p-0 gap-0 overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl ${detailMode === "full" ? "max-w-2xl" : "max-w-md"}`}>
            <DialogTitle className="sr-only">Payout Details</DialogTitle>
            <DialogDescription className="sr-only">View payout details and take action.</DialogDescription>

            {selectedPayout && (
              <>
                {/* Header */}
                <div className="flex items-center gap-4 pl-7 pr-14 pt-6 pb-5">
                  <div className="h-11 w-11 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-sm font-semibold text-gray-600">
                    {selectedPayout.freelancer_name.split(" ").map(n => n[0]).join("")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-base font-semibold text-gray-900">{selectedPayout.freelancer_name}</h2>
                    <p className="text-xl font-bold text-gray-900 tabular-nums mt-0.5">{formatCurrency(selectedPayout.amount)}</p>
                    <p className="text-[13px] text-gray-400 truncate mt-0.5">{selectedPayout.video_title}</p>
                  </div>
                </div>

                {/* Tab bar (only for full mode) */}
                {detailMode === "full" && (
                  <div className="flex items-center gap-0 px-7 border-b border-[#E4E7EB]">
                    {(["details", "history"] as const).map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setDetailTab(tab)}
                        className={`px-4 py-2.5 text-[13px] font-medium border-b-2 transition-colors -mb-px ${detailTab === tab
                          ? "border-gray-900 text-gray-900"
                          : "border-transparent text-gray-400 hover:text-gray-600"
                          }`}
                      >
                        {tab === "details" ? "Details" : "History"}
                      </button>
                    ))}
                  </div>
                )}

                {/* Content */}
                {(detailMode === "compact" || detailTab === "details") ? (
                  /* Details tab / Compact mode */
                  <div className="px-7 py-5">
                    <div className="space-y-4">
                      <div>
                        <p className="text-[11px] text-gray-400 mb-1">Email</p>
                        <p className="text-[13px] text-gray-900">{selectedPayout.freelancer_email}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-gray-400 mb-1">Type</p>
                        <p className="text-[13px] text-gray-900 capitalize">{selectedPayout.type}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-gray-400 mb-1">Date</p>
                        <p className="text-[13px] text-gray-900">
                          {new Date(selectedPayout.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                        </p>
                      </div>
                    </div>
                    {selectedPayout.status === "denied" && selectedPayout.deny_reason && (
                      <div className="mt-4 rounded-lg bg-red-50 border border-red-100 px-3.5 py-3">
                        <p className="text-[11px] text-red-400 mb-1">Deny Reason</p>
                        <p className="text-[13px] text-red-700">{selectedPayout.deny_reason}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  /* History tab */
                  <div className="px-5 py-4">
                    {freelancerHistory.length === 0 ? (
                      <div className="flex items-center justify-center py-10">
                        <p className="text-xs text-gray-400">No previous payments</p>
                      </div>
                    ) : (
                      <div className="space-y-0">
                        {freelancerHistory.map((entry) => (
                          <div key={entry.id} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors">
                            <div className="flex-1 min-w-0">
                              <p className="text-[13px] font-medium text-gray-900 truncate">{entry.video_title}</p>
                            </div>
                            <p className="text-[13px] text-gray-500 tabular-nums flex-shrink-0">
                              {new Date(entry.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                            </p>
                            <p className="text-[14px] font-semibold text-gray-900 tabular-nums flex-shrink-0 w-16 text-right">{formatCurrency(entry.amount)}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Footer */}
                {(selectedPayout.status === "pending_approval" || selectedPayout.status === "approved_unpaid" || selectedPayout.status === "pending_payout" || selectedPayout.status === "link_sent") && (
                  <div className="px-7 py-4 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2.5">
                    {selectedPayout.status === "pending_approval" && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-gray-500 border border-gray-200 hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                          onClick={() => {
                            const p = selectedPayout;
                            setSelectedPayout(null);
                            requestDeny(p.id, p.freelancer_name, p.amount);
                          }}
                        >
                          Deny
                        </Button>
                        <Button
                          size="sm"
                          className="bg-gray-900 text-white hover:bg-gray-800 shadow-none"
                          onClick={() => {
                            const p = selectedPayout;
                            setSelectedPayout(null);
                            requestApprove(p.id, p.freelancer_name, p.amount);
                          }}
                        >
                          Approve Payout
                        </Button>
                      </>
                    )}
                    {selectedPayout.status === "approved_unpaid" && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-gray-500 border border-gray-200 hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                          onClick={() => {
                            const p = selectedPayout;
                            setSelectedPayout(null);
                            requestRevoke(p.id, p.freelancer_name, p.amount);
                          }}
                        >
                          Revoke Approval
                        </Button>
                        <Button
                          size="sm"
                          className="bg-gray-900 text-white hover:bg-gray-800 shadow-none"
                          onClick={() => {
                            const p = selectedPayout;
                            setSelectedPayout(null);
                            requestPay(p.id, p.freelancer_name, p.amount);
                          }}
                        >
                          Pay Now
                        </Button>
                      </>
                    )}
                    {selectedPayout.status === "pending_payout" && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-gray-500 border border-gray-200 hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                          onClick={() => {
                            const p = selectedPayout;
                            setSelectedPayout(null);
                            requestCancel(p.id, p.freelancer_name, p.amount);
                          }}
                        >
                          Cancel Payment
                        </Button>
                        <Button
                          size="sm"
                          className="bg-gray-900 text-white hover:bg-gray-800 shadow-none"
                          onClick={() => {
                            const p = selectedPayout;
                            setSelectedPayout(null);
                            requestConfirmPaid(p.id, p.freelancer_name, p.amount);
                          }}
                        >
                          Confirm Paid
                        </Button>
                      </>
                    )}
                    {selectedPayout.status === "link_sent" && (
                      <Button
                        size="sm"
                        className="bg-gray-900 text-white hover:bg-gray-800 shadow-none"
                        onClick={() => {
                          const p = selectedPayout;
                          setSelectedPayout(null);
                          requestConfirmPaid(p.id, p.freelancer_name, p.amount);
                        }}
                      >
                        Confirm Paid
                      </Button>
                    )}
                  </div>
                )}
              </>
            )}
          </DialogContent>
        </Dialog>
        {/* Person Modal */}
        <Dialog open={!!selectedPerson} onOpenChange={(open) => { if (!open) setSelectedPerson(null); }}>
          <DialogContent className="p-0 gap-0 max-w-lg overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogTitle className="sr-only">Person Details</DialogTitle>
            <DialogDescription className="sr-only">View person details and payment history.</DialogDescription>

            {selectedPerson && (
              <>
                {/* Profile header */}
                <div className="px-7 pt-8 pb-7 text-center">
                  <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto text-lg font-semibold text-gray-600">
                    {selectedPerson.split(" ").map(n => n[0]).join("")}
                  </div>
                  <h2 className="text-xl font-semibold text-gray-900 mt-4">{selectedPerson}</h2>
                  <p className="text-sm text-gray-400 mt-1">{personStats.email}</p>

                  {/* Stats row */}
                  <div className="mt-6 grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-gray-50 border border-[#E4E7EB] py-3 px-2">
                      <p className="text-2xl font-bold text-gray-900 tabular-nums">{formatCurrency(personStats.total)}</p>
                      <p className="text-[11px] text-gray-400 font-medium mt-1">Total</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 border border-emerald-100 py-3 px-2">
                      <p className="text-2xl font-bold text-emerald-700 tabular-nums">{formatCurrency(personStats.paid)}</p>
                      <p className="text-[11px] text-emerald-500 font-medium mt-1">Paid</p>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-100 py-3 px-2">
                      <p className="text-2xl font-bold text-amber-700 tabular-nums">{formatCurrency(personStats.pending)}</p>
                      <p className="text-[11px] text-amber-500 font-medium mt-1">Pending</p>
                    </div>
                  </div>
                </div>

                {/* Payments list */}
                <div className="border-t border-[#E4E7EB]">
                  <div className="px-7 py-3 bg-gray-50/80">
                    <p className="text-[11px] uppercase tracking-wider text-gray-400 font-medium">
                      Payments ({personPayouts.length})
                    </p>
                  </div>
                  <div className="max-h-[280px] overflow-y-auto">
                    {personPayouts.map((entry, i) => (
                      <button
                        key={entry.id}
                        onClick={() => { setSelectedPerson(null); setDetailMode("full"); setDetailTab("details"); setSelectedPayout(entry); }}
                        className={`group w-full px-7 py-3.5 flex items-center justify-between text-left hover:bg-gray-50 transition-colors ${i < personPayouts.length - 1 ? "border-b border-gray-100" : ""
                          }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium text-gray-900 truncate group-hover:text-gray-700">{entry.video_title}</p>
                          <p className="text-[12px] text-gray-400 mt-0.5">
                            {new Date(entry.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                            {entry.type === "bonus" && <span className="ml-1.5 text-gray-300">&middot; bonus</span>}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 ml-4 flex-shrink-0">
                          <p className="text-[13px] font-semibold text-gray-900 tabular-nums">{formatCurrency(entry.amount)}</p>
                          <StatusBadge status={entry.status} />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </PageContent>
    </PageLayout>
  );
}

export default function PayoutsPage() {
  return (
    <AuthProvider>
      <PayoutsPageInner />
    </AuthProvider>
  );
}
