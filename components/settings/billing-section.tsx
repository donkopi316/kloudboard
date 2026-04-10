"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PRICING, PLAN_LIMITS } from "@/lib/pricing";
import { apiFetch } from "@/lib/api-client";
import { createClient } from "@/lib/supabase/client";
import { ExternalLink } from "lucide-react";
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

  return (
    <div>
      {/* Current Plan */}
      <div className="py-6">
        <div className="flex gap-8">
          <div className="w-44 shrink-0 pt-0.5">
            <h3 className="text-sm font-medium text-foreground">Plan</h3>
            <p className="text-xs text-muted-foreground mt-1">
              {isPro ? "Pro" : "Free"}
            </p>
          </div>
          <div className="flex-1">
            <div className="flex items-baseline gap-1 mb-1">
              <span className="text-2xl font-semibold text-gray-900">${monthlyTotal}</span>
              <span className="text-muted-foreground text-sm">/month</span>
            </div>
            <p className="text-xs text-gray-400">
              {isPro
                ? `${totalSeats} seats × $${PRICING.MEMBER_MONTHLY}/seat/month`
                : `${freeSeats} seats free · $${PRICING.MEMBER_MONTHLY}/seat/month on Pro`}
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-gray-200" />

      {/* Seats */}
      <div className="py-6">
        <div className="flex gap-8">
          <div className="w-44 shrink-0 pt-0.5">
            <h3 className="text-sm font-medium text-foreground">Seats</h3>
          </div>
          <div className="flex-1">
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between py-3.5 px-4 border-b border-gray-100">
                <div>
                  <p className="text-sm font-medium text-gray-900">Total seats</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{freeSeats} included free</p>
                </div>
                <span className="text-lg font-semibold text-gray-900 tabular-nums">{totalSeats}</span>
              </div>
              {paidSeats > 0 && (
                <div className="flex items-center justify-between py-3.5 px-4 border-b border-gray-100">
                  <div>
                    <p className="text-sm font-medium text-gray-900">Paid seats</p>
                    <p className="text-xs text-muted-foreground mt-0.5">${PRICING.MEMBER_MONTHLY}/seat/month</p>
                  </div>
                  <span className="text-lg font-semibold text-gray-900 tabular-nums">{paidSeats}</span>
                </div>
              )}
              <div className="flex items-center justify-between py-3.5 px-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">Guests</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Always free</p>
                </div>
                <span className="text-lg font-semibold text-gray-900 tabular-nums">{guests.length}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-gray-200" />

      {/* Limits */}
      <div className="py-6">
        <div className="flex gap-8">
          <div className="w-44 shrink-0 pt-0.5">
            <h3 className="text-sm font-medium text-foreground">Limits</h3>
          </div>
          <div className="flex-1">
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between py-3.5 px-4 border-b border-gray-100">
                <div>
                  <p className="text-sm font-medium text-gray-900">Storage</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {isPro
                      ? `${PLAN_LIMITS.pro.storageGBPerSeat} GB per seat`
                      : `${PLAN_LIMITS.free.storageGB} GB total`}
                  </p>
                </div>
                <span className="text-sm font-medium text-gray-500">
                  {isPro
                    ? `${totalSeats * PLAN_LIMITS.pro.storageGBPerSeat} GB`
                    : `${PLAN_LIMITS.free.storageGB} GB`}
                </span>
              </div>
              <div className="flex items-center justify-between py-3.5 px-4 border-b border-gray-100">
                <div>
                  <p className="text-sm font-medium text-gray-900">AI Credits</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {isPro
                      ? `${PLAN_LIMITS.pro.aiTokensPerSeat.toLocaleString()} per seat`
                      : `${PLAN_LIMITS.free.aiTokens.toLocaleString()} total`}
                  </p>
                </div>
                <span className="text-sm font-medium text-gray-500">
                  {isPro
                    ? `${(totalSeats * PLAN_LIMITS.pro.aiTokensPerSeat).toLocaleString()}`
                    : `${PLAN_LIMITS.free.aiTokens.toLocaleString()}`}
                </span>
              </div>
              <div className="flex items-center justify-between py-3.5 px-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">Projects</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {isPro ? "Unlimited" : `${PLAN_LIMITS.free.projects} projects`}
                  </p>
                </div>
                <span className="text-sm font-medium text-gray-500">
                  {isPro ? "∞" : PLAN_LIMITS.free.projects}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-gray-200" />

      {/* Link to pricing / manage */}
      <div className="py-4 flex gap-2">
        {isPro && (
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-gray-500 gap-1.5 h-7"
            onClick={() => {
              openCustomerPortal().catch(() => {});
            }}
          >
            <ExternalLink className="h-3 w-3" />
            Manage Plan
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="text-xs text-gray-500 gap-1.5 h-7"
          onClick={() => window.open("/pricing", "_blank")}
        >
          <ExternalLink className="h-3 w-3" />
          View full pricing
        </Button>
      </div>
    </div>
  );
}
