"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PRICING, PLAN_LIMITS } from "@/lib/pricing";
import { apiFetch } from "@/lib/api-client";
import { createClient } from "@/lib/supabase/client";
import { ExternalLink, ArrowRight } from "lucide-react";
import { useAccountBilling } from "@/hooks/use-account-billing";
import { openCustomerPortal } from "@/lib/stripe/checkout";
import { useStorageQuota } from "@/hooks/use-storage-quota";
import { formatBytes } from "@/lib/storage/quota";
import { useProjectContext } from "@/contexts/project-context";

interface BillingSectionProps {
  projectId: string;
}

type TeamMember = {
  role_tier?: string | null;
  is_owner?: boolean | null;
  [key: string]: any;
};

export function BillingSection({ projectId }: BillingSectionProps) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();
  const router = useRouter();
  const { projects } = useProjectContext();
  const { quota: storageQuota } = useStorageQuota(projectId);

  const getAuthHeaders = useCallback(async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      let currentSession = session;
      if (
        currentSession?.expires_at &&
        currentSession.expires_at <= Math.floor(Date.now() / 1000) + 60
      ) {
        const { data, error: refreshError } = await supabase.auth.refreshSession();
        if (!refreshError) currentSession = data.session ?? currentSession;
      }
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (currentSession?.access_token) headers.Authorization = `Bearer ${currentSession.access_token}`;
      return headers;
    } catch {
      return { "Content-Type": "application/json" };
    }
  }, [supabase]);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const response = await apiFetch(`/api/projects/${projectId}/team`, { headers, credentials: "include", cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        setMembers(data.members || []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [projectId, getAuthHeaders]);

  useEffect(() => { loadMembers(); }, [loadMembers]);

  const { data: accountBilling } = useAccountBilling();
  const isPro = accountBilling?.subscriptionData?.subscription_status === "active";

  const freeSeats = PLAN_LIMITS.free.seats;
  const billableMembers = members.filter((m) => !m.is_owner && m.role_tier !== "guest");
  const guests = members.filter((m) => m.role_tier === "guest");
  const totalSeats = billableMembers.length + 1; // +1 for owner
  const paidSeats = isPro ? totalSeats : 0;
  const monthlyTotal = paidSeats * PRICING.MEMBER_MONTHLY;

  if (loading) {
    return (
      <div className="space-y-4 py-6">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  const storageLimit = isPro
    ? totalSeats * PLAN_LIMITS.pro.storageGBPerSeat
    : PLAN_LIMITS.free.storageGB;
  const aiLimit = isPro
    ? totalSeats * PLAN_LIMITS.pro.aiTokensPerSeat
    : PLAN_LIMITS.free.aiTokens;
  const projectLimit = isPro ? null : PLAN_LIMITS.free.projects;
  const projectCount = projects.length;

  // Actual usage values
  const storageUsedDisplay = storageQuota ? formatBytes(storageQuota.used) : "0 B";
  const storageLimitDisplay = storageQuota ? formatBytes(storageQuota.limit) : `${storageLimit} GB`;

  return (
    <div className="space-y-6">
      {/* Plan + Price */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-900">
                {isPro ? "Pro Plan" : "Free Plan"}
              </h3>
              <span className="text-[10px] font-medium text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                {isPro ? "Active" : "Free"}
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              {isPro
                ? `${totalSeats} seats at $${PRICING.MEMBER_MONTHLY}/seat/month`
                : `Up to ${freeSeats} members included`}
            </p>
          </div>
          <div className="flex items-baseline gap-0.5">
            <span className="text-2xl font-semibold text-gray-900 tabular-nums">${monthlyTotal}</span>
            <span className="text-sm text-gray-400">/mo</span>
          </div>
        </div>
        <div className="border-t border-gray-200 bg-gray-50/60 px-5 py-3 flex items-center gap-2">
          {isPro ? (
            <>
              <Button
                variant="outline"
                size="sm"
                className="text-xs gap-1.5 h-8"
                onClick={() => { openCustomerPortal().catch(() => {}); }}
              >
                <ExternalLink className="h-3 w-3" />
                Manage Plan
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs gap-1.5 h-8 text-gray-500"
                onClick={() => window.open("/pricing", "_blank")}
              >
                View pricing
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              className="h-8 px-4 text-xs font-medium bg-gray-900 text-white hover:bg-gray-800 gap-1.5"
              onClick={() => router.push("/pricing")}
            >
              Upgrade to Pro
              <ArrowRight className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>

      {/* Seats + Usage — single table */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-[1fr_auto_auto] gap-4 items-center px-5 py-2.5 bg-gray-50/60 border-b border-gray-200">
          <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Resource</span>
          <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider text-right">Used</span>
          <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider text-right w-20">Limit</span>
        </div>
        <div className="divide-y divide-gray-100">
          {/* Seats */}
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 items-center px-5 py-3">
            <span className="text-[13px] text-gray-700">Seats</span>
            <span className="text-[13px] text-gray-500 tabular-nums text-right">{totalSeats}</span>
            <span className="text-[13px] font-medium text-gray-900 tabular-nums text-right w-20">
              {isPro ? "Unlimited" : String(freeSeats)}
            </span>
          </div>
          {/* Guests */}
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 items-center px-5 py-3">
            <div>
              <span className="text-[13px] text-gray-700">Guests</span>
              <span className="ml-2 text-[11px] text-gray-400">always free</span>
            </div>
            <span className="text-[13px] text-gray-500 tabular-nums text-right">{guests.length}</span>
            <span className="text-[13px] font-medium text-gray-900 tabular-nums text-right w-20">Unlimited</span>
          </div>
          {/* Storage */}
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 items-center px-5 py-3">
            <div>
              <span className="text-[13px] text-gray-700">Storage</span>
              <span className="ml-2 text-[11px] text-gray-400">
                {isPro ? `${PLAN_LIMITS.pro.storageGBPerSeat} GB/seat` : "included"}
              </span>
            </div>
            <span className="text-[13px] text-gray-500 tabular-nums text-right">{storageUsedDisplay}</span>
            <span className="text-[13px] font-medium text-gray-900 tabular-nums text-right w-20">{storageLimitDisplay}</span>
          </div>
          {/* AI Credits */}
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 items-center px-5 py-3">
            <div>
              <span className="text-[13px] text-gray-700">AI Credits</span>
              <span className="ml-2 text-[11px] text-gray-400">
                {isPro ? `${PLAN_LIMITS.pro.aiTokensPerSeat.toLocaleString()}/seat` : "included"}
              </span>
            </div>
            <span className="text-[13px] text-gray-500 tabular-nums text-right">—</span>
            <span className="text-[13px] font-medium text-gray-900 tabular-nums text-right w-20">{aiLimit.toLocaleString()}</span>
          </div>
          {/* Projects */}
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 items-center px-5 py-3">
            <span className="text-[13px] text-gray-700">Projects</span>
            <span className="text-[13px] text-gray-500 tabular-nums text-right">{projectCount}</span>
            <span className="text-[13px] font-medium text-gray-900 tabular-nums text-right w-20">
              {projectLimit !== null ? String(projectLimit) : "Unlimited"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
