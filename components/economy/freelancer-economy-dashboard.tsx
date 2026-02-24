"use client";

import { useMemo, useState } from "react";
import { PayoutLinesTable } from "./payout-lines-table";
import { EarningsChart } from "./earnings-chart";
import { TimeFilterSelect, getDateRange } from "./time-filter-select";
import type { TimeFilter } from "./time-filter-select";
import { FreelancerWalletSummary, PayoutLineWithDetails } from "@/lib/types/economy.types";
import { formatCurrency } from "@/lib/economy/wage-calculator";
import { Briefcase, DollarSign, Clock, Wallet, AlertCircle, FileText } from "lucide-react";
import type { PermissionKey } from "@/lib/permissions/types";

interface FreelancerEconomyDashboardProps {
  wallet: FreelancerWalletSummary | null;
  walletPayoutLines: PayoutLineWithDetails[];
  completedVideos: any[];
  loading: boolean;
  onViewVideo: (videoId: string) => void;
  can: (key: PermissionKey) => boolean;
}

export function FreelancerEconomyDashboard({
  wallet,
  walletPayoutLines,
  completedVideos,
  loading,
  onViewVideo,
  can,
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
    <div className="flex flex-col h-full gap-4 overflow-hidden">
      {/* Pending payouts banner */}
      {pendingLines.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-blue-600 shrink-0" />
          <p className="text-sm font-medium text-blue-800">
            {pendingLines.length} pending payout{pendingLines.length !== 1 ? "s" : ""} totalling{" "}
            {formatCurrency(pendingTotal, currency)}
          </p>
        </div>
      )}

      {/* Stat cards */}
      {can("wallet_view_stats") && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Earned This Month</p>
                <p className="text-2xl font-bold text-foreground">{formatCurrency(wallet?.earned_this_month || 0, currency)}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                <DollarSign size={16} className="text-muted-foreground" />
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Pending Approval</p>
                <p className="text-2xl font-bold text-foreground">{formatCurrency(wallet?.pending_approval || 0, currency)}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                <Clock size={16} className="text-muted-foreground" />
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Awaiting Payout</p>
                <p className="text-2xl font-bold text-foreground">{formatCurrency(wallet?.approved_awaiting_payout || 0, currency)}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                <Wallet size={16} className="text-muted-foreground" />
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Lifetime Paid</p>
                <p className="text-2xl font-bold text-foreground">{formatCurrency(wallet?.total_lifetime_paid || 0, currency)}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                <Briefcase size={16} className="text-muted-foreground" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Earnings chart */}
      {can("wallet_view_chart") && <EarningsChart payoutLines={walletPayoutLines} />}

      {/* Tasks breakdown + Payment history — side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0">
        {can("wallet_view_tasks") && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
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
            <div className="flex-1 overflow-y-auto">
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
        )}

        {can("wallet_view_history") && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
            <div className="px-6 py-5 flex items-center justify-between border-b border-gray-100">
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
                  onSelectChange={() => {}}
                  onApprove={() => {}}
                  onDeny={() => {}}
                  onPayout={() => {}}
                  onViewVideo={onViewVideo}
                  showActions={false}
                  viewType="history"
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
