"use client";

import { useMemo, useState } from "react";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { PayoutLinesTable } from "./payout-lines-table";
import { EarningsChart } from "./earnings-chart";
import { TimeFilterSelect, getDateRange } from "./time-filter-select";
import type { TimeFilter } from "./time-filter-select";
import { FreelancerWalletSummary, PayoutLineWithDetails } from "@/lib/types/economy.types";
import { formatCurrency } from "@/lib/economy/wage-calculator";
import { Briefcase, DollarSign, Clock, Wallet, AlertCircle } from "lucide-react";

interface FreelancerEconomyDashboardProps {
  wallet: FreelancerWalletSummary | null;
  walletPayoutLines: PayoutLineWithDetails[];
  completedVideos: any[];
  loading: boolean;
  onViewVideo: (videoId: string) => void;
}

export function FreelancerEconomyDashboard({
  wallet,
  walletPayoutLines,
  completedVideos,
  loading,
  onViewVideo,
}: FreelancerEconomyDashboardProps) {
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("this_month");
  const pendingAmount = (wallet?.pending_approval || 0) + (wallet?.approved_awaiting_payout || 0);
  const currency = wallet?.currency || "USD";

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

  // Match completed videos with their payout amounts
  const tasksWithEarnings = useMemo(() => {
    const linesByVideo = new Map<string, number>();
    walletPayoutLines.forEach((l) => {
      if (l.video_id) {
        linesByVideo.set(l.video_id, (linesByVideo.get(l.video_id) || 0) + (l.amount || 0));
      }
    });

    return filteredCompletedVideos.map((v) => ({
      id: v.id,
      title: v.title,
      completedAt: v.completed_at || v.updated_at,
      amount: linesByVideo.get(v.id) || 0,
    }));
  }, [filteredCompletedVideos, walletPayoutLines]);

  const periodTaskTotal = tasksWithEarnings.reduce((sum, t) => sum + t.amount, 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-50/50">
      <div className="px-8 py-8 space-y-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-gray-900">My Earnings</h1>
          <p className="text-sm text-gray-500">Track your projects, earnings, and payment history</p>
        </div>

        {/* Pending payouts banner */}
        {pendingLines.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
            <p className="text-sm font-medium text-amber-800">
              {pendingLines.length} pending payout{pendingLines.length !== 1 ? "s" : ""} totalling{" "}
              {formatCurrency(pendingTotal, currency)}
            </p>
          </div>
        )}

        {/* Stat cards */}
        <StatGrid columns={4}>
          <StatCard
            label="Earned This Month"
            value={formatCurrency(wallet?.earned_this_month || 0, currency)}
            icon={DollarSign}
            gradient="from-emerald-500/10 to-green-500/10"
          />
          <StatCard
            label="Pending Approval"
            value={formatCurrency(wallet?.pending_approval || 0, currency)}
            icon={Clock}
            gradient="from-amber-500/10 to-yellow-500/10"
          />
          <StatCard
            label="Awaiting Payout"
            value={formatCurrency(wallet?.approved_awaiting_payout || 0, currency)}
            icon={Wallet}
            gradient="from-purple-500/10 to-violet-500/10"
          />
          <StatCard
            label="Total Lifetime Paid"
            value={formatCurrency(wallet?.total_lifetime_paid || 0, currency)}
            icon={Briefcase}
            gradient="from-blue-500/10 to-cyan-500/10"
          />
        </StatGrid>

        {/* Earnings chart */}
        <EarningsChart payoutLines={walletPayoutLines} />

        {/* Tasks breakdown */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-5 flex items-center justify-between border-b border-gray-100">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                <Briefcase size={16} className="text-muted-foreground" />
              </div>
              <div>
                <h3 className="text-base font-semibold">Completed Tasks</h3>
                <p className="text-xs text-muted-foreground">
                  {tasksWithEarnings.length} task{tasksWithEarnings.length !== 1 ? "s" : ""} &middot;{" "}
                  {formatCurrency(periodTaskTotal, currency)} earned
                </p>
              </div>
            </div>
            <TimeFilterSelect value={timeFilter} onChange={setTimeFilter} />
          </div>
          <div>
            {tasksWithEarnings.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-sm text-gray-500">No completed tasks in this period</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {tasksWithEarnings.map((task) => (
                  <div
                    key={task.id}
                    className="px-6 py-3.5 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors"
                    onClick={() => onViewVideo(task.id)}
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-900">{task.title}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(task.completedAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                    <p className="text-sm font-medium text-gray-900">
                      {task.amount > 0 ? formatCurrency(task.amount, currency) : "—"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Payment history */}
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Payment History</h2>
          {walletPayoutLines.length === 0 ? (
            <div className="text-center py-16 bg-gray-50 rounded-xl">
              <p className="text-gray-500">No payment history yet</p>
            </div>
          ) : (
            <div className="bg-gray-50 rounded-xl overflow-hidden">
              <PayoutLinesTable
                payoutLines={walletPayoutLines}
                selectedIds={[]}
                onSelectChange={() => {}}
                onApprove={() => {}}
                onDeny={() => {}}
                onPayout={() => {}}
                onViewVideo={onViewVideo}
                showActions={false}
                viewType="history"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
