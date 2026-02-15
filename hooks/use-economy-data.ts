"use client";

import { useState, useEffect, useCallback } from "react";
import { tokenCall } from "@/lib/axios";
import { getBackendUrl } from "@/lib/api-client";
import { EconomyOverview, FreelancerWalletSummary, PayoutLineWithDetails } from "@/lib/types/economy.types";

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

  loadIncome: () => Promise<void>;
  loadExpenses: () => Promise<void>;
  loadPayoutLines: (tab: PayoutTab) => Promise<void>;
  loadWalletPayoutLines: () => Promise<void>;
  deleteIncome: (id: string) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
  approvePayouts: (ids: string[]) => Promise<boolean>;
  denyPayouts: (ids: string[]) => Promise<boolean>;
  executePayouts: (ids: string[]) => Promise<boolean>;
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

  const loadIncome = useCallback(async () => {
    if (!projectId) return;
    try {
      const { data } = await tokenCall.get(`/projects/${projectId}/economy/income`);
      const incomeData = data?.data?.income || data?.income || [];
      setIncome(incomeData);
    } catch (error) {
      console.error('Error loading income:', error);
      setIncome([]);
    }
  }, [projectId]);

  const loadExpenses = useCallback(async () => {
    if (!projectId) return;
    try {
      const { data } = await tokenCall.get(`/projects/${projectId}/economy/expenses`);
      const expensesData = data?.data?.expenses || data?.expenses || [];
      setExpenses(expensesData);
    } catch (error) {
      console.error('Error loading expenses:', error);
      setExpenses([]);
    }
  }, [projectId]);

  const loadOverview = useCallback(async () => {
    if (!projectId) return;
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch(`${baseUrl}/projects/${projectId}/economy/overview`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.view_type === "admin") setOverview(data.overview);
        else setWallet(data.wallet);
      }
    } catch (e) {
      console.error("Error loading overview:", e);
    }
  }, [projectId]);

  const loadPayoutCounts = useCallback(async () => {
    if (!projectId) return;
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const [approvalRes, payoutRes] = await Promise.all([
        fetch(`${baseUrl}/projects/${projectId}/economy/payout-lines?status=pending_approval&limit=1`, {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'Content-Type': 'application/json',
          },
        }),
        fetch(`${baseUrl}/projects/${projectId}/economy/payout-lines?status=approved_unpaid&limit=1`, {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'Content-Type': 'application/json',
          },
        })
      ]);
      if (approvalRes.ok) {
        const data = await approvalRes.json();
        setPendingApprovalsCount(data.total || data.payout_lines?.length || 0);
      }
      if (payoutRes.ok) {
        const data = await payoutRes.json();
        setPendingPayoutsCount(data.total || data.payout_lines?.length || 0);
      }
    } catch (e) {
      console.error("Error loading payout counts:", e);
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
      const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
      };

      // Backend runs generate-recurring in background when payout-lines are requested; no need to block here
      const res = await fetch(
        `${baseUrl}/projects/${projectId}/economy/payout-lines?status=${statusMap[tab]}&limit=100`,
        { headers, credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setPayoutLines(data.payout_lines || []);
      }
    } catch (e) {
      console.error("Error loading payout lines:", e);
    }
  }, [projectId]);

  const loadWalletPayoutLines = useCallback(async () => {
    if (!projectId || !userId) return;
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch(`${baseUrl}/projects/${projectId}/economy/payout-lines?freelancer_user_id=${userId}&limit=100`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
      });
      if (res.ok) {
        const data = await res.json();
        setWalletPayoutLines(data.payout_lines || []);
      }
    } catch (e) {
      console.error("Error loading wallet payout lines:", e);
    }
  }, [projectId, userId]);

  const loadCompletedVideos = useCallback(async () => {
    if (!projectId || !userId) return;
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      try {
        const res = await fetch(`${baseUrl}/projects/${projectId}/videos/completed?userId=${userId}`, {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'Content-Type': 'application/json',
          },
        });

        if (res.ok) {
          const data = await res.json();
          setCompletedVideos(data.videos || []);
          return;
        }
      } catch (apiError) {
        console.error("Error loading completed videos:", apiError);
      }

      setCompletedVideos([]);
    } catch (e) {
      console.error("Error loading completed videos:", e);
      setCompletedVideos([]);
    }
  }, [projectId, userId]);

  const refresh = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    await Promise.all([loadOverview(), loadIncome(), loadExpenses(), loadPayoutCounts()]);
    setLoading(false);
    loadCompletedVideos().catch(() => { });
  }, [loadOverview, loadIncome, loadExpenses, loadPayoutCounts, loadCompletedVideos, projectId]);

  const deleteIncome = useCallback(async (id: string): Promise<boolean> => {
    if (!projectId) return false;
    try {
      await tokenCall.delete(`/projects/${projectId}/economy/income/${id}`);
      setIncome(prev => prev.filter(i => i.id !== id));
      return true;
    } catch (error) {
      console.error('Error deleting income:', error);
      return false;
    }
  }, [projectId]);

  const deleteExpense = useCallback(async (id: string): Promise<boolean> => {
    if (!projectId) return false;
    try {
      await tokenCall.delete(`/projects/${projectId}/economy/expenses/${id}`);
      setExpenses(prev => prev.filter(e => e.id !== id));
      return true;
    } catch (error) {
      console.error('Error deleting expense:', error);
      return false;
    }
  }, [projectId]);

  const approvePayouts = useCallback(async (ids: string[]): Promise<boolean> => {
    setActionLoading(true);
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch(`${baseUrl}/projects/${projectId}/economy/payout-lines/approve`, {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ payout_line_ids: ids })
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
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch(`${baseUrl}/projects/${projectId}/economy/payout-lines/deny`, {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ payout_line_ids: ids })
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

  const executePayouts = useCallback(async (ids: string[]): Promise<boolean> => {
    setActionLoading(true);
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch(`${baseUrl}/projects/${projectId}/economy/payout-lines/payout`, {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ payout_line_ids: ids })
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

  useEffect(() => {
    if (projectId) {
      refresh();
    }
  }, [projectId]);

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
