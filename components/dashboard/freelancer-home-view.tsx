"use client";

import { useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EarningsChart } from "@/components/economy/earnings-chart";
import { PayoutLinesTable } from "@/components/economy/payout-lines-table";
import { TimeFilterSelect, getDateRange } from "@/components/economy/time-filter-select";
import type { TimeFilter } from "@/components/economy/time-filter-select";
import { useEconomyData } from "@/hooks/use-economy-data";
import { formatCurrency } from "@/lib/economy/wage-calculator";
import {
  ClipboardList,
  DollarSign,
  Clock,
  Briefcase,
  CheckCircle2,
  Calendar,
} from "lucide-react";

interface KanbanVideo {
  id: string;
  title: string;
  status: string;
  is_completed?: boolean;
  is_archived?: boolean;
  due_date?: string;
  checklist_stats?: { total: number; completed: number };
  comment_count?: number;
  assignees?: Array<{
    user_id: string;
    user?: { email: string; full_name?: string; avatar_url?: string };
  }>;
}

interface FreelancerHomeViewProps {
  userId?: string;
  projectId: string;
  kanbanVideos: KanbanVideo[];
  completedVideos: KanbanVideo[];
  kanbanLoading: boolean;
}

export function FreelancerHomeView({
  userId,
  projectId,
  kanbanVideos,
  completedVideos,
  kanbanLoading,
}: FreelancerHomeViewProps) {
  const router = useRouter();
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("this_month");

  const {
    wallet,
    walletPayoutLines,
    loading: economyLoading,
    loadWalletPayoutLines,
  } = useEconomyData(projectId, userId);

  useEffect(() => {
    if (projectId && userId) {
      loadWalletPayoutLines();
    }
  }, [projectId, userId, loadWalletPayoutLines]);

  const currency = wallet?.currency || "USD";

  // Filter tasks assigned to current user
  const myTasks = useMemo(() => {
    if (!userId) return kanbanVideos;
    return kanbanVideos.filter((v) =>
      v.assignees?.some((a) => a.user_id === userId),
    );
  }, [kanbanVideos, userId]);

  // Filter completed videos by time range and user
  const filteredCompleted = useMemo(() => {
    const { start, end } = getDateRange(timeFilter);
    const vids = userId
      ? completedVideos.filter((v) =>
          v.assignees?.some((a) => a.user_id === userId),
        )
      : completedVideos;
    return vids.filter((v) => {
      const d = new Date((v as any).completed_at || (v as any).updated_at);
      return d >= start && d <= end;
    });
  }, [completedVideos, timeFilter, userId]);

  const pendingAmount =
    (wallet?.pending_approval || 0) + (wallet?.approved_awaiting_payout || 0);

  return (
    <div className="space-y-6">
      {/* Stat cards */}
      <StatGrid columns={4}>
        <StatCard
          label="Assigned Tasks"
          value={myTasks.length}
          icon={ClipboardList}
          gradient="from-blue-500/10 to-cyan-500/10"
        />
        <StatCard
          label="Earned This Month"
          value={formatCurrency(wallet?.earned_this_month || 0, currency)}
          icon={DollarSign}
          gradient="from-emerald-500/10 to-green-500/10"
        />
        <StatCard
          label="Pending Payout"
          value={formatCurrency(pendingAmount, currency)}
          icon={Clock}
          gradient="from-amber-500/10 to-yellow-500/10"
        />
        <StatCard
          label="Total Lifetime"
          value={formatCurrency(wallet?.total_lifetime_paid || 0, currency)}
          icon={Briefcase}
          gradient="from-purple-500/10 to-violet-500/10"
        />
      </StatGrid>

      {/* Two-column layout: Tasks + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* My Tasks */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-gray-100 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-gray-500" />
                <h3 className="text-sm font-semibold">My Tasks</h3>
              </div>
              {myTasks.length > 0 && (
                <span className="text-xs font-medium text-white bg-gray-900 px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                  {myTasks.length}
                </span>
              )}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto min-h-0" style={{ maxHeight: 380 }}>
            {kanbanLoading ? (
              <div className="p-4 space-y-3">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="h-14 bg-gray-100 rounded animate-pulse" />
                ))}
              </div>
            ) : myTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-8 px-4">
                <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                  <CheckCircle2 className="h-5 w-5 text-gray-400" />
                </div>
                <p className="text-sm font-medium text-gray-900 mb-1">No tasks assigned</p>
                <p className="text-xs text-gray-500 text-center">
                  Tasks assigned to you will appear here
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {myTasks.map((video) => {
                  const isOverdue = video.due_date && new Date(video.due_date) < new Date();
                  const checklistProgress =
                    video.checklist_stats && video.checklist_stats.total > 0
                      ? Math.round(
                          (video.checklist_stats.completed / video.checklist_stats.total) * 100,
                        )
                      : null;

                  return (
                    <div
                      key={video.id}
                      className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                      onClick={() => router.push(`/dashboard/board?video=${video.id}`)}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">
                            {video.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-700">
                              {video.status}
                            </span>
                            {video.due_date && (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] ${
                                  isOverdue ? "text-red-600" : "text-gray-500"
                                }`}
                              >
                                <Calendar className="h-3 w-3" />
                                {new Date(video.due_date).toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                })}
                              </span>
                            )}
                          </div>
                          {checklistProgress !== null && (
                            <div className="mt-2 flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-gray-900 rounded-full transition-all"
                                  style={{ width: `${checklistProgress}%` }}
                                />
                              </div>
                              <span className="text-[10px] text-gray-500 shrink-0">
                                {video.checklist_stats!.completed}/{video.checklist_stats!.total}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Earnings chart */}
        <EarningsChart payoutLines={walletPayoutLines} />
      </div>

      {/* Completed tasks */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-6 py-5 flex items-center justify-between border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
              <CheckCircle2 size={16} className="text-muted-foreground" />
            </div>
            <div>
              <h3 className="text-base font-semibold">Completed Tasks</h3>
              <p className="text-xs text-muted-foreground">
                {filteredCompleted.length} task{filteredCompleted.length !== 1 ? "s" : ""} completed
              </p>
            </div>
          </div>
          <TimeFilterSelect value={timeFilter} onChange={setTimeFilter} />
        </div>
        <div>
          {filteredCompleted.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-sm text-gray-500">No completed tasks in this period</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredCompleted.map((video) => (
                <div
                  key={video.id}
                  className="px-6 py-3.5 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors"
                  onClick={() => router.push(`/dashboard/board?video=${video.id}`)}
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">{video.title}</p>
                    <p className="text-xs text-gray-500">
                      {new Date(
                        (video as any).completed_at || (video as any).updated_at,
                      ).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent payments */}
      {walletPayoutLines.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Payments</h2>
          <div className="bg-gray-50 rounded-xl overflow-hidden">
            <PayoutLinesTable
              payoutLines={walletPayoutLines.slice(0, 10)}
              selectedIds={[]}
              onSelectChange={() => {}}
              onApprove={() => {}}
              onDeny={() => {}}
              onPayout={() => {}}
              onViewVideo={(id) => router.push(`/dashboard/board?video=${id}`)}
              showActions={false}
              viewType="history"
            />
          </div>
        </div>
      )}
    </div>
  );
}
