"use client";

export const dynamic = "force-dynamic";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Calendar, Users, Eye, ExternalLink, HardDrive, Sparkles, FolderOpen, ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { BillingSkeleton } from "@/components/skeletons/account-skeleton";
import { PRICING, PLAN_LIMITS } from "@/lib/pricing";
import { useAuth } from "@/contexts/auth-context";
import { useAccountBilling } from "@/hooks/use-account-billing";
import { openCustomerPortal } from "@/lib/stripe/checkout";
import posthog from "posthog-js";

export default function BillingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user: authUser, loading: authLoading } = useAuth();
  const {
    data: accountBilling,
    isLoading,
  } = useAccountBilling();

  useEffect(() => {
    if (!authLoading && !authUser) {
      router.push("/login");
    }
  }, [authLoading, authUser, router]);

  if (authLoading || isLoading) {
    return <BillingSkeleton />;
  }

  if (!accountBilling) {
    return <BillingSkeleton />;
  }

  const { subscriptionData, billingData } = accountBilling;

  const memberCount =
    (billingData?.adminCount ?? 0) + (billingData?.freelancerCount ?? 0);
  const guestCount = billingData?.guestCount ?? 0;

  const planType = subscriptionData?.subscription_plan || "monthly";
  const isActive = subscriptionData?.subscription_status === "active";
  const freeSeats = PLAN_LIMITS.free.seats;

  return (
    <div className="space-y-6">
      <div className="animate-premium-in">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-gray-900">Billing</h1>
        <p className="text-[15px] text-gray-500 mt-1.5">
          Manage your subscription and billing information
        </p>
      </div>

      {/* Current Plan Card */}
      <div className="border border-[#E4E7EB] rounded-xl overflow-hidden bg-white animate-premium-in-delay-1">
        <div className="flex items-center justify-between px-6 py-5">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-semibold text-gray-900">
                {isActive ? "Pro Plan" : "Free Plan"}
              </h2>
              {isActive && (
                <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/60">
                  Active
                </span>
              )}
              {!isActive && billingData?.isWithinFreeTier && (
                <span className="text-[10px] font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full">
                  Free
                </span>
              )}
              {!isActive && !billingData?.isWithinFreeTier && (
                <span className="text-[10px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/60">
                  Upgrade Required
                </span>
              )}
            </div>
            <p className="text-[13px] text-gray-400 mt-0.5">
              {isActive && planType === "monthly" && "Billed monthly per seat"}
              {isActive && planType === "annual" && "Billed annually per seat"}
              {!isActive && billingData?.isWithinFreeTier && `Up to ${freeSeats} members included — upgrade for more seats, storage and AI credits`}
              {!isActive && !billingData?.isWithinFreeTier && "You need a Pro subscription to add more members"}
            </p>
          </div>
          <div className="text-right">
            <div className="flex items-baseline gap-0.5">
              <span className="text-2xl font-semibold text-gray-900 tabular-nums tracking-tight">
                ${billingData?.totalMonthly ?? 0}
              </span>
              <span className="text-[13px] text-gray-400">/mo</span>
            </div>
          </div>
        </div>
        <div className="border-t border-[#E4E7EB] bg-gray-50/50 px-6 py-3 flex items-center gap-2">
          {isActive ? (
            <Button
              size="sm"
              className="text-xs h-8 bg-gray-900 text-white hover:bg-gray-800"
              onClick={() => {
                posthog.capture("billing_portal_opened", { plan_type: planType });
                openCustomerPortal().catch(() => {});
              }}
            >
              Manage Plan
            </Button>
          ) : (
            <Button
              size="sm"
              className="h-9 px-4 text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 gap-1.5 shadow-sm"
              onClick={() => {
                posthog.capture("upgrade_plan_clicked", { source: "billing_page", is_within_free_tier: billingData?.isWithinFreeTier });
                router.push("/pricing");
              }}
            >
              Upgrade to Pro
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
          {isActive && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-gray-500 gap-1.5 h-8"
              onClick={() => window.open("/pricing", "_blank")}
            >
              <ExternalLink className="h-3 w-3" />
              View pricing
            </Button>
          )}
        </div>
      </div>

      {/* Team Usage Card */}
      <div className="border border-[#E4E7EB] rounded-xl overflow-hidden bg-white animate-premium-in-delay-1">
        <div className="flex items-center justify-between px-6 py-4">
          <h2 className="text-sm font-semibold text-gray-900">Team</h2>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-gray-500 h-7"
            onClick={() => router.push("/account/members")}
          >
            View all members
          </Button>
        </div>
        <div className="border-t border-[#E4E7EB]">
          <div className="flex items-center justify-between px-6 py-3 border-b border-[#E4E7EB]">
            <div className="flex items-center gap-2.5">
              <Users className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-sm text-gray-700">Members</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-900 tabular-nums">{memberCount}</span>
              {!isActive && (
                <span className="text-xs text-gray-400">/ {freeSeats} free</span>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between px-6 py-3">
            <div className="flex items-center gap-2.5">
              <Eye className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-sm text-gray-700">Guests</span>
              <span className="text-xs text-gray-400">Always free</span>
            </div>
            <span className="text-sm font-medium text-gray-900 tabular-nums">{guestCount}</span>
          </div>
        </div>
      </div>

      {/* Usage & Limits Card */}
      <div className="border border-[#E4E7EB] rounded-xl overflow-hidden bg-white animate-premium-in-delay-2">
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-gray-900">Usage & Limits</h2>
        </div>
        <div className="border-t border-[#E4E7EB] px-6 py-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <HardDrive className="h-3.5 w-3.5 text-gray-400" />
                <span className="text-sm text-gray-700">Storage</span>
              </div>
              <span className="text-xs text-gray-500 tabular-nums">
                {isActive ? `${memberCount * PLAN_LIMITS.pro.storageGBPerSeat} GB` : `${PLAN_LIMITS.free.storageGB} GB`}
              </span>
            </div>
            <div className="w-full h-1.5 bg-gray-100 rounded-full">
              <div className="h-full bg-gray-300 rounded-full" style={{ width: "0%" }} />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-gray-400" />
                <span className="text-sm text-gray-700">AI Credits</span>
              </div>
              <span className="text-xs text-gray-500 tabular-nums">
                {isActive
                  ? (memberCount * PLAN_LIMITS.pro.aiTokensPerSeat).toLocaleString()
                  : PLAN_LIMITS.free.aiTokens.toLocaleString()}
              </span>
            </div>
            <div className="w-full h-1.5 bg-gray-100 rounded-full">
              <div className="h-full bg-gray-300 rounded-full" style={{ width: "0%" }} />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-3.5 w-3.5 text-gray-400" />
                <span className="text-sm text-gray-700">Projects</span>
              </div>
              <span className="text-xs text-gray-500 tabular-nums">
                {isActive ? "Unlimited" : PLAN_LIMITS.free.projects}
              </span>
            </div>
            {!isActive && (
              <div className="w-full h-1.5 bg-gray-100 rounded-full">
                <div className="h-full bg-gray-300 rounded-full" style={{ width: "0%" }} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pricing Details Card */}
      <div className="border border-[#E4E7EB] rounded-xl overflow-hidden bg-white animate-premium-in-delay-2">
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-gray-900">Pricing</h2>
          <p className="text-[13px] text-gray-400 mt-0.5">How per-seat pricing works</p>
        </div>
        <div className="border-t border-[#E4E7EB] px-6 py-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="p-4 border border-[#E4E7EB] rounded-xl bg-gray-50/30">
              <p className="text-sm font-medium text-gray-900 mb-1">Members</p>
              <p className="text-xl font-semibold text-gray-900 tabular-nums tracking-tight">
                ${PRICING.MEMBER_MONTHLY}
                <span className="text-[13px] font-normal text-gray-400 ml-0.5">/seat/mo</span>
              </p>
              <p className="text-[12px] text-gray-400 mt-1">First {freeSeats} members free, then all seats are billed</p>
            </div>
            <div className="p-4 border border-[#E4E7EB] rounded-xl bg-gray-50/30">
              <p className="text-sm font-medium text-gray-900 mb-1">Guests</p>
              <p className="text-xl font-semibold text-gray-900 tracking-tight">Free</p>
              <p className="text-[12px] text-gray-400 mt-1">Unlimited guest viewers at no cost</p>
            </div>
          </div>
        </div>
      </div>

      {/* Cancel Subscription (only for active subscribers) */}
      {isActive && (
        <div className="border border-[#E4E7EB] rounded-xl overflow-hidden bg-white animate-premium-in-delay-2">
          <div className="px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Calendar className="h-4 w-4 text-gray-400" />
              <div>
                <p className="text-sm font-medium text-gray-900">Billing Cycle</p>
                <p className="text-[13px] text-gray-400">
                  {planType === "monthly" ? "Renews monthly" : "Renews annually"}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-red-500 hover:text-red-600 hover:bg-red-50/80 h-8"
              onClick={() => {
                posthog.capture("cancel_subscription_clicked", { plan_type: planType });
                openCustomerPortal().catch(() => {});
              }}
            >
              Cancel Subscription
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
