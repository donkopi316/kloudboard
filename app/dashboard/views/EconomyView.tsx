"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import type { PermissionKey } from "@/lib/permissions/types";
import { useEconomyData, PayoutTab } from "@/hooks/use-economy-data";
import { Loader2, FolderPlus, DollarSign, ChevronRight } from "lucide-react";
import { PayoutLineWithDetails } from "@/lib/types/economy.types";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { PageLayout, PageNavbar, PageContentFullHeight } from "@/components/page-layout";
import { EconomySidebar, EconomySection } from "@/components/economy/economy-sidebar";
import { EconomyDashboardSection, TimeFilter } from "@/components/economy/economy-dashboard-section";
import { IncomeSection } from "@/components/economy/income-section";
import { ExpensesSection } from "@/components/economy/expenses-section";
import { PayoutsSection, PayoutTabType } from "@/components/economy/payouts-section";
import { UpcomingPayouts } from "@/components/economy/upcoming-payouts";
import { TeamPayoutEstimates } from "@/components/economy/team-payout-estimates";
import { WalletSection } from "@/components/economy/wallet-section";
import { FreelancerEconomyDashboard } from "@/components/economy/freelancer-economy-dashboard";
import { IncomeModal } from "@/components/income-modal";
import { ExpenseModal } from "@/components/expense-modal";
import { useAuth } from "@/contexts/auth-context";

const MOCK_PAYOUT_LINES: PayoutLineWithDetails[] = [
  {
    id: "mock-1",
    project_id: "mock",
    video_id: "v1",
    contributor_id: null,
    video_title: "Website Redesign Project",
    freelancer_user_id: "u1",
    freelancer_email: "sarah@example.com",
    freelancer_name: "Sarah Johnson",
    amount: 1200,
    currency: "USD",
    rate_source: "profile" as const,
    payment_profile_id: null,
    status: "pending_approval",
    needs_rate: false,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    completed_at: null,
    approved_at: null,
    approved_by: null,
    paid_at: null,
    paid_by: null,
    denial_reason: null,
    denied_at: null,
    denied_by: null,
    payout_batch_id: null,
    notes: null,
    metadata: {},
    freelancer: undefined,
  },
  {
    id: "mock-2",
    project_id: "mock",
    video_id: "v2",
    contributor_id: null,
    video_title: "Mobile App Sprint 3",
    freelancer_user_id: "u2",
    freelancer_email: "alex@example.com",
    freelancer_name: "Alex Chen",
    amount: 850,
    currency: "USD",
    rate_source: "profile" as const,
    payment_profile_id: null,
    status: "approved_unpaid",
    needs_rate: false,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    completed_at: null,
    approved_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    approved_by: "owner",
    paid_at: null,
    paid_by: null,
    denial_reason: null,
    denied_at: null,
    denied_by: null,
    payout_batch_id: null,
    notes: null,
    metadata: {},
    freelancer: undefined,
  },
  {
    id: "mock-3",
    project_id: "mock",
    video_id: "v3",
    contributor_id: null,
    video_title: "Brand Identity Package",
    freelancer_user_id: "u3",
    freelancer_email: "maria@example.com",
    freelancer_name: "Maria Garcia",
    amount: 2400,
    currency: "USD",
    rate_source: "profile" as const,
    payment_profile_id: null,
    status: "paid",
    needs_rate: false,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    completed_at: null,
    approved_at: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString(),
    approved_by: "owner",
    paid_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    paid_by: "owner",
    denial_reason: null,
    denied_at: null,
    denied_by: null,
    payout_batch_id: null,
    notes: null,
    metadata: {},
    freelancer: undefined,
  },
  {
    id: "mock-4",
    project_id: "mock",
    video_id: "v4",
    contributor_id: null,
    video_title: "Social Media Content Pack",
    freelancer_user_id: "u1",
    freelancer_email: "sarah@example.com",
    freelancer_name: "Sarah Johnson",
    amount: 600,
    currency: "USD",
    rate_source: "profile" as const,
    payment_profile_id: null,
    status: "pending_approval",
    needs_rate: false,
    created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    completed_at: null,
    approved_at: null,
    approved_by: null,
    paid_at: null,
    paid_by: null,
    denial_reason: null,
    denied_at: null,
    denied_by: null,
    payout_batch_id: null,
    notes: null,
    metadata: {},
    freelancer: undefined,
  },
  {
    id: "mock-5",
    project_id: "mock",
    video_id: "v5",
    contributor_id: null,
    video_title: "API Integration Module",
    freelancer_user_id: "u4",
    freelancer_email: "james@example.com",
    freelancer_name: "James Wilson",
    amount: 1750,
    currency: "USD",
    rate_source: "profile" as const,
    payment_profile_id: null,
    status: "paid",
    needs_rate: false,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    completed_at: null,
    approved_at: new Date(Date.now() - 1000 * 60 * 60 * 60).toISOString(),
    approved_by: "owner",
    paid_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    paid_by: "owner",
    denial_reason: null,
    denied_at: null,
    denied_by: null,
    payout_batch_id: null,
    notes: null,
    metadata: {},
    freelancer: undefined,
  },
];

const SECTION_TITLES: Record<EconomySection, string> = {
  dashboard: "Economy - Overview",
  income: "Economy - Income",
  expenses: "Economy - Expenses",
  payouts: "Economy - Payouts",
  wallet: "Economy - My Wallet",
};

export default function EconomyPage() {
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [initialLoading, setInitialLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<EconomySection>("dashboard");
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("this_month");
  const [payoutTab, setPayoutTab] = useState<PayoutTabType>("approvals");
  const [selectedPayoutIds, setSelectedPayoutIds] = useState<string[]>([]);

  // Overview payout lines (loaded separately so they don't conflict with payouts tab)
  const [overviewPayoutLines, setOverviewPayoutLines] = useState<PayoutLineWithDetails[]>([]);

  // Income/Expense modal state
  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<any>(null);
  const [editingExpense, setEditingExpense] = useState<any>(null);

  const router = useRouter();
  const supabase = createClient();
  const { user: authUser } = useAuth();
  const { can, loading: permissionsLoading, isOwner, tier } = useProjectPermissions(currentProjectId);

  const userId = authUser?.id || undefined;

  const {
    income,
    expenses,
    overview,
    wallet,
    payoutLines,
    walletPayoutLines,
    completedVideos,
    pendingApprovalsCount,
    pendingPayoutsCount,
    loading: dataLoading,
    actionLoading,
    loadIncome,
    loadExpenses,
    loadPayoutLines,
    loadWalletPayoutLines,
    deleteIncome,
    deleteExpense,
    approvePayouts,
    denyPayouts,
    executePayouts,
    refresh,
  } = useEconomyData(currentProjectId, userId);

  // Determine if user is a freelancer (can see wallet but not overview)
  const isFreelancer = !isOwner && can("economy_view_wallet") && !can("economy_view_overview");
  const isAdmin = isOwner || can("economy_view_overview");

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          router.push("/auth");
          return;
        }

        const savedProjectId = localStorage.getItem("selectedProjectId");
        if (savedProjectId) {
          setCurrentProjectId(savedProjectId);
        }
      } catch (error) {
        console.error("Error fetching user/project data:", error);
      } finally {
        setInitialLoading(false);
      }
    };

    fetchData();

    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setCurrentProjectId(customEvent.detail);
    };

    window.addEventListener("projectChanged", handleProjectChange);
    return () => window.removeEventListener("projectChanged", handleProjectChange);
  }, [router, supabase]);

  // Load overview payout lines for the dashboard section
  useEffect(() => {
    if (activeSection === "dashboard" && currentProjectId) {
      (async () => {
        try {
          const { getBackendUrl } = await import("@/lib/api-client");
          const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
          const { createClient } = await import("@/lib/supabase/client");
          const sb = createClient();
          const { data: { session } } = await sb.auth.getSession();
          const token = session?.access_token;
          const headers = {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          };
          // Ensure recurring payouts are generated before loading
          await fetch(
            `${baseUrl}/projects/${currentProjectId}/economy/generate-recurring`,
            { method: "POST", headers, credentials: "include" }
          ).catch(() => null);
          const res = await fetch(
            `${baseUrl}/projects/${currentProjectId}/economy/payout-lines?status=pending_approval,approved_unpaid,paid&limit=20`,
            { headers, credentials: "include" }
          );
          if (res.ok) {
            const data = await res.json();
            const lines = data.payout_lines || [];
            if (lines.length > 0) {
              setOverviewPayoutLines(lines);
              return;
            }
          }
        } catch (e) {
          console.error("Error loading overview payout lines:", e);
        }
        // Fallback: mock data so the section is always visible during development
        setOverviewPayoutLines(MOCK_PAYOUT_LINES);
      })();
    }
  }, [activeSection, currentProjectId]);

  // Load payout lines when switching to payouts section or changing payout tab
  useEffect(() => {
    if (activeSection === "payouts" && currentProjectId) {
      loadPayoutLines(payoutTab as PayoutTab);
      setSelectedPayoutIds([]);
    }
  }, [activeSection, payoutTab, currentProjectId, loadPayoutLines]);

  // Load wallet payout lines when switching to wallet section
  useEffect(() => {
    if (activeSection === "wallet" && currentProjectId && userId) {
      loadWalletPayoutLines();
    }
  }, [activeSection, currentProjectId, userId, loadWalletPayoutLines]);

  // Payout actions
  const handleApprove = useCallback(async (ids: string[]) => {
    const success = await approvePayouts(ids);
    if (success) {
      await loadPayoutLines(payoutTab as PayoutTab);
      setSelectedPayoutIds([]);
    }
  }, [approvePayouts, loadPayoutLines, payoutTab]);

  const handleDeny = useCallback(async (ids: string[]) => {
    const success = await denyPayouts(ids);
    if (success) {
      await loadPayoutLines(payoutTab as PayoutTab);
      setSelectedPayoutIds([]);
    }
  }, [denyPayouts, loadPayoutLines, payoutTab]);

  const handlePayout = useCallback(async (ids: string[]) => {
    const success = await executePayouts(ids);
    if (success) {
      await loadPayoutLines(payoutTab as PayoutTab);
      setSelectedPayoutIds([]);
    }
  }, [executePayouts, loadPayoutLines, payoutTab]);

  // Income/Expense modal handlers
  const handleIncomeModalSuccess = useCallback(async () => {
    await loadIncome();
    setEditingIncome(null);
  }, [loadIncome]);

  const handleExpenseModalSuccess = useCallback(async () => {
    await loadExpenses();
    setEditingExpense(null);
  }, [loadExpenses]);

  const handleDeleteIncome = useCallback(async (id: string) => {
    if (!confirm("Are you sure you want to delete this income entry?")) return;
    await deleteIncome(id);
  }, [deleteIncome]);

  const handleDeleteExpense = useCallback(async (id: string) => {
    if (!confirm("Are you sure you want to delete this expense?")) return;
    await deleteExpense(id);
  }, [deleteExpense]);

  if (initialLoading || permissionsLoading) {
    return (
      <PageLayout>
        <PageContentFullHeight className="flex items-center justify-center">
          <div className="flex items-center gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-[#2563eb]" />
            <span>Loading...</span>
          </div>
        </PageContentFullHeight>
      </PageLayout>
    );
  }

  if (!currentProjectId) {
    return (
      <PageLayout>
        <PageNavbar title="Economy" />
        <PageContentFullHeight>
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            <div className="max-w-md">
              <div className="mb-6">
                <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center">
                  <div className="h-10 w-10 text-gray-400">💰</div>
                </div>
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">
                Welcome to Economy
              </h2>
              <p className="text-gray-600 mb-6">
                Select a project or create your first project to start managing your economy.
              </p>
              <Button
                size="lg"
                onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}
                className="gap-2"
              >
                <FolderPlus className="h-5 w-5" />
                Create Your First Project
              </Button>
            </div>
          </div>
        </PageContentFullHeight>
      </PageLayout>
    );
  }

  // Freelancer view
  if (isFreelancer) {
    return (
      <PageLayout>
        <PageNavbar title="Economy - My Earnings" />
        <PageContentFullHeight>
          <div className="flex-1 overflow-y-auto">
            <FreelancerEconomyDashboard
              wallet={wallet}
              walletPayoutLines={walletPayoutLines}
              completedVideos={completedVideos}
              loading={dataLoading}
              onViewVideo={(id) => router.push(`/dashboard/board?video=${id}`)}
            />
          </div>
        </PageContentFullHeight>
      </PageLayout>
    );
  }

  // Owner/Admin view
  return (
    <PageLayout>
      <PageNavbar title={SECTION_TITLES[activeSection]} />
      <PageContentFullHeight>
        <div className="flex h-full">
          <EconomySidebar
            activeSection={activeSection}
            onSectionChange={setActiveSection}
            showWallet={false}
            showAdminSections={isAdmin}
            pendingApprovalsCount={pendingApprovalsCount}
            pendingPayoutsCount={pendingPayoutsCount}
            can={(permission) => can(permission as PermissionKey)}
          />
          <div className="flex-1 overflow-y-auto">
            {activeSection === "dashboard" && (
              <div>
                <EconomyDashboardSection
                  overview={overview}
                  income={income}
                  expenses={expenses}
                  timeFilter={timeFilter}
                  onTimeFilterChange={setTimeFilter}
                />
                {/* Payouts Overview */}
                <div className="px-8 pb-8">
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg bg-purple-50 flex items-center justify-center">
                          <DollarSign className="h-4 w-4 text-purple-600" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-gray-900">Payouts</h3>
                          {(pendingApprovalsCount + pendingPayoutsCount) > 0 && (
                            <p className="text-xs text-gray-500">
                              {pendingApprovalsCount > 0 && `${pendingApprovalsCount} pending approval`}
                              {pendingApprovalsCount > 0 && pendingPayoutsCount > 0 && " · "}
                              {pendingPayoutsCount > 0 && `${pendingPayoutsCount} awaiting payout`}
                            </p>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveSection("payouts")}
                        className="text-xs text-gray-500 hover:text-gray-700 gap-1"
                      >
                        View all
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    {overviewPayoutLines.length === 0 ? (
                      <div className="text-center py-10">
                        <DollarSign className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                        <p className="text-sm text-gray-500">No payouts yet</p>
                        <p className="text-xs text-gray-400 mt-1">Payouts will appear here when team members complete work</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {overviewPayoutLines.slice(0, 8).map((line) => {
                          const statusColors: Record<string, string> = {
                            pending_approval: "bg-yellow-100 text-yellow-800",
                            approved_unpaid: "bg-blue-100 text-blue-800",
                            denied: "bg-red-100 text-red-800",
                            paid: "bg-green-100 text-green-800",
                          };
                          const statusLabels: Record<string, string> = {
                            pending_approval: "Pending",
                            approved_unpaid: "Approved",
                            denied: "Denied",
                            paid: "Paid",
                          };
                          return (
                            <div
                              key={line.id}
                              className="px-6 py-3 flex items-center gap-4 hover:bg-gray-50 transition-colors cursor-pointer"
                              onClick={() => line.video_id && router.push(`/dashboard/board?video=${line.video_id}`)}
                            >
                              <Avatar className="h-8 w-8 shrink-0">
                                {line.freelancer?.avatar_url && (
                                  <AvatarImage src={line.freelancer.avatar_url} />
                                )}
                                <AvatarFallback className="text-xs bg-gray-100 text-gray-600">
                                  {(line.freelancer_name || line.freelancer_email || "?").substring(0, 2).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-900 truncate">
                                  {line.freelancer_name || line.freelancer_email}
                                </p>
                                <p className="text-xs text-gray-500 truncate">
                                  {line.video_title || "Unknown project"}
                                </p>
                              </div>
                              <Badge variant="secondary" className={`text-[10px] shrink-0 ${statusColors[line.status] || ""}`}>
                                {statusLabels[line.status] || line.status}
                              </Badge>
                              <p className="text-sm font-medium text-gray-900 tabular-nums shrink-0">
                                {new Intl.NumberFormat("en-US", { style: "currency", currency: line.currency || "USD" }).format(line.amount)}
                              </p>
                              <p className="text-xs text-gray-400 shrink-0 w-16 text-right">
                                {format(new Date(line.created_at), "MMM d")}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                <div className="px-8 pb-8">
                  <TeamPayoutEstimates projectId={currentProjectId} />
                </div>
              </div>
            )}

            {activeSection === "income" && (
              <IncomeSection
                income={income}
                timeFilter={timeFilter}
                onTimeFilterChange={setTimeFilter}
                onAdd={() => {
                  setEditingIncome(null);
                  setIncomeModalOpen(true);
                }}
                onEdit={(item) => {
                  setEditingIncome(item);
                  setIncomeModalOpen(true);
                }}
                onDelete={handleDeleteIncome}
                canAdd={can("economy_add_income")}
                canEdit={can("economy_edit_entries")}
                canDelete={can("economy_delete_entries")}
              />
            )}

            {activeSection === "expenses" && (
              <ExpensesSection
                expenses={expenses}
                timeFilter={timeFilter}
                onTimeFilterChange={setTimeFilter}
                onAdd={() => {
                  setEditingExpense(null);
                  setExpenseModalOpen(true);
                }}
                onEdit={(item) => {
                  setEditingExpense(item);
                  setExpenseModalOpen(true);
                }}
                onDelete={handleDeleteExpense}
                canAdd={can("economy_add_expense")}
                canEdit={can("economy_edit_entries")}
                canDelete={can("economy_delete_entries")}
              />
            )}

            {activeSection === "payouts" && (
              <div>
                <PayoutsSection
                  payoutLines={payoutLines}
                  selectedIds={selectedPayoutIds}
                  onSelectChange={setSelectedPayoutIds}
                  payoutTab={payoutTab}
                  onPayoutTabChange={(tab) => {
                    setPayoutTab(tab);
                    setSelectedPayoutIds([]);
                  }}
                  onApprove={handleApprove}
                  onDeny={handleDeny}
                  onPayout={handlePayout}
                  onViewVideo={(id) => router.push(`/dashboard/board?video=${id}`)}
                  canApprove={can("economy_approve_payouts")}
                  canPayout={can("economy_execute_payouts")}
                  actionLoading={actionLoading}
                  pendingApprovalsCount={pendingApprovalsCount}
                  pendingPayoutsCount={pendingPayoutsCount}
                />
                <div className="px-6 pb-6">
                  <UpcomingPayouts
                    projectId={currentProjectId}
                    onGenerateClick={() => loadPayoutLines(payoutTab as PayoutTab)}
                  />
                </div>
                <div className="px-6 pb-6">
                  <TeamPayoutEstimates projectId={currentProjectId} />
                </div>
              </div>
            )}
          </div>
        </div>
      </PageContentFullHeight>

      <IncomeModal
        isOpen={incomeModalOpen}
        onClose={() => {
          setIncomeModalOpen(false);
          setEditingIncome(null);
        }}
        onSuccess={handleIncomeModalSuccess}
        projectId={currentProjectId}
        income={editingIncome}
      />

      <ExpenseModal
        isOpen={expenseModalOpen}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSuccess={handleExpenseModalSuccess}
        projectId={currentProjectId}
        expense={editingExpense}
      />
    </PageLayout>
  );
}
