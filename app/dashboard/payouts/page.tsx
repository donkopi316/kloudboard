"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { X, Plus, Loader2, Wallet } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useToast } from "@/hooks/use-toast";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { useAuth } from "@/contexts/auth-context";
import { AddPayoutModal, type PayoutFormData } from "@/components/economy/add-payout-modal";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";

// ─── Types ───────────────────────────────────────────────────────────────────

type PayoutStatus = "pending_approval" | "approved_unpaid" | "link_sent" | "paid" | "denied";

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
  /** When payout is from a recurring rule: human-readable schedule (e.g. "Every week on Thu") */
  schedule_label?: string | null;
  /** When payout is from a recurring rule: start date YYYY-MM-DD */
  recurrence_start_date?: string | null;
}

function mapApiPayoutToEntry(raw: {
  id: string;
  amount: number;
  status: string;
  freelancer_email?: string | null;
  freelancer_name?: string | null;
  video_title?: string | null;
  created_at?: string;
  denial_reason?: string | null;
  metadata?: { payout_type?: string; schedule_label?: string; start_date?: string } | null;
}): PayoutEntry {
  const meta = raw.metadata;
  const isRecurring = meta && meta.payout_type === "recurring";
  return {
    id: raw.id,
    freelancer_name: raw.freelancer_name ?? "Unknown",
    freelancer_email: raw.freelancer_email ?? "",
    video_title: raw.video_title ?? "",
    amount: Number(raw.amount),
    status: raw.status as PayoutStatus,
    type: "task",
    created_at: raw.created_at ?? new Date().toISOString(),
    deny_reason: raw.denial_reason ?? undefined,
    schedule_label: isRecurring ? (meta?.schedule_label ?? null) : null,
    recurrence_start_date: isRecurring ? (meta?.start_date ?? null) : null,
  };
}

// ─── Mock Data ───────────────────────────────────────────────────────────────

const INITIAL_PAYOUTS: PayoutEntry[] = [
  {
    id: "p1",
    freelancer_name: "Alex Johnson",
    freelancer_email: "alex@example.com",
    video_title: "Product Launch Video",
    amount: 450,
    status: "pending_approval",
    type: "task",
    created_at: "2025-12-28T10:00:00Z",
  },
  {
    id: "p2",
    freelancer_name: "Sara Chen",
    freelancer_email: "sara@example.com",
    video_title: "Tutorial Series Ep. 3",
    amount: 320,
    status: "pending_approval",
    type: "task",
    created_at: "2025-12-27T14:30:00Z",
  },
  {
    id: "p3",
    freelancer_name: "Mike Rivera",
    freelancer_email: "mike@example.com",
    video_title: "Brand Intro Animation",
    amount: 800,
    status: "approved_unpaid",
    type: "task",
    created_at: "2025-12-22T09:15:00Z",
  },
  {
    id: "p4",
    freelancer_name: "Emma Wilson",
    freelancer_email: "emma@example.com",
    video_title: "Social Media Clips",
    amount: 275,
    status: "paid",
    type: "task",
    created_at: "2025-12-10T16:45:00Z",
  },
  {
    id: "p5",
    freelancer_name: "Alex Johnson",
    freelancer_email: "alex@example.com",
    video_title: "Holiday bonus",
    amount: 200,
    status: "paid",
    type: "bonus",
    created_at: "2025-12-15T08:30:00Z",
  },
  {
    id: "p6",
    freelancer_name: "Sara Chen",
    freelancer_email: "sara@example.com",
    video_title: "Behind the Scenes",
    amount: 180,
    status: "denied",
    type: "task",
    created_at: "2025-12-05T10:00:00Z",
  },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

// ─── Tab Type ────────────────────────────────────────────────────────────────

type Tab = "review" | "pay" | "history";

// ─── Page Component ──────────────────────────────────────────────────────────

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000/api";

export default function PayoutsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user: authUser } = useAuth();
  const [payouts, setPayouts] = useState<PayoutEntry[]>([]);
  const [tab, setTab] = useState<Tab>("review");
  const [bonusModalOpen, setBonusModalOpen] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string>(() =>
    typeof window !== "undefined" ? localStorage.getItem("selectedProjectId") ?? "" : ""
  );
  const [filterPerson, setFilterPerson] = useState<string | null>(null);
  const [chartRange, setChartRange] = useState<"6m" | "12m" | "all">("6m");
  const [payoutsLoading, setPayoutsLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  /** Payout id currently being approved (for row button spinner) */
  const [approvingPayoutId, setApprovingPayoutId] = useState<string | null>(null);
  /** Payout id currently being paid (for row button spinner) */
  const [payingPayoutId, setPayingPayoutId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    action: (paymentMethod?: "wallet" | "dots") => void | Promise<void>;
    variant: "default" | "destructive";
    isPayment?: boolean;
  } | null>(null);
  const [confirmPaymentMethod, setConfirmPaymentMethod] = useState<"wallet" | "dots">("dots");
  const [denyTarget, setDenyTarget] = useState<{ id: string; name: string; amount: number } | null>(null);
  const [denyReason, setDenyReason] = useState("");
  const [selectedPayout, setSelectedPayout] = useState<PayoutEntry | null>(null);
  const [selectedPayoutIds, setSelectedPayoutIds] = useState<Set<string>>(new Set());

  const loadPayoutsFromApi = useCallback(async () => {
    if (!currentProjectId) return;
    setPayoutsLoading(true);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(
        `${BASE_URL}/projects/${currentProjectId}/economy/payout-lines?status=pending_approval,approved_unpaid,link_sent,paid,denied&limit=200`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
        }
      );
      if (!res.ok) {
        toast({ title: "Failed to load payouts", variant: "destructive" });
        return;
      }
      const data = await res.json();
      const lines = data.payout_lines ?? [];
      setPayouts(lines.map(mapApiPayoutToEntry));
    } catch (e) {
      console.error("Load payouts error:", e);
      toast({ title: "Failed to load payouts", variant: "destructive" });
    } finally {
      setPayoutsLoading(false);
    }
  }, [currentProjectId, toast]);

  useEffect(() => {
    if (!authUser) router.push("/login");
    const savedProjectId = localStorage.getItem("selectedProjectId");
    if (savedProjectId && savedProjectId !== currentProjectId) setCurrentProjectId(savedProjectId);

    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setCurrentProjectId(customEvent.detail);
    };
    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, [authUser, router, currentProjectId]);

  useEffect(() => {
    if (currentProjectId) {
      setPayoutsLoading(true);
      loadPayoutsFromApi();
    } else {
      setPayouts([]);
    }
  }, [currentProjectId, loadPayoutsFromApi]);

  // ─── Grouped payouts ────────────────────────────────────────────────────────

  const needsReview = payouts.filter(p => p.status === "pending_approval");
  const readyToPay = payouts.filter(p => p.status === "approved_unpaid");
  const history = payouts.filter(p => p.status === "paid" || p.status === "denied" || p.status === "link_sent")
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // ─── Actions ────────────────────────────────────────────────────────────────

  const updateStatus = (id: string, newStatus: PayoutStatus, message: string, reason?: string) => {
    setPayouts(prev => prev.map(p => p.id === id ? { ...p, status: newStatus, ...(reason ? { deny_reason: reason } : {}) } : p));
    toast({ title: message });
  };

  const apiCall = useCallback(
    async (
      endpoint: "payout-lines/approve" | "payout-lines/deny" | "payout-lines/payout" | "payout-lines/delete",
      payoutLineIds: string[],
      body?: Record<string, unknown>
    ): Promise<boolean> => {
      if (!currentProjectId) return false;
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(
        `${BASE_URL}/projects/${currentProjectId}/economy/${endpoint}`,
        {
          method: "POST",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ payout_line_ids: payoutLineIds, ...(body ?? {}) }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = (err as { message?: string })?.message ?? res.statusText;
        toast({ title: "Action failed", description: msg, variant: "destructive" });
        return false;
      }
      return true;
    },
    [currentProjectId, toast]
  );

  const apiCallCreatePayout = useCallback(
    async (body: { freelancer_user_id: string; amount: number; reason?: string }): Promise<boolean> => {
      if (!currentProjectId) return false;
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(
        `${BASE_URL}/projects/${currentProjectId}/economy/payout-lines`,
        {
          method: "POST",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = (err as { message?: string })?.message ?? res.statusText;
        toast({ title: "Failed to add payout", description: msg, variant: "destructive" });
        return false;
      }
      return true;
    },
    [currentProjectId, toast]
  );

  const requestApprove = (id: string, name: string, amount: number) => {
    if (currentProjectId) {
      setConfirmAction({
        title: "Approve payout",
        description: `Approve ${formatCurrency(amount)} payout for ${name}? This will move it to the payment queue.`,
        variant: "default",
        action: async () => {
          setApprovingPayoutId(id);
          setActionLoading(true);
          try {
            const ok = await apiCall("payout-lines/approve", [id]);
            if (ok) {
              await loadPayoutsFromApi();
              toast({ title: `Approved ${name}'s payout` });
            }
          } finally {
            setActionLoading(false);
            setApprovingPayoutId(null);
          }
        },
      });
    } else {
      setConfirmAction({
        title: "Approve payout",
        description: `Approve ${formatCurrency(amount)} payout for ${name}? This will move it to the payment queue.`,
        variant: "default",
        action: () => updateStatus(id, "approved_unpaid", `Approved ${name}'s payout`),
      });
    }
  };

  const requestDeny = (id: string, name: string, amount: number) => {
    setDenyTarget({ id, name, amount });
    setDenyReason("");
  };

  const confirmDeny = async () => {
    if (!denyTarget || !denyReason.trim()) return;
    if (currentProjectId) {
      setActionLoading(true);
      try {
        const ok = await apiCall("payout-lines/deny", [denyTarget.id]);
        if (ok) {
          // Optimistic update so the list updates immediately (row moves to History / disappears from Needs Review)
          setPayouts((prev) =>
            prev.map((p) => (p.id === denyTarget.id ? { ...p, status: "denied" as const, deny_reason: denyReason.trim() } : p))
          );
          setDenyTarget(null);
          setDenyReason("");
          toast({ title: `Denied ${denyTarget.name}'s payout` });
          await loadPayoutsFromApi();
        }
      } finally {
        setActionLoading(false);
      }
    } else {
      updateStatus(denyTarget.id, "denied", `Denied ${denyTarget.name}'s payout`, denyReason.trim());
      setDenyTarget(null);
      setDenyReason("");
    }
  };

  const requestPay = (id: string, name: string, amount: number) => {
    setConfirmPaymentMethod("dots");
    if (currentProjectId) {
      setConfirmAction({
        title: "Confirm payment",
        description: `Pay ${formatCurrency(amount)} to ${name}? This will initiate the transfer.`,
        variant: "default",
        isPayment: true,
        action: async (paymentMethod) => {
          setPayingPayoutId(id);
          setActionLoading(true);
          try {
            const ok = await apiCall("payout-lines/payout", [id], { payment_method: paymentMethod ?? "dots" });
            if (ok) {
              await loadPayoutsFromApi();
              toast({ title: "Link sent", description: `${name}'s payout link was sent; it will show as Paid once claimed.` });
            }
          } finally {
            setActionLoading(false);
            setPayingPayoutId(null);
          }
        },
      });
    } else {
      setConfirmAction({
        title: "Confirm payment",
        description: `Pay ${formatCurrency(amount)} to ${name}? This will initiate the transfer.`,
        variant: "default",
        isPayment: true,
        action: () => updateStatus(id, "paid", `Paid ${name}`),
      });
    }
  };

  const requestApproveAll = () => {
    const total = needsReview.reduce((s, p) => s + p.amount, 0);
    if (currentProjectId) {
      const ids = needsReview.map(p => p.id);
      setConfirmAction({
        title: "Approve all payouts",
        description: `Approve ${needsReview.length} payouts totaling ${formatCurrency(total)}? They will all move to the payment queue.`,
        variant: "default",
        action: async () => {
          setActionLoading(true);
          try {
            const ok = await apiCall("payout-lines/approve", ids);
            if (ok) {
              await loadPayoutsFromApi();
              toast({ title: `Approved ${needsReview.length} payouts` });
            }
          } finally {
            setActionLoading(false);
          }
        },
      });
    } else {
      setConfirmAction({
        title: "Approve all payouts",
        description: `Approve ${needsReview.length} payouts totaling ${formatCurrency(total)}? They will all move to the payment queue.`,
        variant: "default",
        action: () => {
          setPayouts(prev => prev.map(p => p.status === "pending_approval" ? { ...p, status: "approved_unpaid" } : p));
          toast({ title: `Approved ${needsReview.length} payouts` });
        },
      });
    }
  };

  const requestPayAll = () => {
    setConfirmPaymentMethod("dots");
    const total = readyToPay.reduce((s, p) => s + p.amount, 0);
    if (currentProjectId) {
      const ids = readyToPay.map(p => p.id);
      setConfirmAction({
        title: "Pay all",
        description: `Pay ${readyToPay.length} payouts totaling ${formatCurrency(total)}? This will initiate all transfers.`,
        variant: "default",
        isPayment: true,
        action: async (paymentMethod) => {
          setActionLoading(true);
          try {
            const ok = await apiCall("payout-lines/payout", ids, { payment_method: paymentMethod ?? "dots" });
            if (ok) {
              await loadPayoutsFromApi();
              toast({ title: `Paid ${readyToPay.length} payouts` });
            }
          } finally {
            setActionLoading(false);
          }
        },
      });
    } else {
      setConfirmAction({
        title: "Pay all",
        description: `Pay ${readyToPay.length} payouts totaling ${formatCurrency(total)}? This will initiate all transfers.`,
        variant: "default",
        isPayment: true,
        action: (paymentMethod) => {
          setPayouts(prev => prev.map(p => p.status === "approved_unpaid" ? { ...p, status: "paid" } : p));
          toast({ title: `Paid ${readyToPay.length} payouts` });
        },
      });
    }
  };

  const handleAddPayout = async (data: PayoutFormData) => {
    setActionLoading(true);
    try {
      if (currentProjectId) {
        const ok = await apiCallCreatePayout({
          freelancer_user_id: data.member_id,
          amount: Number(data.amount),
          reason: data.reason || undefined,
        });
        if (ok) {
          // Optimistic update so the new payout appears immediately
          const optimisticEntry: PayoutEntry = {
            id: `new-${Date.now()}`,
            freelancer_name: data.name,
            freelancer_email: data.email,
            video_title: data.reason || "",
            amount: Number(data.amount),
            status: "pending_approval",
            type: "bonus",
            created_at: new Date().toISOString(),
          };
          setPayouts((prev) => [optimisticEntry, ...prev]);
          setBonusModalOpen(false);
          toast({ title: "Payout added", description: `${formatCurrency(Number(data.amount))} payout for ${data.name}` });
          // Refetch to replace optimistic entry with server data (real id, etc.)
          await loadPayoutsFromApi();
        }
        return;
      }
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
    } finally {
      setActionLoading(false);
    }
  };

  // ─── Tab content ────────────────────────────────────────────────────────────

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "review", label: "Needs Review", count: needsReview.length },
    { key: "pay", label: "Ready to Pay", count: readyToPay.length },
    { key: "history", label: "History", count: history.length },
  ];

  // Per-person breakdown
  const perPerson = useMemo(() => {
    const map = new Map<string, { name: string; total: number; paid: number; pending: number; count: number }>();
    payouts.forEach((p) => {
      const existing = map.get(p.freelancer_name) || { name: p.freelancer_name, total: 0, paid: 0, pending: 0, count: 0 };
      existing.total += p.amount;
      existing.count += 1;
      if (p.status === "paid") existing.paid += p.amount;
      if (p.status === "pending_approval" || p.status === "approved_unpaid" || p.status === "link_sent") existing.pending += p.amount;
      map.set(p.freelancer_name, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [payouts]);

  // Chart data - monthly aggregation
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
      payouts.forEach((p) => {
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
  }, [payouts, chartRange]);

  const allPayouts = tab === "review" ? needsReview : tab === "pay" ? readyToPay : history;
  const currentPayouts = filterPerson ? allPayouts.filter(p => p.freelancer_name === filterPerson) : allPayouts;
  const totalAll = payouts.reduce((s, p) => s + p.amount, 0);

  // ─── Checkbox multi-select ──────────────────────────────────────────────────

  const togglePayoutSelect = (id: string) => {
    setSelectedPayoutIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedPayoutIds.size === currentPayouts.length && currentPayouts.length > 0) {
      setSelectedPayoutIds(new Set());
    } else {
      setSelectedPayoutIds(new Set(currentPayouts.map(p => p.id)));
    }
  };

  const selectedItems = currentPayouts.filter(p => selectedPayoutIds.has(p.id));
  const selectedTotal = selectedItems.reduce((s, p) => s + p.amount, 0);

  const requestBulkApprove = () => {
    const items = selectedItems.filter(p => p.status === "pending_approval");
    if (items.length === 0) return;
    const total = items.reduce((s, p) => s + p.amount, 0);
    const ids = items.map(p => p.id);
    if (currentProjectId) {
      setConfirmAction({
        title: "Approve selected payouts",
        description: `Approve ${items.length} payout${items.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}?`,
        variant: "default",
        action: async () => {
          setActionLoading(true);
          try {
            const ok = await apiCall("payout-lines/approve", ids);
            if (ok) {
              await loadPayoutsFromApi();
              toast({ title: `Approved ${items.length} payout${items.length > 1 ? "s" : ""}` });
              setSelectedPayoutIds(new Set());
            }
          } finally {
            setActionLoading(false);
          }
        },
      });
    } else {
      setConfirmAction({
        title: "Approve selected payouts",
        description: `Approve ${items.length} payout${items.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}?`,
        variant: "default",
        action: () => {
          const idSet = new Set(ids);
          setPayouts(prev => prev.map(p => idSet.has(p.id) ? { ...p, status: "approved_unpaid" } : p));
          toast({ title: `Approved ${items.length} payout${items.length > 1 ? "s" : ""}` });
          setSelectedPayoutIds(new Set());
        },
      });
    }
  };

  const requestBulkPay = () => {
    setConfirmPaymentMethod("dots");
    const items = selectedItems.filter(p => p.status === "approved_unpaid");
    if (items.length === 0) return;
    const total = items.reduce((s, p) => s + p.amount, 0);
    const ids = items.map(p => p.id);
    if (currentProjectId) {
      setConfirmAction({
        title: "Pay selected payouts",
        description: `Pay ${items.length} payout${items.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}? This will initiate all transfers.`,
        variant: "default",
        isPayment: true,
        action: async (paymentMethod) => {
          setActionLoading(true);
          try {
            const ok = await apiCall("payout-lines/payout", ids, { payment_method: paymentMethod ?? "dots" });
            if (ok) {
              await loadPayoutsFromApi();
              toast({ title: "Link sent", description: `${items.length} payout link(s) sent; they will show as Paid once claimed.` });
              setSelectedPayoutIds(new Set());
            }
          } finally {
            setActionLoading(false);
          }
        },
      });
    } else {
      setConfirmAction({
        title: "Pay selected payouts",
        description: `Pay ${items.length} payout${items.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}? This will initiate all transfers.`,
        variant: "default",
        isPayment: true,
        action: (paymentMethod) => {
          const idSet = new Set(ids);
          setPayouts(prev => prev.map(p => idSet.has(p.id) ? { ...p, status: "paid" } : p));
          toast({ title: `Paid ${items.length} payout${items.length > 1 ? "s" : ""}` });
          setSelectedPayoutIds(new Set());
        },
      });
    }
  };

  const requestBulkDelete = () => {
    if (selectedItems.length === 0) return;
    const ids = selectedItems.map(p => p.id);
    const total = selectedItems.reduce((s, p) => s + p.amount, 0);
    if (currentProjectId) {
      setConfirmAction({
        title: "Delete selected payouts",
        description: `Permanently delete ${selectedItems.length} payout${selectedItems.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}? This cannot be undone.`,
        variant: "destructive",
        action: async () => {
          setActionLoading(true);
          try {
            const ok = await apiCall("payout-lines/delete", ids);
            if (ok) {
              await loadPayoutsFromApi();
              setSelectedPayoutIds(new Set());
              toast({ title: `Deleted ${selectedItems.length} payout${selectedItems.length > 1 ? "s" : ""}` });
            }
          } finally {
            setActionLoading(false);
          }
        },
      });
    } else {
      setConfirmAction({
        title: "Delete selected payouts",
        description: `Remove ${selectedItems.length} payout${selectedItems.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}?`,
        variant: "destructive",
        action: () => {
          const idSet = new Set(ids);
          setPayouts(prev => prev.filter(p => !idSet.has(p.id)));
          setSelectedPayoutIds(new Set());
          toast({ title: `Deleted ${selectedItems.length} payout${selectedItems.length > 1 ? "s" : ""}` });
        },
      });
    }
  };

  return (
    <PageLayout>
      <PageNavbar
        title={
          <div className="flex items-center gap-1">
            <Link href="/dashboard/economy" className="text-gray-400 hover:text-gray-600 transition-colors">
              Economy
            </Link>
            <span className="text-gray-300 mx-0.5">/</span>
            <span>Payouts</span>
          </div>
        }
        actions={
          <Button
            size="sm"
            className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
            onClick={() => setBonusModalOpen(true)}
          >
            <Plus className="h-3 w-3" />
            Add Payout
          </Button>
        }
      />
      <PageContent>
        <div className="space-y-6">

          {!currentProjectId && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <strong>Demo mode.</strong> Select a project from the dashboard to load real payouts and send payments via Dots. Until then, Approve / Deny / Pay only update this preview.
            </div>
          )}

          {/* Analytics + People */}
          <div className="grid grid-cols-5 gap-5">
            {/* Left: Chart */}
            <div className="col-span-3 bg-white rounded-xl border border-[#E4E7EB] px-6 py-5 flex flex-col h-[340px]">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <p className="text-[11px] text-gray-400 uppercase tracking-widest font-medium mb-1">Total Payouts</p>
                  {currentProjectId && payoutsLoading ? (
                    <Skeleton className="h-9 w-28 mt-1" />
                  ) : (
                    <p className="text-3xl font-semibold text-gray-900 tabular-nums tracking-tight">{formatCurrency(totalAll)}</p>
                  )}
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
                {currentProjectId && payoutsLoading ? (
                  <div className="h-full w-full flex items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-gray-300" />
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} barCategoryGap="20%">
                      <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "#9CA3AF" }}
                        dy={8}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "#9CA3AF" }}
                        tickFormatter={(v: number) => `$${v}`}
                        width={45}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#fff",
                          border: "1px solid #E4E7EB",
                          borderRadius: 12,
                          fontSize: 12,
                          boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                        }}
                        formatter={(value: number | undefined, name: string | undefined) => [
                          value != null ? formatCurrency(value) : "—",
                          name === "paid" ? "Paid" : "Pending",
                        ]}
                        cursor={{ fill: "rgba(0,0,0,0.03)" }}
                      />
                      <Bar dataKey="paid" stackId="a" fill="#34D399" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="pending" stackId="a" fill="#E5E7EB" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Right: Stats + People */}
            <div className="col-span-2 flex flex-col gap-3 h-[340px]">
              {/* 3 stat cards */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white rounded-xl border border-[#E4E7EB] px-3.5 py-3">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                    <p className="text-[10px] text-gray-400 uppercase tracking-widest font-medium">Pending</p>
                  </div>
                  {currentProjectId && payoutsLoading ? <Skeleton className="h-6 w-14 mt-1" /> : (
                    <p className="text-lg font-semibold text-gray-900 tabular-nums">
                      {formatCurrency(needsReview.reduce((s, p) => s + p.amount, 0))}
                    </p>
                  )}
                </div>
                <div className="bg-white rounded-xl border border-[#E4E7EB] px-3.5 py-3">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                    <p className="text-[10px] text-gray-400 uppercase tracking-widest font-medium">To Pay</p>
                  </div>
                  {currentProjectId && payoutsLoading ? <Skeleton className="h-6 w-14 mt-1" /> : (
                    <p className="text-lg font-semibold text-gray-900 tabular-nums">
                      {formatCurrency(readyToPay.reduce((s, p) => s + p.amount, 0))}
                    </p>
                  )}
                </div>
                <div className="bg-white rounded-xl border border-[#E4E7EB] px-3.5 py-3">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    <p className="text-[10px] text-gray-400 uppercase tracking-widest font-medium">Paid</p>
                  </div>
                  {currentProjectId && payoutsLoading ? <Skeleton className="h-6 w-14 mt-1" /> : (
                    <p className="text-lg font-semibold text-gray-900 tabular-nums">
                      {formatCurrency(payouts.filter(p => p.status === "paid").reduce((s, p) => s + p.amount, 0))}
                    </p>
                  )}
                </div>
              </div>

              {/* People list */}
              <div className="bg-white rounded-xl border border-[#E4E7EB] overflow-hidden flex flex-col flex-1 min-h-0">
                <div className="px-4 py-3 border-b border-[#E4E7EB] flex items-center justify-between">
                  <p className="text-[13px] font-semibold text-gray-900">People</p>
                  {filterPerson ? (
                    <button
                      onClick={() => setFilterPerson(null)}
                      className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 hover:text-gray-900 transition-colors"
                    >
                      <X className="h-3 w-3" />
                      Clear filter
                    </button>
                  ) : (
                    <p className="text-[11px] text-gray-400">{perPerson.length} contributor{perPerson.length !== 1 ? "s" : ""}</p>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto">
                  {currentProjectId && payoutsLoading ? (
                    <div className="px-4 py-2 space-y-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="flex items-center gap-3 py-2">
                          <Skeleton className="h-7 w-7 rounded-full" />
                          <div className="flex-1 space-y-1">
                            <Skeleton className="h-3 w-24" />
                            <Skeleton className="h-1 w-full rounded-full" />
                          </div>
                          <Skeleton className="h-4 w-12" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    perPerson.map((person) => {
                      const paidPercent = person.total > 0 ? (person.paid / person.total) * 100 : 0;
                      return (
                        <button
                          key={person.name}
                          onClick={() => setFilterPerson(filterPerson === person.name ? null : person.name)}
                          className={`w-full px-4 py-2.5 flex items-center gap-3 text-left transition-colors ${filterPerson === person.name ? "bg-gray-900/[0.03] ring-1 ring-inset ring-gray-900/10" : "hover:bg-gray-50/50"
                            }`}
                        >
                          <div className={`h-7 w-7 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-medium ${filterPerson === person.name ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-500"
                            }`}>
                            {person.name.split(" ").map(n => n[0]).join("")}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[12px] font-medium text-gray-900 truncate">{person.name}</p>
                            <div className="mt-1 h-1 rounded-full bg-gray-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-400 transition-all"
                                style={{ width: `${paidPercent}%` }}
                              />
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-[12px] font-semibold text-gray-900 tabular-nums">{formatCurrency(person.total)}</p>
                            {person.pending > 0 && (
                              <p className="text-[10px] text-gray-400 tabular-nums">{formatCurrency(person.pending)} pending</p>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Main Card */}
          <div className="bg-white rounded-xl border border-[#E4E7EB] overflow-hidden">
            {/* Tabs */}
            <div className="flex items-center border-b border-[#E4E7EB] px-2">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => { setTab(t.key); setSelectedPayoutIds(new Set()); }}
                  className={`px-4 py-3 text-[13px] font-medium border-b-2 transition-colors -mb-px ${tab === t.key
                    ? "border-gray-900 text-gray-900"
                    : "border-transparent text-gray-400 hover:text-gray-600"
                    }`}
                >
                  {t.label}
                  {t.count > 0 && (
                    <span className={`ml-1.5 text-[11px] tabular-nums ${tab === t.key ? "text-gray-500" : "text-gray-400"
                      }`}>
                      {t.count}
                    </span>
                  )}
                </button>
              ))}

              {selectedPayoutIds.size > 0 ? (
                <div className="ml-auto mr-3 flex items-center gap-2">
                  <span className="text-[12px] font-medium text-gray-600">
                    {selectedPayoutIds.size} selected &middot; {formatCurrency(selectedTotal)}
                  </span>
                  {tab === "review" && selectedItems.some(p => p.status === "pending_approval") && (
                    <button
                      className="h-7 px-3 rounded-lg text-[12px] font-medium text-white bg-gray-900 hover:bg-gray-800 transition-colors"
                      onClick={requestBulkApprove}
                    >
                      Approve
                    </button>
                  )}
                  {tab === "pay" && selectedItems.some(p => p.status === "approved_unpaid") && (
                    <button
                      className="h-7 px-3 rounded-lg text-[12px] font-medium text-white bg-gray-900 hover:bg-gray-800 transition-colors"
                      onClick={requestBulkPay}
                    >
                      Pay
                    </button>
                  )}
                  {tab === "history" && (
                    <button
                      className="h-7 px-3 rounded-lg text-[12px] font-medium text-red-600 hover:text-red-700 hover:bg-red-50 transition-colors"
                      onClick={requestBulkDelete}
                    >
                      Clear
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {tab === "review" && needsReview.length > 1 && (
                    <button
                      className="ml-auto mr-3 h-7 px-3 rounded-lg text-[12px] font-medium text-gray-900 bg-gray-100 hover:bg-gray-200 transition-colors"
                      onClick={requestApproveAll}
                    >
                      Approve all
                    </button>
                  )}
                  {tab === "pay" && readyToPay.length > 1 && (
                    <button
                      className="ml-auto mr-3 h-7 px-3 rounded-lg text-[12px] font-medium text-gray-900 bg-gray-100 hover:bg-gray-200 transition-colors"
                      onClick={requestPayAll}
                    >
                      Pay all
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Table Header */}
            <div className="grid grid-cols-[auto_auto_1fr_auto_auto_auto] items-center gap-4 px-5 py-2.5 border-b border-[#E4E7EB] bg-gray-50/50">
              <div className="w-5">
                <Checkbox
                  checked={selectedPayoutIds.size === currentPayouts.length && currentPayouts.length > 0}
                  onCheckedChange={toggleSelectAll}
                />
              </div>
              <div className="w-8" />
              <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Name</p>
              <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider w-16 text-right">Amount</p>
              <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider w-14 text-right">Date</p>
              <div className="w-[140px] text-right">
                <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Action</p>
              </div>
            </div>

            {/* Content */}
            {currentProjectId && payoutsLoading ? (
              <div className="px-5 py-3 space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="grid grid-cols-[auto_auto_1fr_auto_auto_auto] items-center gap-4 py-3">
                    <Skeleton className="h-4 w-4 rounded" />
                    <Skeleton className="h-8 w-8 rounded-full" />
                    <div className="space-y-1">
                      <Skeleton className="h-3 w-28" />
                      <Skeleton className="h-2.5 w-40" />
                    </div>
                    <Skeleton className="h-4 w-12 ml-auto" />
                    <Skeleton className="h-3 w-10" />
                    <Skeleton className="h-8 w-20 ml-auto" />
                  </div>
                ))}
              </div>
            ) : currentPayouts.length === 0 ? (
              <div className="py-20 text-center">
                <p className="text-sm text-gray-400">
                  {tab === "review" && "Nothing to review"}
                  {tab === "pay" && "No payments due"}
                  {tab === "history" && "No history yet"}
                </p>
              </div>
            ) : (
              <div>
                {currentPayouts.map((payout) => (
                  <div
                    key={payout.id}
                    className="grid grid-cols-[auto_auto_1fr_auto_auto_auto] items-center gap-4 px-5 py-3 hover:bg-gray-50/50 transition-colors border-b border-gray-50 last:border-b-0 cursor-pointer"
                    onClick={() => setSelectedPayout(payout)}
                  >
                    {/* Checkbox */}
                    <div className="w-5" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedPayoutIds.has(payout.id)}
                        onCheckedChange={() => togglePayoutSelect(payout.id)}
                      />
                    </div>

                    {/* Avatar */}
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-[11px] font-medium text-gray-500">
                      {payout.freelancer_name.split(" ").map(n => n[0]).join("")}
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

                    {/* Actions */}
                    <div className="w-[140px] flex items-center justify-end gap-1.5">
                      {payout.status === "pending_approval" && (
                        <>
                          <button
                            className="h-[30px] px-3.5 rounded-lg text-[12px] font-medium text-white bg-gray-900 hover:bg-gray-800 transition-colors flex items-center justify-center gap-1.5 min-w-[80px]"
                            disabled={approvingPayoutId === payout.id}
                            onClick={(e) => { e.stopPropagation(); requestApprove(payout.id, payout.freelancer_name, payout.amount); }}
                          >
                            {approvingPayoutId === payout.id ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Approve
                              </>
                            ) : (
                              "Approve"
                            )}
                          </button>
                          <button
                            className="h-[30px] px-2.5 rounded-lg text-[12px] font-medium text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                            onClick={(e) => { e.stopPropagation(); requestDeny(payout.id, payout.freelancer_name, payout.amount); }}
                          >
                            Deny
                          </button>
                        </>
                      )}
                      {payout.status === "approved_unpaid" && (
                        <button
                          className="h-[30px] px-3.5 rounded-lg text-[12px] font-medium text-white bg-gray-900 hover:bg-gray-800 transition-colors flex items-center justify-center gap-1.5 min-w-[88px] disabled:opacity-70"
                          disabled={payingPayoutId === payout.id}
                          onClick={(e) => { e.stopPropagation(); requestPay(payout.id, payout.freelancer_name, payout.amount); }}
                        >
                          {payingPayoutId === payout.id ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Pay now
                            </>
                          ) : (
                            "Pay now"
                          )}
                        </button>
                      )}
                      {payout.status === "paid" && (
                        <span className="h-6 px-2.5 rounded-full bg-emerald-50 border border-emerald-100 text-[11px] font-medium text-emerald-700 flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Paid
                        </span>
                      )}
                      {payout.status === "link_sent" && (
                        <span className="h-6 px-2.5 rounded-full bg-gray-100 border border-gray-200 text-[11px] font-medium text-gray-700 flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
                          Pending
                        </span>
                      )}
                      {payout.status === "denied" && (
                        <span className="h-6 px-2.5 rounded-full bg-red-50 border border-red-100 text-[11px] font-medium text-red-600 flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                          Denied
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>
        </div>

        {/* Add Payout Modal */}
        <AddPayoutModal
          isOpen={bonusModalOpen}
          onClose={() => setBonusModalOpen(false)}
          onSubmit={handleAddPayout}
          projectId={currentProjectId}
        />

        {/* Confirmation Dialog */}
        <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirmAction?.title}</AlertDialogTitle>
              <AlertDialogDescription>{confirmAction?.description}</AlertDialogDescription>
            </AlertDialogHeader>
            {confirmAction?.isPayment && (
              <div className="py-2">
                <Label className="text-sm font-medium text-gray-700">Payment method</Label>
                <RadioGroup
                  value={confirmPaymentMethod}
                  onValueChange={(v) => setConfirmPaymentMethod(v as "wallet" | "dots")}
                  className="grid grid-cols-2 gap-3 pt-2"
                >
                  <Label
                    htmlFor="payment-wallet"
                    className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 cursor-pointer hover:bg-gray-50 has-[:checked]:border-gray-900 has-[:checked]:ring-1 has-[:checked]:ring-gray-900"
                  >
                    <RadioGroupItem value="wallet" id="payment-wallet" />
                    <Wallet className="h-4 w-4 text-gray-600" />
                    <span>Wallet</span>
                  </Label>
                  <Label
                    htmlFor="payment-dots"
                    className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 cursor-pointer hover:bg-gray-50 has-[:checked]:border-gray-900 has-[:checked]:ring-1 has-[:checked]:ring-gray-900"
                  >
                    <RadioGroupItem value="dots" id="payment-dots" />
                    <span>Bank transfer</span>
                  </Label>
                </RadioGroup>
              </div>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                type="button"
                className="bg-gray-900 hover:bg-gray-800 text-white flex items-center gap-2"
                disabled={actionLoading}
                onClick={async (e) => {
                  e.preventDefault();
                  await confirmAction?.action(confirmAction?.isPayment ? confirmPaymentMethod : undefined);
                  setConfirmAction(null);
                }}
              >
                {actionLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Confirm
                  </>
                ) : (
                  "Confirm"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Deny Dialog with Reason */}
        <Dialog open={!!denyTarget} onOpenChange={(open) => { if (!open) { setDenyTarget(null); setDenyReason(""); } }}>
          <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogTitle className="sr-only">Deny Payout</DialogTitle>
            <DialogDescription className="sr-only">Deny a payout and provide a reason.</DialogDescription>

            {/* Header */}
            <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-gray-900">Deny Payout</h2>
                <p className="text-sm text-gray-500">
                  {denyTarget ? `${formatCurrency(denyTarget.amount)} for ${denyTarget.name}` : ""}
                </p>
              </div>
            </div>

            {/* Content */}
            <div className="px-5 py-4 space-y-4">
              <p className="text-sm text-gray-500">
                This payout will be denied and the freelancer will be notified. This action cannot be undone.
              </p>

              <div>
                <label htmlFor="deny-reason" className="text-xs font-medium text-gray-500 mb-1.5 block">
                  Reason
                </label>
                <textarea
                  id="deny-reason"
                  value={denyReason}
                  onChange={(e) => setDenyReason(e.target.value)}
                  placeholder="Let them know why this was denied..."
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
                className="bg-red-600 hover:bg-red-700 text-white flex items-center gap-2"
                onClick={confirmDeny}
                disabled={!denyReason.trim() || actionLoading}
              >
                {actionLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Deny Payout
                  </>
                ) : (
                  "Deny Payout"
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Payout Detail Modal */}
        <Dialog open={!!selectedPayout} onOpenChange={(open) => { if (!open) setSelectedPayout(null); }}>
          <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogTitle className="sr-only">Payout Details</DialogTitle>
            <DialogDescription className="sr-only">View payout details and take action.</DialogDescription>

            {selectedPayout && (
              <>
                {/* Header */}
                <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
                  <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-xs font-semibold text-gray-600">
                    {selectedPayout.freelancer_name.split(" ").map(n => n[0]).join("")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-base font-semibold text-gray-900">{selectedPayout.freelancer_name}</h2>
                    <p className="text-sm text-gray-500 truncate">{selectedPayout.video_title}</p>
                  </div>
                  {selectedPayout.status === "pending_approval" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-700 flex-shrink-0">
                      Needs review
                    </span>
                  )}
                  {selectedPayout.status === "approved_unpaid" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-100 text-blue-700 flex-shrink-0">
                      Ready to pay
                    </span>
                  )}
                  {selectedPayout.status === "paid" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-700 flex-shrink-0">
                      Paid
                    </span>
                  )}
                  {selectedPayout.status === "link_sent" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-700 flex-shrink-0">
                      Pending
                    </span>
                  )}
                  {selectedPayout.status === "denied" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-50 text-red-600 flex-shrink-0">
                      Denied
                    </span>
                  )}
                </div>

                {/* Content */}
                <div className="px-5 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Amount</p>
                      <p className="text-xl font-bold text-gray-900">{formatCurrency(selectedPayout.amount)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Date</p>
                      <p className="text-sm font-medium text-gray-900">
                        {new Date(selectedPayout.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Email</p>
                      <p className="text-sm text-gray-900">{selectedPayout.freelancer_email}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Type</p>
                      <p className="text-sm text-gray-900 capitalize">{selectedPayout.type}</p>
                    </div>
                    {(selectedPayout.schedule_label || selectedPayout.recurrence_start_date) && (
                      <div className="col-span-2">
                        <p className="text-xs text-gray-500 mb-1">Recurrence</p>
                        <p className="text-sm text-gray-900">
                          {selectedPayout.schedule_label}
                          {selectedPayout.schedule_label && selectedPayout.recurrence_start_date && " · "}
                          {selectedPayout.recurrence_start_date && (
                            <span>Starts {selectedPayout.recurrence_start_date}</span>
                          )}
                        </p>
                      </div>
                    )}
                    {selectedPayout.status === "denied" && selectedPayout.deny_reason && (
                      <div className="col-span-2">
                        <p className="text-xs text-gray-500 mb-1">Deny Reason</p>
                        <p className="text-sm text-red-600">{selectedPayout.deny_reason}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer */}
                {(selectedPayout.status === "pending_approval" || selectedPayout.status === "approved_unpaid" || selectedPayout.status === "link_sent") && (
                  <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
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
                    )}
                    {selectedPayout.status === "link_sent" && (
                      <p className="text-xs text-muted-foreground">Link sent; payout will show as Paid once the recipient claims it.</p>
                    )}
                  </div>
                )}
              </>
            )}
          </DialogContent>
        </Dialog>
      </PageContent>
    </PageLayout>
  );
}