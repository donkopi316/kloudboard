"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PRICING, PLAN_LIMITS } from "@/lib/pricing";
import { apiFetch } from "@/lib/api-client";
import { createClient } from "@/lib/supabase/client";
import { ExternalLink, HardDrive, Sparkles, FolderOpen, Users, UserCheck, Eye, ArrowRight } from "lucide-react";
import { useAccountBilling } from "@/hooks/use-account-billing";
import { openCustomerPortal } from "@/lib/stripe/checkout";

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

  return (
    <div className="space-y-6">
      {/* Current Plan Card */}
      <div className="border border-[#E4E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-900">
                {isPro ? "Pro Plan" : "Free Plan"}
              </h3>
              {isPro ? (
                <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/60">
                  Active
                </span>
              ) : (
                <span className="text-[10px] font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full">
                  Free
                </span>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              {isPro
                ? `${totalSeats} seats at $${PRICING.MEMBER_MONTHLY}/seat/month`
                : `Up to ${freeSeats} members included`}
            </p>
          </div>
          <div className="text-right">
            <div className="flex items-baseline gap-0.5">
              <span className="text-2xl font-semibold text-gray-900 tabular-nums">${monthlyTotal}</span>
              <span className="text-sm text-gray-400">/mo</span>
            </div>
          </div>
        </div>
        <div className="border-t border-[#E4E7EB] bg-gray-50/50 px-5 py-3 flex items-center gap-2">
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
                className="text-xs gap-1.5 h-8"
                onClick={() => window.open("/pricing", "_blank")}
              >
                <ExternalLink className="h-3 w-3" />
                View pricing
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              className="h-9 px-4 text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 gap-1.5 shadow-sm"
              onClick={() => router.push("/pricing")}
            >
              Upgrade to Pro
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Seats Card */}
      <div className="border border-[#E4E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5">
          <h3 className="text-sm font-semibold text-gray-900">Seats</h3>
        </div>
        <div className="border-t border-[#E4E7EB]">
          <div className="flex items-center justify-between px-5 py-3 border-b border-[#E4E7EB]">
            <div className="flex items-center gap-2.5">
              <Users className="h-3.5 w-3.5 text-blue-500" />
              <span className="text-sm text-gray-700">Total seats</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-900 tabular-nums">{totalSeats}</span>
              {!isPro && (
                <span className="text-xs text-gray-400">/ {freeSeats} free</span>
              )}
            </div>
          </div>
          {isPro && paidSeats > 0 && (
            <div className="flex items-center justify-between px-5 py-3 border-b border-[#E4E7EB]">
              <div className="flex items-center gap-2.5">
                <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-sm text-gray-700">Paid seats</span>
              </div>
              <span className="text-sm font-medium text-gray-900 tabular-nums">{paidSeats}</span>
            </div>
          )}
          <div className="flex items-center justify-between px-5 py-3">
            <div className="flex items-center gap-2.5">
              <Eye className="h-3.5 w-3.5 text-violet-500" />
              <span className="text-sm text-gray-700">Guests</span>
              <span className="text-xs text-gray-400">Always free</span>
            </div>
            <span className="text-sm font-medium text-gray-900 tabular-nums">{guests.length}</span>
          </div>
        </div>
      </div>

      {/* Usage & Limits Card */}
      <div className="border border-[#E4E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5">
          <h3 className="text-sm font-semibold text-gray-900">Usage & Limits</h3>
        </div>
        <div className="border-t border-[#E4E7EB] px-5 py-4 space-y-4">
          {/* Storage */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <HardDrive className="h-3.5 w-3.5 text-blue-500" />
                <span className="text-sm text-gray-700">Storage</span>
              </div>
              <span className="text-xs text-gray-500 tabular-nums">{storageLimit} GB</span>
            </div>
            <div className="w-full h-1.5 bg-blue-100 rounded-full">
              <div className="h-full bg-blue-500 rounded-full" style={{ width: "0%" }} />
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              {isPro ? `${PLAN_LIMITS.pro.storageGBPerSeat} GB per seat` : `${PLAN_LIMITS.free.storageGB} GB included`}
            </p>
          </div>

          {/* AI Credits */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                <span className="text-sm text-gray-700">AI Credits</span>
              </div>
              <span className="text-xs text-gray-500 tabular-nums">{aiLimit.toLocaleString()}</span>
            </div>
            <div className="w-full h-1.5 bg-amber-100 rounded-full">
              <div className="h-full bg-amber-500 rounded-full" style={{ width: "0%" }} />
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              {isPro ? `${PLAN_LIMITS.pro.aiTokensPerSeat.toLocaleString()} per seat` : `${PLAN_LIMITS.free.aiTokens.toLocaleString()} included`}
            </p>
          </div>

          {/* Projects */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-sm text-gray-700">Projects</span>
              </div>
              <span className="text-xs text-gray-500 tabular-nums">
                {projectLimit !== null ? projectLimit : "Unlimited"}
              </span>
            </div>
            {projectLimit !== null && (
              <div className="w-full h-1.5 bg-emerald-100 rounded-full">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: "0%" }} />
              </div>
            )}
            <p className="text-[11px] text-gray-400 mt-1">
              {isPro ? "Unlimited projects" : `${PLAN_LIMITS.free.projects} projects included`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
