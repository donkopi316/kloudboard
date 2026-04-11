"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { apiFetch } from "@/lib/api-client";
import { EconomyOverview, FreelancerWalletSummary, PayoutLineWithDetails } from "@/lib/types/economy.types";
import {
  getEconomyCacheKey,
  getCachedEconomyData,
  setCachedEconomyData,
} from "@/lib/economy/cache";
import { createClient } from "@/lib/supabase/client";

export type PayoutTab = "approvals" | "payout_queue" | "history";

interface Income {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  recurring_interval?: string;
  payment_source?: string;
  notes?: string;
  project_id: string;
  is_payout_expense?: boolean;
}

interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  recurring_interval?: string;
  payment_source?: string;
  notes?: string;
  project_id: string;
  is_payout_expense?: boolean;
}

interface UseEconomyDataReturn {
  income: Income[];
  expenses: Expense[];
  overview: EconomyOverview | null;
  wallet: FreelancerWalletSummary | null;
  payoutLines: PayoutLineWithDetails[];
  walletPayoutLines: PayoutLineWithDetails[];
  completedVideos: any[];
  pendingApprovalsCount: number;
  pendingPayoutsCount: number;

  loading: boolean;
  actionLoading: boolean;

  loadIncome: () => Promise<Income[]>;
  loadExpenses: () => Promise<Expense[]>;
  loadPayoutLines: (tab: PayoutTab) => Promise<void>;
  loadWalletPayoutLines: () => Promise<PayoutLineWithDetails[]>;
  deleteIncome: (id: string) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
  approvePayouts: (ids: string[]) => Promise<boolean>;
  denyPayouts: (ids: string[]) => Promise<boolean>;
  executePayouts: (ids: string[]) => Promise<{ success: boolean; errorMessage?: string }>;
  refresh: () => Promise<void>;
}

export function useEconomyData(projectId: string, userId?: string): UseEconomyDataReturn {
  const [income, setIncome] = useState<Income[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [overview, setOverview] = useState<EconomyOverview | null>(null);
  const [wallet, setWallet] = useState<FreelancerWalletSummary | null>(null);
  const [payoutLines, setPayoutLines] = useState<PayoutLineWithDetails[]>([]);
  const [walletPayoutLines, setWalletPayoutLines] = useState<PayoutLineWithDetails[]>([]);
  const [completedVideos, setCompletedVideos] = useState<any[]>([]);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [pendingPayoutsCount, setPendingPayoutsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const supabase = useMemo(() => createClient(), []);

  const loadIncome = useCallback(async (): Promise<Income[]> => {
    if (!projectId) return [];
    try {
      const { data, error } = await supabase
        .from("income")
        .select("*")
        .eq("project_id", projectId)
        .order("date", { ascending: false });
      if (error) throw error;
      const incomeData = (data || []) as Income[];
      setIncome(incomeData);
      return incomeData;
    } catch (error) {
      console.error("Error loading income from Supabase:", error);
      setIncome([]);
      return [];
    }
  }, [projectId, supabase]);

  const loadExpenses = useCallback(async (): Promise<Expense[]> => {
    if (!projectId) return [];
    try {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .eq("project_id", projectId)
        .order("date", { ascending: false });
      if (error) throw error;
      const expensesData = (data || []) as Expense[];
      setExpenses(expensesData);
      return expensesData;
    } catch (error) {
      console.error("Error loading expenses from Supabase:", error);
      setExpenses([]);
      return [];
    }
  }, [projectId, supabase]);

  const loadOverview = useCallback(async (): Promise<{ overview?: EconomyOverview; wallet?: FreelancerWalletSummary }> => {
    if (!projectId) return {};
    try {
      const url = `/api/projects/${projectId}/economy/overview`;
      const res = await apiFetch(url, { credentials: "include", cache: "no-store" });
      const text = await res.text();
      console.log("[My Earnings] overview:", { url, ok: res.ok, status: res.status, bodyLength: text?.length });
      const data = (() => {
        try {
          return text ? JSON.parse(text) : {};
        } catch {
          return {};
        }
      })();
      console.log("[My Earnings] overview data:", { view_type: data?.view_type, hasWallet: !!data?.wallet, hasOverview: !!data?.overview });
      if (!res.ok) {
        return {};
      }

      if (data.view_type === "admin") {
        setOverview(data.overview);
        return { overview: data.overview };
      }

      let wallet: FreelancerWalletSummary | null = data.wallet ?? null;

      // For freelancer view, adjust wallet totals by subtracting any withdrawals
      // so that Total Lifetime Paid / Available Balance reflect withdrawals
      // even after a full page refresh.
      if (wallet) {
        try {
          const txRes = await apiFetch(`/api/wallet/transactions?t=${Date.now()}`, { cache: "no-store" });
          if (txRes.ok) {
            const txJson = await txRes.json().catch(() => ({}));
            const txList = Array.isArray(txJson.transactions) ? txJson.transactions : [];
            const totalWithdrawn = txList
              .filter((t: any) => (t.type === "withdrawal"))
              .filter((t: any) => {
                const status = (t.status ?? "").toString().toLowerCase();
                return status !== "failed" && status !== "canceled";
              })
              .reduce((sum: number, t: any) => {
                const amount = typeof t.amount === "number" ? t.amount : Number(t.amount) || 0;
                return sum + Math.max(0, amount);
              }, 0);

            wallet = {
              ...wallet,
              total_lifetime_paid: Math.max(0, (wallet.total_lifetime_paid ?? 0) - totalWithdrawn),
            };
          }
        } catch (e) {
          console.error("Error adjusting wallet with withdrawals:", e);
        }
      }

      setWallet(wallet);
      return { wallet: wallet ?? undefined };
    } catch (e) {
      console.error("Error loading overview:", e);
      return {};
    }
  }, [projectId]);

  const loadPayoutCounts = useCallback(async (): Promise<{ pendingApprovalsCount: number; pendingPayoutsCount: number }> => {
    if (!projectId) return { pendingApprovalsCount: 0, pendingPayoutsCount: 0 };
    try {
      const [approvalRes, payoutRes] = await Promise.all([
        apiFetch(`/api/projects/${projectId}/economy/payout-lines?status=pending_approval&limit=1`, { credentials: "include" }),
        apiFetch(`/api/projects/${projectId}/economy/payout-lines?status=approved_unpaid&limit=1`, { credentials: "include" }),
      ]);
      let pendingApprovalsCount = 0;
      let pendingPayoutsCount = 0;
      if (approvalRes.ok) {
        const data = await approvalRes.json();
        pendingApprovalsCount = data.total || data.payout_lines?.length || 0;
        setPendingApprovalsCount(pendingApprovalsCount);
      }
      if (payoutRes.ok) {
        const data = await payoutRes.json();
        pendingPayoutsCount = data.total || data.payout_lines?.length || 0;
        setPendingPayoutsCount(pendingPayoutsCount);
      }
      return { pendingApprovalsCount, pendingPayoutsCount };
    } catch (e) {
      console.error("Error loading payout counts:", e);
      return { pendingApprovalsCount: 0, pendingPayoutsCount: 0 };
    }
  }, [projectId]);

  const loadPayoutLines = useCallback(async (tab: PayoutTab) => {
    if (!projectId) return;
    const statusMap = {
      approvals: "pending_approval",
      payout_queue: "approved_unpaid",
      history: "denied,paid,link_sent"
    };
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/economy/payout-lines?status=${statusMap[tab]}&limit=100`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setPayoutLines(data.payout_lines || []);
      }
    } catch (e) {
      console.error("Error loading payout lines:", e);
    }
  }, [projectId]);

  const loadWalletPayoutLines = useCallback(async (): Promise<PayoutLineWithDetails[]> => {
    if (!projectId || !userId) return [];
    try {
      const url = `/api/projects/${projectId}/economy/payout-lines?freelancer_user_id=${userId}&limit=100&_t=${Date.now()}`;
      const res = await apiFetch(url, { credentials: "include", cache: "no-store" });
      const text = await res.text();
      console.log("[My Earnings] payout-lines:", { url: url.split("?")[0], ok: res.ok, status: res.status, bodyLength: text?.length });
      const data = (() => {
        try {
          return text ? JSON.parse(text) : {};
        } catch {
          return {};
        }
      })();
      const raw = data?.payout_lines ?? data?.data?.payout_lines;
      const lines = Array.isArray(raw) ? raw : [];
      console.log("[My Earnings] payout-lines parsed:", { keys: data ? Object.keys(data) : [], rawIsArray: Array.isArray(raw), linesCount: lines.length, firstLine: lines[0] });
      setWalletPayoutLines(lines);
      return lines;
    } catch (e) {
      console.error("Error loading wallet payout lines:", e);
      return [];
    }
  }, [projectId, userId]);

  const loadCompletedVideos = useCallback(async (): Promise<any[]> => {
    if (!projectId || !userId) return [];
    try {
      const url = `/api/projects/${projectId}/videos/completed?userId=${userId}&_t=${Date.now()}`;
      const res = await apiFetch(url, { credentials: "include", cache: "no-store" });
      const text = await res.text();
      console.log("[My Earnings] completed videos:", { url: url.split("?")[0], ok: res.ok, status: res.status, bodyLength: text?.length });
      if (!res.ok) {
        setCompletedVideos([]);
        return [];
      }
      const data = (() => {
        try {
          return text ? JSON.parse(text) : {};
        } catch {
          return {};
        }
      })();
      const raw = data?.videos ?? data?.data?.videos;
      const videos = Array.isArray(raw) ? raw : [];
      console.log("[My Earnings] completed videos parsed:", { keys: data ? Object.keys(data) : [], rawIsArray: Array.isArray(raw), videosCount: videos.length, firstVideo: videos[0] });
      setCompletedVideos(videos);
      return videos;
    } catch (e) {
      console.error("Error loading completed videos:", e);
      setCompletedVideos([]);
      return [];
    }
  }, [projectId, userId]);

  const refresh = useCallback(async (background = false) => {
    if (!projectId) return;
    console.log("[My Earnings] refresh:", { projectId, userId, hasUserId: !!userId });
    if (!background) setLoading(true);
    const cacheKey = getEconomyCacheKey({
      projectId,
      view: userId ? "freelancer" : "admin",
      userId,
    });
    const isWalletOnly = Boolean(userId);
    if (isWalletOnly) {
      const [overviewResult, walletLines, videos] = await Promise.all([
        loadOverview(),
        loadWalletPayoutLines(),
        loadCompletedVideos(),
      ]);
      setCachedEconomyData(cacheKey, {
        overview: overviewResult?.overview ?? null,
        wallet: overviewResult?.wallet ?? null,
        income: [],
        expenses: [],
        payoutLines: [],
        walletPayoutLines: walletLines,
        completedVideos: videos,
        pendingApprovalsCount: 0,
        pendingPayoutsCount: 0,
      });
    } else {
      const [overviewResult, incomeData, expensesData, counts] = await Promise.all([
        loadOverview(),
        loadIncome(),
        loadExpenses(),
        loadPayoutCounts(),
      ]);
      loadCompletedVideos().catch(() => {});
      setCachedEconomyData(cacheKey, {
        overview: overviewResult?.overview ?? null,
        wallet: overviewResult?.wallet ?? null,
        income: incomeData,
        expenses: expensesData,
        payoutLines: [],
        walletPayoutLines: [],
        completedVideos: [],
        pendingApprovalsCount: counts.pendingApprovalsCount,
        pendingPayoutsCount: counts.pendingPayoutsCount,
      });
    }
    setLoading(false);
  }, [loadOverview, loadIncome, loadExpenses, loadPayoutCounts, loadWalletPayoutLines, loadCompletedVideos, projectId, userId]);

  const deleteIncome = useCallback(async (id: string): Promise<boolean> => {
    if (!projectId) return false;
    try {
      const { error } = await supabase.from("income").delete().eq("id", id);
      if (error) throw error;
      setIncome(prev => prev.filter(i => i.id !== id));
      return true;
    } catch (error) {
      console.error("Error deleting income from Supabase:", error);
      return false;
    }
  }, [projectId, supabase]);

  const deleteExpense = useCallback(async (id: string): Promise<boolean> => {
    if (!projectId) return false;
    try {
      const { error } = await supabase.from("expenses").delete().eq("id", id);
      if (error) throw error;
      setExpenses(prev => prev.filter(e => e.id !== id));
      return true;
    } catch (error) {
      console.error("Error deleting expense from Supabase:", error);
      return false;
    }
  }, [projectId, supabase]);

  const approvePayouts = useCallback(async (ids: string[]): Promise<boolean> => {
    setActionLoading(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/economy/payout-lines/approve`, {
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ payout_line_ids: ids }),
      });
      if (res.ok) {
        await Promise.all([loadOverview(), loadPayoutCounts()]);
        return true;
      }
      return false;
    } finally {
      setActionLoading(false);
    }
  }, [projectId, loadOverview, loadPayoutCounts]);

  const denyPayouts = useCallback(async (ids: string[]): Promise<boolean> => {
    setActionLoading(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/economy/payout-lines/deny`, {
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ payout_line_ids: ids }),
      });
      if (res.ok) {
        await Promise.all([loadOverview(), loadPayoutCounts()]);
        return true;
      }
      return false;
    } finally {
      setActionLoading(false);
    }
  }, [projectId, loadOverview, loadPayoutCounts]);

  const executePayouts = useCallback(async (ids: string[]): Promise<{ success: boolean; errorMessage?: string }> => {
    setActionLoading(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/economy/payout-lines/payout`, {
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ payout_line_ids: ids, payment_method: "wallet" }),
      });
      if (res.ok) {
        await Promise.all([loadOverview(), loadPayoutCounts()]);
        return { success: true };
      }
      let errorMessage = "Failed to execute payouts.";
      try {
        const body = (await res.json()) as { message?: string | string[] };
        const msg = body?.message;
        if (typeof msg === "string") {
          errorMessage = msg;
        } else if (Array.isArray(msg) && msg.length) {
          errorMessage = msg.join(", ");
        }
      } catch {
        /* keep default */
      }
      return { success: false, errorMessage };
    } finally {
      setActionLoading(false);
    }
  }, [projectId, loadOverview, loadPayoutCounts]);

  useEffect(() => {
    if (!projectId) return;
    const cacheKey = getEconomyCacheKey({
      projectId,
      view: userId ? "freelancer" : "admin",
      userId,
    });
    const cached = getCachedEconomyData<{
      income: Income[];
      expenses: Expense[];
      overview: EconomyOverview | null;
      wallet: FreelancerWalletSummary | null;
      payoutLines: PayoutLineWithDetails[];
      walletPayoutLines: PayoutLineWithDetails[];
      completedVideos: any[];
      pendingApprovalsCount: number;
      pendingPayoutsCount: number;
    }>(cacheKey);
    if (cached) {
      setIncome(cached.income ?? []);
      setExpenses(cached.expenses ?? []);
      setOverview(cached.overview ?? null);
      setWallet(cached.wallet ?? null);
      setPayoutLines(cached.payoutLines ?? []);
      setWalletPayoutLines(cached.walletPayoutLines ?? []);
      setCompletedVideos(cached.completedVideos ?? []);
      setPendingApprovalsCount(cached.pendingApprovalsCount ?? 0);
      setPendingPayoutsCount(cached.pendingPayoutsCount ?? 0);
      setLoading(false);
      // Always trigger a background refresh so wallet/payout data does not stay stale
      // when new payouts are added after the initial cache was written.
      refresh(true);
      return;
    }
    refresh();
  }, [projectId, userId, refresh]);

  return {
    income,
    expenses,
    overview,
    wallet,
    payoutLines,
    walletPayoutLines,
    completedVideos,
    pendingApprovalsCount,
    pendingPayoutsCount,
    loading,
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
  };
}
