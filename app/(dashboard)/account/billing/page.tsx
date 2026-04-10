"use client";

export const dynamic = "force-dynamic";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Calendar, Users, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { BillingSkeleton } from "@/components/skeletons/account-skeleton";
import { PRICING } from "@/lib/pricing";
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

  const planType = subscriptionData?.subscription_plan || "monthly";
  const isActive = subscriptionData?.subscription_status === "active";

  return (
    <div className="space-y-8">
      <div className="animate-premium-in">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-gray-900">Billing</h1>
        <p className="text-[15px] text-gray-500 mt-1.5">
          Manage your subscription and billing information
        </p>
      </div>

      {/* Team Usage Card */}
      <div className="border border-gray-200/60 rounded-2xl overflow-hidden bg-white shadow-sm animate-premium-in-delay-1">
        <div className="flex items-center justify-between px-8 py-5">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Team Usage</h2>
            <p className="text-xs text-muted-foreground">Your current team size and billing status</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push('/account/members')}
          >
            View all members
          </Button>
        </div>

        <div className="border-t border-gray-200 px-6 py-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-700">Members</span>
              </div>
              <span className="text-sm text-muted-foreground tabular-nums">
                {memberCount} / Infinity free
              </span>
            </div>
            <div className="w-full h-1.5 bg-gray-100 rounded-full">
              <div className="h-full bg-gray-300 rounded-full" style={{ width: '0%' }} />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-gray-500" />
              <span className="text-sm font-medium text-gray-700">Guests</span>
              <span className="text-xs text-muted-foreground">
                ({billingData?.guestCount ?? 0} guest viewers)
              </span>
            </div>
            <span className="text-xs font-medium text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
              Always free
            </span>
          </div>
        </div>

        <div className="border-t border-gray-100 bg-gray-50/30 px-8 py-4 flex items-center justify-between">
          <div>
            <span className="text-sm font-semibold text-gray-900">Monthly Total</span>
            {billingData?.isWithinFreeTier && (
              <p className="text-[13px] text-emerald-600 mt-0.5">You&apos;re within the free tier!</p>
            )}
          </div>
          <span>
            <span className="text-2xl font-semibold text-gray-900 tabular-nums tracking-tight">${billingData?.totalMonthly ?? 0}</span>
            <span className="text-[13px] text-gray-400 ml-0.5">/mo</span>
          </span>
        </div>
      </div>

      {/* Subscription Card */}
      <div className="border border-gray-200/60 rounded-2xl overflow-hidden bg-white shadow-sm animate-premium-in-delay-2">
        <div className="px-8 py-5">
          <h2 className="text-sm font-semibold text-gray-900">Subscription</h2>
          <p className="text-[13px] text-gray-400 mt-0.5">View and manage your current subscription plan</p>
        </div>

        <div className="border-t border-gray-100 px-8 py-5">
          <div className="flex items-center justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <p className="text-sm font-medium text-gray-900">Current Plan</p>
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
              <p className="text-[13px] text-gray-400">
                {isActive && planType === 'monthly' && 'Pro Plan - Pay per user monthly'}
                {isActive && planType === 'annual' && 'Pro Plan - Pay per user annually'}
                {!isActive && billingData?.isWithinFreeTier && 'Free tier - No payment required'}
                {!isActive && !billingData?.isWithinFreeTier && 'You need to subscribe to add more users'}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (isActive) {
                  posthog.capture("billing_portal_opened", { plan_type: planType });
                  openCustomerPortal().catch(() => {});
                } else {
                  posthog.capture("upgrade_plan_clicked", { source: "billing_page", is_within_free_tier: billingData?.isWithinFreeTier });
                  router.push('/pricing');
                }
              }}
            >
              {isActive ? 'Manage Plan' : billingData?.isWithinFreeTier ? 'View Plans' : 'Subscribe Now'}
            </Button>
          </div>

          {isActive && (
            <div className="mt-5 space-y-3">
              <div className="flex items-center gap-3 p-3.5 bg-gray-50/80 rounded-xl">
                <Calendar className="h-4 w-4 text-gray-400" />
                <div>
                  <p className="text-sm font-medium text-gray-900">Billing Cycle</p>
                  <p className="text-[13px] text-gray-400">
                    {planType === 'monthly' ? 'Renews monthly' : 'Renews annually'}
                  </p>
                </div>
              </div>

              <Button
                variant="ghost"
                size="sm"
                className="w-full text-red-500 hover:text-red-600 hover:bg-red-50/80 border border-red-200/60 rounded-xl"
                onClick={() => {
                  posthog.capture("cancel_subscription_clicked", { plan_type: planType });
                  openCustomerPortal().catch(() => {});
                }}
              >
                Cancel Subscription
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Pricing Details Card */}
      <div className="border border-gray-200/60 rounded-2xl overflow-hidden bg-white shadow-sm animate-premium-in-delay-2">
        <div className="px-8 py-5">
          <h2 className="text-sm font-semibold text-gray-900">Pricing Details</h2>
          <p className="text-[13px] text-gray-400 mt-0.5">How our per-user pricing works</p>
        </div>

        <div className="border-t border-gray-100 px-8 py-5 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="p-5 border border-gray-200/60 rounded-2xl bg-gray-50/30">
              <p className="text-sm font-medium text-gray-900 mb-1.5">Members</p>
              <p className="text-2xl font-semibold text-gray-900 tracking-tight">
                ${PRICING.MEMBER_MONTHLY}
                <span className="text-[13px] font-normal text-gray-400 ml-0.5">/mo</span>
              </p>
              <p className="text-[13px] text-gray-400 mt-1.5">Infinity free, then pay for all</p>
            </div>
            <div className="p-5 border border-emerald-200/60 rounded-2xl bg-emerald-50/30">
              <p className="text-sm font-medium text-emerald-700 mb-1.5">Guests</p>
              <p className="text-2xl font-semibold text-emerald-700 tracking-tight">Free</p>
              <p className="text-[13px] text-emerald-600/80 mt-1.5">Unlimited guest viewers</p>
            </div>
          </div>
          <p className="text-[13px] text-gray-400">
            <strong className="font-medium text-gray-600">How it works:</strong> Stay within the free limits and pay nothing.
            Once you exceed the limit, you pay for <em>all</em> members, not just the overage.
          </p>
        </div>
      </div>
    </div>
  );
}
