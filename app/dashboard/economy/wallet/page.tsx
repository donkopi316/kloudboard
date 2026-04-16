"use client";

import { Suspense, useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Plus, ArrowDownRight, ArrowUpRight, Wallet, Search, Banknote, TrendingDown, TrendingUp, Landmark, ChevronDown, ChevronRight, User, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { Checkbox } from "@/components/ui/checkbox";
import { AddFundsModal, type AddFundsFormData, type FundingSource, type CardDepositTransaction } from "@/components/economy/add-funds-modal";
import { WithdrawModal, type WithdrawFormData } from "@/components/economy/withdraw-modal";
import { LinkAppAchModal } from "@/components/economy/link-app-ach-modal";
import { MOCK_WALLET_TRANSACTIONS, computeAvailableWalletSummary } from "@/lib/mock-data/wallet";
import type { WalletTransaction, WalletTransactionType, WalletSummary } from "@/lib/types/wallet.types";
import { apiFetch } from "@/lib/api-client";
import { getNestErrorMessage } from "@/lib/nest-error-message";

export const dynamic = "force-dynamic";

type ApiTransaction = { id: string; type: "deposit" | "withdrawal" | "payout"; amount: number; description: string; date: string; status?: string };

function mergeAndSortTransactions(
  apiTransactions: ApiTransaction[],
  mockPayouts: WalletTransaction[],
): WalletTransaction[] {
  const fromApi: WalletTransaction[] = apiTransactions.map((t) => ({
    id: t.id,
    type: t.type,
    amount: t.amount,
    description: t.description,
    date: t.date,
    balance_after: 0,
    status: t.status,
  }));
  const combined = [...fromApi, ...mockPayouts];
  combined.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  let running = 0;
  for (const tx of combined) {
    if (tx.type === "deposit") running += tx.amount;
    else running -= tx.amount;
    tx.balance_after = running;
  }
  combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return combined;
}

function recomputeBalances(list: WalletTransaction[]): WalletTransaction[] {
  const sorted = [...list].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  let running = 0;
  for (const tx of sorted) {
    if (tx.type === "deposit") running += tx.amount;
    else running -= tx.amount;
    tx.balance_after = running;
  }
  sorted.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return sorted;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getFriendlyDepositErrorMessage(rawMessage: string) {
  const message = rawMessage.toLowerCase();
  if (/dots ach is misconfigured on the server/i.test(rawMessage)) {
    return "Deposit failed: server Dots configuration (DOTS_APP_ID as app UUID, org API keys). Contact support or use card.";
  }
  if (/payment provider \(dots\)|could not complete this deposit|bad gateway/i.test(rawMessage)) {
    return "Deposit failed: Dots couldn’t process it (check app bank + org keys in Dots). Try again or use card.";
  }
  if (/no payment method registered|payment method.*registered/.test(message)) {
    return "Please link your app bank account before adding funds.";
  }
  if (/amount must be a positive number/.test(message)) {
    return "Enter a valid amount greater than zero.";
  }
  if (/unauthorized/.test(message)) {
    return "Your session expired. Please sign in again and try once more.";
  }
  return "We could not add funds right now. Please try again in a moment.";
}

function getFriendlyWithdrawalErrorMessage(rawMessage: string) {
  const message = rawMessage.toLowerCase();
  if (/insufficient wallet balance/.test(message) || /insufficient/.test(message)) {
    return "Your wallet balance is too low for this withdrawal.";
  }
  if (/amount must be a positive number/.test(message)) {
    return "Enter a valid amount greater than zero.";
  }
  if (/unauthorized/.test(message)) {
    return "Your session expired. Please sign in again and try once more.";
  }
  return "We could not complete your withdrawal right now. Please try again in a moment.";
}

const TYPE_CONFIG: Record<WalletTransactionType, { label: string; color: string; dotColor: string; sign: string }> = {
  deposit: { label: "Deposit", color: "text-emerald-700", dotColor: "bg-emerald-500", sign: "+" },
  withdrawal: { label: "Withdrawal", color: "text-red-600", dotColor: "bg-red-400", sign: "-" },
  payout: { label: "Payout", color: "text-blue-700", dotColor: "bg-blue-400", sign: "-" },
};

/** Display Dots status as-is in the status column (same values as dots.dev first figure). */
function getStatusDisplay(status: string | undefined): { label: string; className: string } {
  const raw = typeof status === "string" ? status : "";
  const s = raw.toLowerCase();
  const label = raw || "—";
  if (s === "pending") return { label, className: "bg-amber-100 text-amber-800 border border-amber-200" };
  if (s === "completed" || s === "succeeded" || s === "done") return { label, className: "bg-emerald-100 text-emerald-800 border border-emerald-200" };
  if (s === "failed" || s === "cancelled" || s === "canceled") return { label: raw || "canceled", className: "bg-gray-100 text-gray-700 border border-gray-200" };
  return { label, className: "bg-gray-50 text-gray-500 border border-gray-200" };
}

const MOCK_PAYOUTS_ONLY = MOCK_WALLET_TRANSACTIONS.filter((t) => t.type === "payout");

// Start with an empty transaction list; real data will be loaded from the backend
// via /api/wallet/transactions. This avoids showing mock data on first render.
const initialTransactions: WalletTransaction[] = [];

function WalletPageContent() {
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [transactions, setTransactions] = useState<WalletTransaction[]>(initialTransactions);
  const [transactionsLoaded, setTransactionsLoaded] = useState(false);
  const [addFundsOpen, setAddFundsOpen] = useState(false);
  const [addFundsInitialAmount, setAddFundsInitialAmount] = useState<string | undefined>(undefined);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [linkAppAchOpen, setLinkAppAchOpen] = useState(false);
  const [fundingSources, setFundingSources] = useState<FundingSource[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | WalletTransactionType>("all");
  const [adminTransfersOpen, setAdminTransfersOpen] = useState(false);
  const [adminTransfers, setAdminTransfers] = useState<
    Array<{
      id: string;
      dots_transfer_id: string | null;
      type: "deposit" | "withdrawal";
      amount_cents: number;
      method?: string;
      method_label?: string;
      status: string;
      created_at: string;
      user_email: string | null;
      user_name: string | null;
    }>
  >([]);
  const [adminTransfersLoading, setAdminTransfersLoading] = useState(false);
  const [removedPayoutIds, setRemovedPayoutIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [appBankConnected, setAppBankConnected] = useState<boolean | null>(null);

  const loadAdminTransfers = useCallback(async () => {
    setAdminTransfersLoading(true);
    try {
      const res = await apiFetch("/api/wallet/admin/transfers");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? "Failed to load");
      const deposits = (json.deposits ?? []).map(
        (d: {
          id: string;
          dots_transfer_id: string | null;
          amount_cents: number;
          method: string;
          method_label?: string | null;
          status: string;
          created_at: string;
          user_email: string | null;
          user_name: string | null;
        }) => ({
          ...d,
          method_label: d.method_label ?? undefined,
          type: "deposit" as const,
        }),
      );
      const withdrawals = (json.withdrawals ?? []).map((w: { id: string; dots_transfer_id: string | null; amount_cents: number; status: string; created_at: string; user_email: string | null; user_name: string | null }) => ({
        ...w,
        type: "withdrawal" as const,
      }));
      const combined = [...deposits, ...withdrawals].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setAdminTransfers(combined);
    } catch {
      setAdminTransfers([]);
    } finally {
      setAdminTransfersLoading(false);
    }
  }, []);

  const loadFundingSources = useCallback(async () => {
    try {
      const res = await apiFetch("/api/wallet/funding-sources");
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json.funding_sources)) {
        setFundingSources(
          json.funding_sources.map((s: { id: string; type: string; display_name: string | null; last4: string | null }) => ({
            id: s.id,
            type: s.type,
            display_name: s.display_name,
            last4: s.last4,
          }))
        );
      }
    } catch {
      setFundingSources([]);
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

  const loadTransactions = useCallback(async () => {
    try {
      const cacheBust = `?t=${Date.now()}`;
      const res = await apiFetch(`/api/wallet/transactions${cacheBust}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? json.error ?? "Failed to load");
      const list = json.transactions ?? [];
      const apiList: ApiTransaction[] = list.map(
        (t: { id: string; type: string; amount: number; description: string; date: string; status?: string }) => ({
          id: t.id,
          type: (t.type === "withdrawal" ? "withdrawal" : t.type === "payout" ? "payout" : "deposit") as ApiTransaction["type"],
          amount: t.amount,
          description: t.description,
          date: t.date,
          status: t.status,
        })
      );
      const merged = mergeAndSortTransactions(apiList, []);
      setTransactions(merged);
    } catch (e) {
      // Do not fall back to mock data; instead, keep existing transactions
      // and log the error so it can be inspected.
      // eslint-disable-next-line no-console
      console.error("[WalletPage] Error loading transactions:", e);
    } finally {
      setTransactionsLoaded(true);
      setRefreshing(false);
    }
  }, [removedPayoutIds]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setTransactionsLoaded(false);
    loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  // Poll for latest status from Dots so STATUS column stays in sync with first picture (dots.dev)
  useEffect(() => {
    const intervalMs = 30 * 1000;
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        loadTransactions();
      }
    }, intervalMs);
    return () => clearInterval(id);
  }, [loadTransactions]);

  useEffect(() => {
    if (addFundsOpen) loadFundingSources();
  }, [addFundsOpen, loadFundingSources]);

  useEffect(() => {
    loadAppBankStatus();
  }, [loadAppBankStatus]);

  useEffect(() => {
    if (searchParams.get("addFunds") !== "1") return;
    const sf = searchParams.get("shortfall");
    const t = window.setTimeout(() => {
      if (sf != null && sf !== "" && !Number.isNaN(Number(sf)) && Number(sf) > 0) {
        setAddFundsInitialAmount(sf);
      } else {
        setAddFundsInitialAmount(undefined);
      }
      setAddFundsOpen(true);
      router.replace(pathname, { scroll: false });
    }, 0);
    return () => window.clearTimeout(t);
  }, [searchParams, pathname, router]);

  useEffect(() => {
    if (adminTransfersOpen && adminTransfers.length === 0 && !adminTransfersLoading) loadAdminTransfers();
  }, [adminTransfersOpen, adminTransfers.length, adminTransfersLoading, loadAdminTransfers]);

  // Always show current balance (no peak) so it matches backend pay-from-wallet checks
  const summary = useMemo(
    () => computeAvailableWalletSummary(transactions),
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    let result = transactions;
    if (typeFilter !== "all") {
      result = result.filter((t) => t.type === typeFilter);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          (t.freelancer_name && t.freelancer_name.toLowerCase().includes(q))
      );
    }
    return result;
  }, [transactions, typeFilter, searchQuery]);

  const selectedCount = selectedIds.size;
  const selectedTotal = useMemo(() => {
    return transactions
      .filter((t) => selectedIds.has(t.id))
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
  }, [transactions, selectedIds]);

  const headerCheckboxChecked =
    filteredTransactions.length > 0
      ? selectedCount === filteredTransactions.length
        ? true
        : selectedCount > 0
          ? ("indeterminate" as const)
          : false
      : false;

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAllFiltered = useCallback(() => {
    setSelectedIds(new Set(filteredTransactions.map((t) => t.id)));
  }, [filteredTransactions]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleDeleteSelected = useCallback(async () => {
    if (selectedIds.size === 0) return;
    const toDelete = transactions.filter((t) => selectedIds.has(t.id));
    const deposits = toDelete.filter((t) => t.type === "deposit");
    const withdrawals = toDelete.filter((t) => t.type === "withdrawal");
    const payouts = toDelete.filter((t) => t.type === "payout");

    // Optimistic update: remove selected items from the list immediately so the UI feels instant
    setTransactions((prev) => recomputeBalances(prev.filter((t) => !selectedIds.has(t.id))));
    setSelectedIds(new Set());
    if (payouts.length > 0) {
      setRemovedPayoutIds((prev) => {
        const next = new Set(prev);
        payouts.forEach((t) => next.add(t.id));
        return next;
      });
    }

    const totalDeleted = deposits.length + withdrawals.length + payouts.length;
    toast({
      title: "Deleted",
      description: `${totalDeleted} transaction${totalDeleted === 1 ? "" : "s"} removed from your wallet.`,
    });

    // Run API deletes in the background (no blocking)
    if (deposits.length === 0 && withdrawals.length === 0) return;

    setDeletingSelected(true);
    let failedDeletes = 0;
    await Promise.all(
      deposits.map(async (t) => {
        const res = await apiFetch(`/api/wallet/deposits/${t.id}`, { method: "DELETE" });
        if (!res.ok) {
          failedDeletes += 1;
        }
      })
    );
    await Promise.all(
      withdrawals.map(async (t) => {
        const res = await apiFetch(`/api/wallet/withdrawals/${t.id}`, { method: "DELETE" });
        if (!res.ok) {
          failedDeletes += 1;
        }
      })
    );
    setDeletingSelected(false);

    if (failedDeletes > 0) {
      toast({
        title: "Some deletions failed",
        description: `${failedDeletes} transaction${failedDeletes === 1 ? "" : "s"} could not be removed. Please try again.`,
        variant: "destructive",
      });
      await loadTransactions();
    }
  }, [selectedIds, transactions, loadTransactions, toast]);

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
      const json = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok) {
        throw new Error(getNestErrorMessage(json, "Deposit failed"));
      }

      const status = json.transaction?.status as string | undefined;
      const tx = json.transaction as Record<string, any> | undefined;
      if (tx?.id != null && typeof tx.amount === "number" && tx.created_at) {
        const methodLabelShort = data.method === "bank_transfer" ? "Bank Transfer" : "Card";
        const description = tx.note
          ? `${tx.note} (${methodLabelShort})`
          : `Deposit via ${methodLabelShort}`;
        const newTx: WalletTransaction = {
          id: tx.id,
          type: "deposit",
          amount: tx.amount,
          description,
          date: tx.created_at,
          balance_after: 0,
        };
        setTransactions((prev) => recomputeBalances([newTx, ...prev]));
      }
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

      // After any successful deposit, always re-sync bank status from the backend
      // so the UI reflects the real Dots configuration (no optimistic overrides).
      await loadAppBankStatus();
      setAddFundsOpen(false);
      loadTransactions();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Deposit failed";
      const needsAppAch =
        typeof message === "string" &&
        /no payment method registered|payment method.*registered/i.test(message);
      if (needsAppAch) {
        setAppBankConnected(false);
        setAddFundsOpen(false);
        setLinkAppAchOpen(true);
        toast({
          title: "Link app bank account first",
          description: "Your app needs a bank account linked to receive deposits. Complete the form to fix this.",
          variant: "destructive",
        });
        return;
      }
      toast({ title: "Deposit failed", description: getFriendlyDepositErrorMessage(message), variant: "destructive" });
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
      const tx = json.transaction;
      if (tx?.id != null && typeof tx.amount === "number" && tx.date) {
        const newTx: WalletTransaction = {
          id: tx.id,
          type: "withdrawal",
          amount: tx.amount,
          description: tx.description ?? "Withdrawal to bank account",
          date: tx.date,
          balance_after: 0,
        };
        setTransactions((prev) => recomputeBalances([newTx, ...prev]));
      }
      toast({ title: "Withdrawal initiated", description: `${formatCurrency(amount)} withdrawn from wallet` });
      setWithdrawOpen(false);
      loadTransactions();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Withdrawal failed";
      toast({ title: "Withdrawal failed", description: getFriendlyWithdrawalErrorMessage(message), variant: "destructive" });
    }
  };

  return (
    <PageLayout>
      <PageNavbar
        title={
          <div className="flex items-center gap-1">
            <Link href="/economy" className="text-gray-400 hover:text-gray-600 transition-colors">
              Economy
            </Link>
            <span className="text-gray-300 mx-0.5">/</span>
            <span>Wallet</span>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 text-xs border-[#E4E7EB] shadow-sm"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              <RefreshCw className={refreshing ? "h-3 w-3 animate-spin" : "h-3 w-3"} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 text-xs border-[#E4E7EB] shadow-sm"
              onClick={() => setWithdrawOpen(true)}
            >
              <ArrowDownRight className="h-3 w-3" />
              Withdraw
            </Button>
            <Button
              size="sm"
              className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
              onClick={() => {
                setAddFundsInitialAmount(undefined);
                setAddFundsOpen(true);
              }}
            >
              <Plus className="h-3 w-3" />
              Add Funds
            </Button>
          </div>
        }
      />
      <PageContent scrollable={false}>
        <div className="flex flex-col h-full gap-4">
          {/* Balance Hero + Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 flex-shrink-0">
            {/* Balance Hero */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Available Balance</p>
                  <p className="text-3xl font-bold text-foreground">
                    {formatCurrency(summary.balance)}
                    <span className="text-lg font-medium text-muted-foreground ml-1">
                      ({formatCurrency(summary.balance_pending ?? 0)} pending)
                    </span>
                  </p>
                </div>
                <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                  <Wallet size={16} className="text-gray-700" />
                </div>
              </div>
            </div>

            {/* Total Deposited */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Deposited</p>
                  <p className="text-2xl font-bold text-foreground">{formatCurrency(summary.total_deposited)}</p>
                </div>
                <div className="h-9 w-9 rounded-full bg-emerald-50 flex items-center justify-center">
                  <TrendingUp size={16} className="text-emerald-600" />
                </div>
              </div>
            </div>

            {/* Total Withdrawn */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Withdrawn</p>
                  <p className="text-2xl font-bold text-foreground">{formatCurrency(summary.total_withdrawn)}</p>
                </div>
                <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center">
                  <TrendingDown size={16} className="text-red-500" />
                </div>
              </div>
            </div>

            {/* Total Paid Out */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Paid Out</p>
                  <p className="text-2xl font-bold text-foreground">{formatCurrency(summary.total_paid_out)}</p>
                </div>
                <div className="h-9 w-9 rounded-full bg-blue-50 flex items-center justify-center">
                  <Banknote size={16} className="text-blue-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Receive deposits – app bank account status */}
          <div
            className={`rounded-xl p-4 shrink-0 flex items-center justify-between gap-4 ${appBankConnected
              ? "bg-emerald-50 border border-emerald-200"
              : "bg-amber-50/80 border border-amber-200"
              }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${appBankConnected ? "bg-emerald-100" : "bg-amber-100"
                  }`}
              >
                <Landmark
                  className={`h-4 w-4 ${appBankConnected ? "text-emerald-700" : "text-amber-700"
                    }`}
                />
              </div>
              <div>
                <p
                  className={`text-sm font-medium ${appBankConnected ? "text-emerald-900" : "text-amber-900"
                    }`}
                >
                  Receive bank transfer deposits
                </p>
                {appBankConnected ? (
                  <p className="text-xs font-semibold text-emerald-700">
                    Connected successfully
                  </p>
                ) : (
                  <p className="text-xs text-amber-700">
                    Link your app&apos;s bank account so deposits can be credited to your wallet.
                  </p>
                )}
              </div>
            </div>
            {!appBankConnected && (
              <Button
                variant="outline"
                size="sm"
                className="border-amber-300 text-amber-800 hover:bg-amber-100 shrink-0"
                onClick={() => setLinkAppAchOpen(true)}
              >
                Link app bank account
              </Button>
            )}
          </div>

          {/* Transaction History */}
          <div className="bg-white rounded-xl border border-[#E4E7EB] overflow-hidden flex flex-col flex-1 min-h-0">
            {/* Filters */}
            <div className="flex items-center gap-2 flex-wrap px-5 py-3 border-b border-[#E4E7EB] flex-shrink-0">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search transactions..."
                  className="h-8 w-48 pl-8 pr-3 rounded-lg text-xs bg-gray-100 text-gray-600 border-0 placeholder:text-gray-400 hover:bg-gray-200 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                />
              </div>

              {/* Type filter */}
              <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5 ml-auto">
                {([
                  { key: "all" as const, label: "All" },
                  { key: "deposit" as const, label: "Deposits" },
                  { key: "withdrawal" as const, label: "Withdrawals" },
                  { key: "payout" as const, label: "Payouts" },
                ]).map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setTypeFilter(key)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${typeFilter === key
                      ? "bg-white text-gray-900 shadow-sm"
                      : "text-gray-400 hover:text-gray-600"
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Selection bar: X selected - $total  Delete selected */}
            {selectedCount > 0 && (
              <div className="flex items-center justify-between gap-3 px-5 py-2.5 border-b border-[#E4E7EB] bg-gray-50 flex-shrink-0">
                <span className="text-sm text-gray-700">
                  {selectedCount} selected — {formatCurrency(selectedTotal)}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="text-sm text-red-600 hover:text-red-700 hover:underline font-medium disabled:opacity-50 disabled:pointer-events-none"
                    disabled={deletingSelected}
                    onClick={handleDeleteSelected}
                  >
                    {deletingSelected ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="animate-spin inline-block h-3 w-3 border-2 border-red-600 border-t-transparent rounded-full" />
                        Deleting…
                      </span>
                    ) : (
                      "Delete selected"
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Table Header */}
            <div className="grid grid-cols-[auto_auto_1fr_auto_auto_auto_auto] items-center gap-4 px-5 py-2.5 border-b border-[#E4E7EB] bg-gray-50/50 flex-shrink-0">
              <div className="w-8 flex justify-center">
                <Checkbox
                  aria-label="Select all"
                  checked={headerCheckboxChecked}
                  onCheckedChange={(checked) => {
                    if (checked === true) selectAllFiltered();
                    else clearSelection();
                  }}
                />
              </div>
              <div className="w-20 text-[11px] font-medium text-gray-400 uppercase tracking-wider">Type</div>
              <div className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Description</div>
              <div className="w-24 text-[11px] font-medium text-gray-400 uppercase tracking-wider text-right">Amount</div>
              <div className="w-24 text-[11px] font-medium text-gray-400 uppercase tracking-wider text-right">Date</div>
              <div className="w-24 text-[11px] font-medium text-gray-400 uppercase tracking-wider text-right">Balance</div>
              <div className="w-24 text-[11px] font-medium text-gray-400 uppercase tracking-wider">Status</div>
            </div>

            {/* Rows */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {filteredTransactions.length === 0 ? (
                <div className="py-20 text-center">
                  <p className="text-sm text-gray-400">
                    {searchQuery || typeFilter !== "all"
                      ? "No transactions match your filters"
                      : "No transactions yet"}
                  </p>
                </div>
              ) : (
                <div>
                  {filteredTransactions.map((tx) => {
                    const config = TYPE_CONFIG[tx.type];
                    const statusDisplay = getStatusDisplay(tx.status);
                    return (
                      <div
                        key={tx.id}
                        className="grid grid-cols-[auto_auto_1fr_auto_auto_auto_auto] items-center gap-4 px-5 py-3 hover:bg-gray-50/50 transition-colors border-b border-gray-50 last:border-b-0"
                      >
                        <div className="w-8 flex justify-center">
                          <Checkbox
                            aria-label={`Select ${config.label} ${formatCurrency(tx.amount)}`}
                            checked={selectedIds.has(tx.id)}
                            onCheckedChange={() => toggleSelection(tx.id)}
                            disabled={deletingSelected}
                          />
                        </div>
                        {/* Type badge */}
                        <div className="w-20">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                            <span className={`h-1.5 w-1.5 rounded-full ${config.dotColor}`} />
                            <span className={config.color}>{config.label}</span>
                          </span>
                        </div>

                        {/* Description */}
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-gray-900 truncate">{tx.description}</p>
                          {tx.freelancer_name && (
                            <p className="text-[11px] text-gray-400 truncate">{tx.freelancer_name}</p>
                          )}
                        </div>

                        {/* Amount */}
                        <p className={`w-24 text-[13px] font-semibold tabular-nums text-right ${config.color}`}>
                          {config.sign}{formatCurrency(tx.amount)}
                        </p>

                        {/* Date */}
                        <p className="w-24 text-[12px] text-gray-400 text-right tabular-nums">
                          {formatDate(tx.date)}
                        </p>

                        {/* Balance after */}
                        <p className="w-24 text-[12px] text-gray-500 font-medium text-right tabular-nums">
                          {formatCurrency(tx.balance_after)}
                        </p>

                        {/* Status */}
                        <div className="w-24">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${statusDisplay.className}`}>
                            {statusDisplay.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dots transfer lookup: who initiated each transfer (for cross-reference with dots.dev dashboard) */}
        <div className="bg-white rounded-xl border border-[#E4E7EB] overflow-hidden flex flex-col">
          <button
            type="button"
            onClick={() => setAdminTransfersOpen((o) => !o)}
            className="flex items-center gap-2 px-5 py-3 border-b border-[#E4E7EB] hover:bg-gray-50/50 text-left w-full"
          >
            {adminTransfersOpen ? (
              <ChevronDown className="h-4 w-4 text-gray-500 shrink-0" />
            ) : (
              <ChevronRight className="h-4 w-4 text-gray-500 shrink-0" />
            )}
            <User className="h-4 w-4 text-gray-500 shrink-0" />
            <span className="text-sm font-medium text-gray-900">Who initiated each transfer (Dots dashboard lookup)</span>
          </button>
          {adminTransfersOpen && (
            <div className="p-4">
              {adminTransfersLoading ? (
                <p className="text-sm text-gray-500">Loading…</p>
              ) : adminTransfers.length === 0 ? (
                <p className="text-sm text-gray-500">No transfers to show.</p>
              ) : (
                <div className="overflow-x-auto -mx-2">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="py-2 px-2 text-[11px] font-medium text-gray-500 uppercase tracking-wider">Dots transfer ID</th>
                        <th className="py-2 px-2 text-[11px] font-medium text-gray-500 uppercase tracking-wider">Type</th>
                        <th className="py-2 px-2 text-[11px] font-medium text-gray-500 uppercase tracking-wider">Method</th>
                        <th className="py-2 px-2 text-[11px] font-medium text-gray-500 uppercase tracking-wider text-right">Amount</th>
                        <th className="py-2 px-2 text-[11px] font-medium text-gray-500 uppercase tracking-wider">User</th>
                        <th className="py-2 px-2 text-[11px] font-medium text-gray-500 uppercase tracking-wider text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminTransfers.map((t) => (
                        <tr key={`${t.type}-${t.id}`} className="border-b border-gray-50 last:border-b-0">
                          <td className="py-2 px-2 text-xs font-mono text-gray-600 truncate max-w-[180px]" title={t.dots_transfer_id ?? t.id}>
                            {t.dots_transfer_id || "—"}
                          </td>
                          <td className="py-2 px-2">
                            <span className={`text-xs font-medium ${t.type === "deposit" ? "text-emerald-700" : "text-red-600"}`}>
                              {t.type === "deposit" ? "Deposit" : "Withdrawal"}
                            </span>
                          </td>
                          <td
                            className="py-2 px-2 text-xs text-gray-700 max-w-[200px] truncate"
                            title={
                              t.type === "deposit"
                                ? t.method_label ?? t.method ?? "—"
                                : "—"
                            }
                          >
                            {t.type === "deposit" ? t.method_label ?? t.method ?? "—" : "—"}
                          </td>
                          <td className="py-2 px-2 text-xs font-medium tabular-nums text-right">
                            {t.type === "deposit" ? "+" : "-"}
                            {formatCurrency(t.amount_cents / 100)}
                          </td>
                          <td className="py-2 px-2 text-xs text-gray-700">
                            {t.user_name || t.user_email || "—"}
                          </td>
                          <td className="py-2 px-2 text-xs text-gray-500 text-right tabular-nums">
                            {formatDate(t.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modals */}
        <AddFundsModal
          isOpen={addFundsOpen}
          initialAmount={addFundsInitialAmount}
          onClose={() => {
            setAddFundsOpen(false);
            setAddFundsInitialAmount(undefined);
          }}
          onSubmit={handleAddFunds}
          onCardDepositSuccess={(transaction: CardDepositTransaction) => {
            if (transaction?.id != null && typeof transaction.amount === "number" && transaction.created_at) {
              const newTx: WalletTransaction = {
                id: transaction.id,
                type: "deposit",
                amount: transaction.amount,
                description: transaction.note
                  ? `${transaction.note} (Card)`
                  : "Deposit via Card",
                date: transaction.created_at,
                balance_after: 0,
                status: transaction.status,
              };
              setTransactions((prev) => recomputeBalances([newTx, ...prev]));
            }
            toast({ title: "Funds added", description: `${formatCurrency(transaction?.amount ?? 0)} deposited to wallet` });
            setAddFundsOpen(false);
            loadTransactions();
          }}
          fundingSources={fundingSources}
          onRefreshFundingSources={loadFundingSources}
          onRemoveFundingSource={async (id) => {
            const res = await apiFetch(`/api/wallet/funding-sources/${id}`, { method: "DELETE" });
            if (!res.ok) {
              const json = await res.json().catch(() => ({}));
              throw new Error(json.message ?? json.error ?? "Failed to remove payment method");
            }
            await loadFundingSources();
            toast({ title: "Payment method removed", description: "It has been removed from your wallet." });
          }}
          onOpenLinkAppAch={() => {
            setAddFundsOpen(false);
            setLinkAppAchOpen(true);
          }}
          appBankConnected={appBankConnected}
        />
        <WithdrawModal
          isOpen={withdrawOpen}
          onClose={() => setWithdrawOpen(false)}
          onSubmit={handleWithdraw}
          walletBalance={summary.balance}
        />
        <LinkAppAchModal
          isOpen={linkAppAchOpen}
          onClose={() => setLinkAppAchOpen(false)}
          onSuccess={() => {
            // Show connected immediately so the user sees "Connected successfully"
            // in the Add Funds modal and the banner. We do not refetch status here
            // so we don't overwrite with false (e.g. if Dots GET is delayed).
            setAppBankConnected(true);
          }}
        />
      </PageContent>
    </PageLayout>
  );
}

export default function WalletPage() {
  return (
    <Suspense fallback={<PageLayout><PageContent><div className="p-6 text-sm text-gray-500">Loading wallet...</div></PageContent></PageLayout>}>
      <WalletPageContent />
    </Suspense>
  );
}
