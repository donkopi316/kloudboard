"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Plus, ArrowDownRight, ArrowUpRight, Wallet, Search, Banknote, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { AddFundsModal, type AddFundsFormData } from "@/components/economy/add-funds-modal";
import { WithdrawModal, type WithdrawFormData } from "@/components/economy/withdraw-modal";
import { computeWalletSummary } from "@/lib/mock-data/wallet";
import type { WalletTransaction, WalletTransactionType } from "@/lib/types/wallet.types";
import { ECONOMY_DEEP_LINK, buildEconomyPath } from "@/lib/economy/deep-links";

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

const TYPE_CONFIG: Record<WalletTransactionType, { label: string; color: string; dotColor: string; sign: string }> = {
  deposit: { label: "Deposit", color: "text-emerald-700", dotColor: "bg-emerald-500", sign: "+" },
  withdrawal: { label: "Withdrawal", color: "text-red-600", dotColor: "bg-red-400", sign: "-" },
  payout: { label: "Payout", color: "text-blue-700", dotColor: "bg-blue-400", sign: "-" },
};

export default function WalletPage() {
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [addFundsOpen, setAddFundsOpen] = useState(false);
  const [addFundsInitialAmount, setAddFundsInitialAmount] = useState<string | undefined>(undefined);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | WalletTransactionType>("all");

  const summary = useMemo(() => computeWalletSummary(transactions), [transactions]);

  // Same deep-link contract as /economy: land on My Earnings with payout context
  useEffect(() => {
    if (searchParams.get("addFunds") === "1") return;
    const pid = searchParams.get(ECONOMY_DEEP_LINK.PROJECT_ID)?.trim();
    if (!pid) return;
    const plid = searchParams.get(ECONOMY_DEEP_LINK.PAYOUT_LINE_ID)?.trim();
    router.replace(buildEconomyPath(pid, plid || undefined));
  }, [searchParams, router]);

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

  const handleAddFunds = (data: AddFundsFormData) => {
    const amount = Number(data.amount);
    const methodLabel = data.method === "bank_transfer" ? "Bank Transfer" : "Card";
    const newTx: WalletTransaction = {
      id: `wt-${Date.now()}`,
      type: "deposit",
      amount,
      description: data.note ? `${data.note} (${methodLabel})` : `Deposit via ${methodLabel}`,
      date: new Date().toISOString(),
      balance_after: summary.balance + amount,
    };
    setTransactions((prev) => [newTx, ...prev]);
    toast({ title: "Funds added", description: `${formatCurrency(amount)} deposited to wallet` });
    setAddFundsOpen(false);
  };

  const handleWithdraw = (data: WithdrawFormData) => {
    const amount = Number(data.amount);
    const newTx: WalletTransaction = {
      id: `wt-${Date.now()}`,
      type: "withdrawal",
      amount,
      description: data.note || "Withdrawal to bank account",
      date: new Date().toISOString(),
      balance_after: summary.balance - amount,
    };
    setTransactions((prev) => [newTx, ...prev]);
    toast({ title: "Withdrawal initiated", description: `${formatCurrency(amount)} withdrawn from wallet` });
    setWithdrawOpen(false);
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
              onClick={() => setWithdrawOpen(true)}
            >
              <ArrowDownRight className="h-3 w-3" />
              Withdraw
            </Button>
            <Button
              size="sm"
              className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
              onClick={() => setAddFundsOpen(true)}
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
            <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Available Balance</p>
                  <p className="text-3xl font-bold text-foreground">{formatCurrency(summary.balance)}</p>
                </div>
                <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                  <Wallet size={16} className="text-gray-700" />
                </div>
              </div>
            </div>

            {/* Total Deposited */}
            <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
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
            <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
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
            <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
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
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      typeFilter === key
                        ? "bg-white text-gray-900 shadow-sm"
                        : "text-gray-400 hover:text-gray-600"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Table Header */}
            <div className="grid grid-cols-[auto_1fr_auto_auto_auto] items-center gap-4 px-5 py-2.5 border-b border-[#E4E7EB] bg-gray-50/50 flex-shrink-0">
              <div className="w-20 text-[11px] font-medium text-gray-400 uppercase tracking-wider">Type</div>
              <div className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Description</div>
              <div className="w-24 text-[11px] font-medium text-gray-400 uppercase tracking-wider text-right">Amount</div>
              <div className="w-24 text-[11px] font-medium text-gray-400 uppercase tracking-wider text-right">Date</div>
              <div className="w-24 text-[11px] font-medium text-gray-400 uppercase tracking-wider text-right">Balance</div>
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
                    return (
                      <div
                        key={tx.id}
                        className="grid grid-cols-[auto_1fr_auto_auto_auto] items-center gap-4 px-5 py-3 hover:bg-gray-50/50 transition-colors border-b border-gray-50 last:border-b-0"
                      >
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
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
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
          /* Mock wallet: no ACH link flow on this route; allow bank transfer in the form. */
          appBankConnected
        />
        <WithdrawModal
          isOpen={withdrawOpen}
          onClose={() => setWithdrawOpen(false)}
          onSubmit={handleWithdraw}
          walletBalance={summary.balance}
        />
      </PageContent>
    </PageLayout>
  );
}
