"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { PayoutLinesTable } from "./payout-lines-table";
const EarningsChart = dynamic(
  () => import("./earnings-chart").then((m) => m.EarningsChart),
  { ssr: false },
);
import { TimeFilterSelect, getDateRange } from "./time-filter-select";
import type { TimeFilter } from "./time-filter-select";
import { FreelancerWalletSummary, PayoutLineWithDetails } from "@/lib/types/economy.types";
import { formatCurrency } from "@/lib/economy/wage-calculator";
import { Briefcase, DollarSign, Clock, Wallet, AlertCircle, FileText, ArrowDownRight } from "lucide-react";
import type { PermissionKey } from "@/lib/permissions/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { WithdrawModal, type WithdrawFormData } from "./withdraw-modal";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { FreelancerOnboardingModal } from "@/components/onboarding/freelancer/freelancer-onboarding-modal";

interface WithdrawTx {
  id: string;
  amount: number;
  date: string;
  status?: string;
}

interface FreelancerEconomyDashboardProps {
  wallet: FreelancerWalletSummary | null;
  walletPayoutLines: PayoutLineWithDetails[];
  completedVideos: any[];
  loading: boolean;
  onViewVideo: (videoId: string) => void;
  can: (key: PermissionKey) => boolean;
  projectId: string;
  /** From /economy?projectId=&payoutLineId= */
  highlightPayoutLineId?: string;
}

export function FreelancerEconomyDashboard({
  wallet,
  walletPayoutLines,
  completedVideos,
  loading,
  onViewVideo,
  can,
  projectId,
  highlightPayoutLineId,
}: FreelancerEconomyDashboardProps) {
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("this_month");
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [totalWithdrawn, setTotalWithdrawn] = useState(0);
  const [withdrawTransactions, setWithdrawTransactions] = useState<WithdrawTx[]>([]);
  const [showPayoutOnboarding, setShowPayoutOnboarding] = useState(false);
  const [payoutMethodOverride, setPayoutMethodOverride] = useState<string | null>(null);
  const { toast } = useToast();
  const currency = wallet?.currency || "USD";

  // Load total withdrawn from the wallet transactions API so that
  // Total Lifetime Paid / Available balance are net of withdrawals
  // and remain correct after a full page refresh.
  useEffect(() => {
    let cancelled = false;

    const loadWithdrawals = async () => {
      try {
        const res = await apiFetch(`/api/wallet/transactions?t=${Date.now()}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        const list = Array.isArray(json.transactions) ? json.transactions : [];
        const withdrawals: WithdrawTx[] = list
          .filter((t: any) => t && t.type === "withdrawal")
          .filter((t: any) => {
            const status = (t?.status ?? "").toString().toLowerCase();
            return status !== "failed" && status !== "canceled";
          })
          .map((t: any, index: number) => ({
            id: (t.id as string) ?? `w-${index}`,
            amount: typeof t.amount === "number" ? t.amount : Number(t.amount) || 0,
            date: (t.date as string) ?? (t.created_at as string) ?? new Date().toISOString(),
            status: typeof t.status === "string" ? t.status : undefined,
          }));
        const withdrawn = withdrawals.reduce((sum, t) => sum + Math.max(0, t.amount), 0);
        if (!cancelled) {
          setTotalWithdrawn(withdrawn);
          setWithdrawTransactions(withdrawals);
        }
      } catch {
        if (!cancelled) {
          setTotalWithdrawn(0);
          setWithdrawTransactions([]);
        }
      }
    };

    loadWithdrawals();

    return () => {
      cancelled = true;
    };
  }, []);

  const payoutMethodLabel = useMemo(() => {
    const source = payoutMethodOverride ?? wallet?.payout_method ?? "";
    const raw = source.toString().trim().toLowerCase();
    if (!raw) return "Not set";
    if (raw === "bank") return "Bank transfer";
    if (raw === "paypal") return "PayPal";
    if (raw === "venmo") return "Venmo";
    if (raw === "cashapp") return "Cash App";
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [wallet?.payout_method, payoutMethodOverride]);

  const hasPayoutMethod = payoutMethodLabel !== "Not set";

  // Fallback task earnings from completed videos (for chart when wallet payout lines are empty)
  const fallbackTaskEarnings = useMemo(() => {
    return completedVideos
      .filter((v) => typeof (v as { payout_amount?: number }).payout_amount === "number" && (v as { payout_amount: number }).payout_amount > 0)
      .map((v) => ({
        completedAt: v.completed_at || v.updated_at,
        amount: (v as { payout_amount: number }).payout_amount,
        status: (v as { payout_status?: string }).payout_status,
      }))
      .filter((t) => t.completedAt);
  }, [completedVideos]);

  // Derive wallet stats from payout lines when available (so My Earnings matches payout statuses)
  const effectiveWallet = useMemo((): FreelancerWalletSummary | null => {
    const pendingApprovalFromLines = walletPayoutLines
      .filter((l) => l.status === "pending_approval")
      .reduce((s, l) => s + (l.amount || 0), 0);

    const approvedAwaitingPayoutFromLines = walletPayoutLines
      .filter(
        (l) =>
          l.status === "approved_unpaid" ||
          l.status === "pending_payout" ||
          l.status === "link_sent",
      )
      .reduce((s, l) => s + (l.amount || 0), 0);

    const totalLifetimePaidFromLines = walletPayoutLines
      .filter((l) => l.status === "paid")
      .reduce((s, l) => s + (l.amount || 0), 0);

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // Use paid_at for "earned this month" when available (payment date), else created_at.
    // This ensures only actually paid amounts contribute to the "Earned This Month" stat.
    const earnedThisMonthFromLines = walletPayoutLines
      .filter((l) => {
        if (l.status !== "paid") return false;
        const dateStr = l.paid_at || l.completed_at || l.created_at;
        return dateStr ? new Date(dateStr) >= startOfMonth : false;
      })
      .reduce((s, l) => s + (l.amount || 0), 0);

    // When we have payout lines, always treat them as the source of truth for wallet stats.
    if (walletPayoutLines.length > 0) {
      return {
        earned_this_month: earnedThisMonthFromLines,
        pending_approval: pendingApprovalFromLines,
        approved_awaiting_payout: approvedAwaitingPayoutFromLines,
        paid_this_month: earnedThisMonthFromLines,
        total_lifetime_paid: Math.max(0, totalLifetimePaidFromLines - totalWithdrawn),
        currency,
      };
    }

    // If there are no payout lines yet, derive stats from completed videos' payout status.
    // This ensures pending amounts appear under Pending Approval without inflating earnings.
    type VideoWithPayoutMeta = {
      payout_amount?: number;
      payout_status?: string;
      completed_at?: string;
      updated_at?: string;
    };

    const videosWithAmounts = (completedVideos as VideoWithPayoutMeta[]).filter(
      (v) => typeof v.payout_amount === "number" && (v.payout_amount ?? 0) > 0,
    );

    const pendingFromVideos = videosWithAmounts
      .filter((v) => v.payout_status === "pending_approval")
      .reduce((s, v) => s + (v.payout_amount || 0), 0);

    const awaitingFromVideos = videosWithAmounts
      .filter(
        (v) => v.payout_status === "pending_payout" || v.payout_status === "link_sent",
      )
      .reduce((s, v) => s + (v.payout_amount || 0), 0);

    const totalPaidFromVideos = videosWithAmounts
      .filter((v) => v.payout_status === "paid")
      .reduce((s, v) => s + (v.payout_amount || 0), 0);

    const paidThisMonthFromVideos = videosWithAmounts
      .filter((v) => {
        if (v.payout_status !== "paid") return false;
        const dateStr = v.completed_at || v.updated_at;
        return dateStr ? new Date(dateStr) >= startOfMonth : false;
      })
      .reduce((s, v) => s + (v.payout_amount || 0), 0);

    return {
      earned_this_month: paidThisMonthFromVideos,
      pending_approval: pendingFromVideos,
      approved_awaiting_payout: awaitingFromVideos,
      paid_this_month: paidThisMonthFromVideos,
      total_lifetime_paid: Math.max(0, totalPaidFromVideos - totalWithdrawn),
      currency,
    };
  }, [walletPayoutLines, completedVideos, currency, totalWithdrawn]);

  const pendingAmount = (effectiveWallet?.pending_approval || 0) + (effectiveWallet?.approved_awaiting_payout || 0);

  const pendingLines = useMemo(
    () => walletPayoutLines.filter((l) => l.status === "pending_approval" || l.status === "approved_unpaid"),
    [walletPayoutLines],
  );

  const pendingTotal = useMemo(
    () => pendingLines.reduce((sum, l) => sum + (l.amount || 0), 0),
    [pendingLines],
  );

  // Filter completed videos by time range
  const filteredCompletedVideos = useMemo(() => {
    const { start, end } = getDateRange(timeFilter);
    return completedVideos.filter((v) => {
      const d = new Date(v.completed_at || v.updated_at);
      return d >= start && d <= end;
    });
  }, [completedVideos, timeFilter]);

  // Match completed videos with their payout amounts and review status
  // (from wallet lines when available, with backend payout_amount as fallback)
  const tasksWithEarnings = useMemo(() => {
    const metaByVideo = new Map<
      string,
      {
        amount: number;
        hasPendingApproval: boolean;
        hasAwaitingClaim: boolean;
        hasPaid: boolean;
      }
    >();

    walletPayoutLines.forEach((l) => {
      if (l.video_id) {
        const current = metaByVideo.get(l.video_id) ?? {
          amount: 0,
          hasPendingApproval: false,
          hasAwaitingClaim: false,
          hasPaid: false,
        };
        const amount = (l.amount || 0) + current.amount;
        const hasPendingApproval =
          current.hasPendingApproval || l.status === "pending_approval";
        const hasAwaitingClaim =
          current.hasAwaitingClaim ||
          l.status === "pending_payout" ||
          l.status === "link_sent";
        const hasPaid = current.hasPaid || l.status === "paid";
        metaByVideo.set(l.video_id, {
          amount,
          hasPendingApproval,
          hasAwaitingClaim,
          hasPaid,
        });
      }
    });

    return filteredCompletedVideos.map((v) => {
      const meta = metaByVideo.get(v.id);
      const fromWallet = meta?.amount ?? 0;
      const fromBackend = typeof (v as { payout_amount?: number }).payout_amount === 'number'
        ? (v as { payout_amount: number }).payout_amount
        : 0;
      const amount = fromWallet > 0 ? fromWallet : fromBackend;
      const payoutStatus = (v as { payout_status?: string }).payout_status;
      const isAwaitingClaimStatus =
        payoutStatus === "pending_payout" || payoutStatus === "link_sent";
      const isPendingApproval =
        payoutStatus === "pending_approval" ||
        (!!meta && meta.hasPendingApproval && !meta.hasPaid);
      const isAwaitingClaim =
        isAwaitingClaimStatus ||
        (!!meta && meta.hasAwaitingClaim && !meta.hasPaid && !isPendingApproval);
      return {
        id: v.id,
        title: v.title,
        completedAt: v.completed_at || v.updated_at,
        amount,
        isPendingApproval,
        isAwaitingClaim,
      };
    });
  }, [filteredCompletedVideos, walletPayoutLines]);

  const periodTaskTotal = tasksWithEarnings.reduce((sum, t) => sum + t.amount, 0);

  const withdrawableBalance = effectiveWallet?.total_lifetime_paid ?? 0;

  const recentWithdrawals = useMemo(
    () =>
      [...withdrawTransactions]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 5),
    [withdrawTransactions],
  );

  const recentWithdrawalsTotal = useMemo(
    () => recentWithdrawals.reduce((sum, t) => sum + Math.max(0, t.amount), 0),
    [recentWithdrawals],
  );

  const handleWithdraw = async (data: WithdrawFormData) => {
    const amount = Number(data.amount);
    try {
      const res = await apiFetch("/api/wallet/freelancer-withdraw-dots", {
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
      // Optimistically bump total withdrawn so the balance reflects the new withdrawal
      setTotalWithdrawn((prev) => prev + amount);
      toast({
        title: "Withdrawal initiated",
        description: `${formatCurrency(amount, currency)} withdrawal requested`,
      });
      setWithdrawOpen(false);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Withdrawal failed";
      toast({ title: "Withdrawal failed", description: message, variant: "destructive" });
    }
  };

  return (
    <div className="flex flex-col h-full gap-4 overflow-hidden">
      {/* Top bar: pending payouts + Withdraw button / Payout method */}
      <div className="flex items-start justify-between gap-4">
        {pendingLines.length > 0 && (
          <div className="flex-1 max-w-md">
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-blue-600 shrink-0" />
              <p className="text-sm font-medium text-blue-800">
                {pendingLines.length} pending payout{pendingLines.length !== 1 ? "s" : ""} totalling{" "}
                {formatCurrency(pendingTotal, currency)}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 ml-auto">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs border-gray-200 shadow-sm"
            onClick={() => setWithdrawOpen(true)}
            disabled={withdrawableBalance <= 0 || !hasPayoutMethod}
          >
            <ArrowDownRight className="h-3.5 w-3.5" />
            Withdraw
          </Button>
          <div className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs">
            <Wallet className="h-3.5 w-3.5 text-gray-500" />
            <span className="text-gray-600">Payout method</span>
            {hasPayoutMethod ? (
              <span className="font-semibold text-gray-900">
                {payoutMethodLabel}
              </span>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                onClick={() => setShowPayoutOnboarding(true)}
              >
                Connect payout method
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Stat cards */}
      {can("wallet_view_stats") && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Earned This Month</p>
                <p className="text-2xl font-bold text-foreground">{formatCurrency(effectiveWallet?.earned_this_month ?? 0, currency)}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                <DollarSign size={16} className="text-muted-foreground" />
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Pending Approval</p>
                <p className="text-2xl font-bold text-foreground">{formatCurrency(effectiveWallet?.pending_approval ?? 0, currency)}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                <Clock size={16} className="text-muted-foreground" />
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Awaiting Payout</p>
                <p className="text-2xl font-bold text-foreground">{formatCurrency(effectiveWallet?.approved_awaiting_payout ?? 0, currency)}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                <Wallet size={16} className="text-muted-foreground" />
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Lifetime Paid</p>
                <p className="text-2xl font-bold text-foreground">{formatCurrency(effectiveWallet?.total_lifetime_paid ?? 0, currency)}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                <Briefcase size={16} className="text-muted-foreground" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Earnings chart + Withdraw list side by side */}
      {can("wallet_view_chart") && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,0.3fr)] gap-4">
          <EarningsChart
            payoutLines={walletPayoutLines}
            fallbackTaskEarnings={fallbackTaskEarnings}
          />

          <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 flex items-center justify-between border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                  <Wallet size={16} className="text-muted-foreground" />
                </div>
                <div>
                  <h3 className="text-base font-semibold">Withdraw History</h3>
                  <p className="text-xs text-muted-foreground">Recent withdrawals from your wallet</p>
                </div>
              </div>
              {recentWithdrawals.length > 0 && (
                <div className="ml-auto text-xs font-semibold text-blue-600">
                  Total amount: {formatCurrency(recentWithdrawalsTotal, currency)}
                </div>
              )}
            </div>
            <div className="flex-1 overflow-y-auto">
              {recentWithdrawals.length === 0 ? (
                <div className="px-6 py-8 text-sm text-gray-500">
                  No withdrawals yet.
                </div>
              ) : (
                <div className="px-2 pb-2">
                  <Table>
                    <TableHeader className="[&_tr]:border-b-0">
                      <TableRow className="bg-muted/50">
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="[&_tr]:border-0">
                      {recentWithdrawals.map((tx) => (
                        <TableRow key={tx.id}>
                          <TableCell className="text-sm font-medium text-gray-900">
                            {formatCurrency(tx.amount, currency)}
                          </TableCell>
                          <TableCell className="text-sm capitalize text-gray-700">
                            {(tx.status ?? "pending").toString().replace(/_/g, " ")}
                          </TableCell>
                          <TableCell className="text-sm text-gray-500">
                            {new Date(tx.date).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tasks breakdown + Payment history — side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0">
        {can("wallet_view_tasks") && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 flex items-center justify-between border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                  <Briefcase size={16} className="text-muted-foreground" />
                </div>
                <div>
                  <h3 className="text-base font-semibold">Completed Tasks</h3>
                  <p className="text-xs text-blue-600">
                    {tasksWithEarnings.length} task{tasksWithEarnings.length !== 1 ? "s" : ""} ·{" "}
                    {formatCurrency(periodTaskTotal, currency)} earned
                  </p>
                </div>
              </div>
              <TimeFilterSelect value={timeFilter} onChange={setTimeFilter} />
            </div>
            <div className="flex-1 overflow-y-auto">
              {tasksWithEarnings.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-sm text-gray-500">No completed tasks in this period</p>
                </div>
              ) : (
                <div className="px-2 pb-2">
                  <Table>
                    <TableHeader className="[&_tr]:border-b-0">
                      <TableRow className="bg-muted/50">
                        <TableHead>Project</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="[&_tr]:border-0">
                      {tasksWithEarnings.map((task) => (
                        <TableRow
                          key={task.id}
                          className="cursor-pointer hover:bg-transparent"
                          onClick={() => onViewVideo(task.id)}
                        >
                          <TableCell className="text-sm font-medium text-gray-900">
                            {task.title}
                          </TableCell>
                          <TableCell className="text-right text-sm font-medium text-gray-900">
                            {task.amount > 0 ? formatCurrency(task.amount, currency) : "—"}
                          </TableCell>
                          <TableCell className="text-sm">
                            {task.isPendingApproval && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium text-amber-700 bg-amber-100">
                                Pending
                              </span>
                            )}
                            {!task.isPendingApproval && task.isAwaitingClaim && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium text-violet-700 bg-violet-100">
                                Awaiting claim
                              </span>
                            )}
                            {!task.isPendingApproval && !task.isAwaitingClaim && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium text-gray-800 bg-gray-100">
                                Paid
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-gray-500">
                            {new Date(task.completedAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        )}

        {can("wallet_view_history") && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 flex items-center justify-between border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                  <FileText size={16} className="text-muted-foreground" />
                </div>
                <div>
                  <h3 className="text-base font-semibold">Payment History</h3>
                  <p className="text-xs text-muted-foreground">
                    {walletPayoutLines.length} payout{walletPayoutLines.length !== 1 ? "s" : ""} total
                  </p>
                </div>
              </div>
              {walletPayoutLines.length > 0 && (
                <div className="flex items-center gap-3">
                  {(() => {
                    const pending = walletPayoutLines.filter((l) => l.status === "pending_approval").length;
                    const approved = walletPayoutLines.filter((l) => l.status === "approved_unpaid" || l.status === "pending_payout" || l.status === "link_sent").length;
                    const paid = walletPayoutLines.filter((l) => l.status === "paid").length;
                    return (
                      <>
                        {pending > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">
                            <span className="h-2 w-2 rounded-full bg-gray-300" />
                            {pending} pending
                          </span>
                        )}
                        {approved > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-blue-600">
                            <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                            {approved} approved
                          </span>
                        )}
                        {paid > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-gray-900">
                            <span className="h-2 w-2 rounded-full bg-gray-900" />
                            {paid} paid
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
            {walletPayoutLines.some((l) => l.status === "link_sent") && (
              <div className="px-6 py-3 border-b border-amber-100 bg-amber-50/80 text-sm text-amber-950">
                <span className="font-medium">Action required:</span> a secure payment link was sent for one or more
                rows below. Use <span className="font-medium">Open claim link</span> to complete payout with our
                payment partner.
              </div>
            )}
            <div className="flex-1 overflow-y-auto">
              {walletPayoutLines.length === 0 ? (
                <div className="text-center py-16">
                  <p className="text-sm text-gray-500">No payment history yet</p>
                  <p className="text-xs text-gray-400 mt-1">Completed tasks will appear here once processed</p>
                </div>
              ) : (
                <PayoutLinesTable
                  payoutLines={walletPayoutLines}
                  selectedIds={[]}
                  onSelectChange={() => { }}
                  onApprove={() => { }}
                  onDeny={() => { }}
                  onPayout={() => { }}
                  onViewVideo={onViewVideo}
                  showActions={false}
                  viewType="history"
                  borderless={true}
                  hideFreelancerColumn={true}
                  projectId={projectId}
                  freelancerClaimEnabled
                  highlightPayoutLineId={highlightPayoutLineId}
                />
              )}
            </div>
          </div>
        )}
      </div>

      <WithdrawModal
        isOpen={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        onSubmit={handleWithdraw}
        walletBalance={withdrawableBalance}
      />

      <FreelancerOnboardingModal
        open={showPayoutOnboarding}
        token=""
        projectName={null}
        initialStatus={{ steps: { name: true, avatar: true, bankDetails: Boolean(wallet?.payout_method) } }}
        initialStep={3}
        onComplete={() => setShowPayoutOnboarding(false)}
        onClose={() => setShowPayoutOnboarding(false)}
        onAcceptInvitation={async () => { }}
        payoutOnly
        onPayoutMethodConnected={(method) => {
          setPayoutMethodOverride(method);
          setShowPayoutOnboarding(false);
        }}
      />
    </div>
  );
}
