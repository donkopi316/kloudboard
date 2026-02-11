"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Calendar, Users, UserCheck, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { BillingSkeleton } from "@/components/skeletons/account-skeleton";
import { PRICING, calculateBilling } from "@/lib/pricing";
import { useAuth } from "@/contexts/auth-context";

interface BillingData {
  adminCount: number;
  freelancerCount: number;
  guestCount: number;
  billableAdmins: number;
  billableFreelancers: number;
  isWithinFreeTier: boolean;
  exceedsAdminLimit: boolean;
  exceedsFreelancerLimit: boolean;
  totalMonthly: number;
  totalAnnual: number;
}

const getDefaultBillingData = (): BillingData => ({
  adminCount: 0,
  freelancerCount: 0,
  guestCount: 0,
  billableAdmins: 0,
  billableFreelancers: 0,
  isWithinFreeTier: true,
  exceedsAdminLimit: false,
  exceedsFreelancerLimit: false,
  totalMonthly: 0,
  totalAnnual: 0,
});

export default function BillingPage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [subscriptionData, setSubscriptionData] = useState<any>(null);
  const [billingData, setBillingData] = useState<BillingData | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();
  const auth = useAuth();

  useEffect(() => {
    async function loadUser() {
      const user = auth?.user;
      if (!user) {
        router.push("/login");
        return;
      }
      setUser(user);

      const { data: userData } = await supabase
        .from('users')
        .select('subscription_status, subscription_plan, stripe_customer_id')
        .eq('id', user.id)
        .single();

      setSubscriptionData(userData);

      try {
        const { data: userProjects } = await supabase
          .from('projects')
          .select('id')
          .eq('user_id', user.id);

        if (userProjects && userProjects.length > 0) {
          const projectIds = userProjects.map(p => p.id);
          const { data: teamMembers } = await supabase
            .from('project_members')
            .select('id, user_id, role_tier')
            .eq('is_owner', false)
            .in('project_id', projectIds);

          const uniqueAdmins = new Set<string>();
          const uniqueFreelancers = new Set<string>();
          const uniqueGuests = new Set<string>();

          teamMembers?.forEach(m => {
            if (m.user_id) {
              if (m.role_tier === 'admin') uniqueAdmins.add(m.user_id);
              else if (m.role_tier === 'freelancer') uniqueFreelancers.add(m.user_id);
              else if (m.role_tier === 'guest') uniqueGuests.add(m.user_id);
            }
          });

          const adminCount = uniqueAdmins.size;
          const freelancerCount = uniqueFreelancers.size;
          const guestCount = uniqueGuests.size;

          const planType = (userData?.subscription_plan || 'monthly') as 'monthly' | 'annual';
          const billing = calculateBilling(adminCount, freelancerCount, planType);

          setBillingData({
            ...billing,
            adminCount,
            freelancerCount,
            guestCount,
          });
        } else {
          setBillingData(getDefaultBillingData());
        }
      } catch (e) {
        console.error('Failed to calculate billing data:', e);
        setBillingData(getDefaultBillingData());
      }

      setLoading(false);
    }
    if (auth?.user) {
      loadUser();
    }
  }, [auth, router, supabase]);

  if (loading) {
    return <BillingSkeleton />;
  }

  const planType = subscriptionData?.subscription_plan || 'monthly';
  const isActive = subscriptionData?.subscription_status === 'active';

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Billing</h1>
        <p className="text-sm text-gray-600 mt-1">
          Manage your subscription and billing information
        </p>
      </div>

      {/* Team Usage Card */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Team Usage</h2>
            <p className="text-xs text-muted-foreground">Your current team size and billing status</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push('/dashboard/account/members')}
          >
            View all members
          </Button>
        </div>

        <div className="border-t border-gray-200 px-6 py-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-700">Team Members</span>
              </div>
              <span className="text-sm text-muted-foreground tabular-nums">
                {billingData?.adminCount ?? 0} / Infinity free
              </span>
            </div>
            <div className="w-full h-1.5 bg-gray-100 rounded-full">
              <div className="h-full bg-gray-300 rounded-full" style={{ width: '0%' }} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-700">Freelancers</span>
              </div>
              <span className="text-sm text-muted-foreground tabular-nums">
                {billingData?.freelancerCount ?? 0} / Infinity free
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

        <div className="border-t border-gray-200 bg-gray-50/50 px-6 py-3 flex items-center justify-between">
          <div>
            <span className="text-sm font-semibold text-gray-900">Monthly Total</span>
            {billingData?.isWithinFreeTier && (
              <p className="text-xs text-green-600">You&apos;re within the free tier!</p>
            )}
          </div>
          <span>
            <span className="text-xl font-bold text-gray-900 tabular-nums">${billingData?.totalMonthly ?? 0}</span>
            <span className="text-xs text-muted-foreground">/mo</span>
          </span>
        </div>
      </div>

      {/* Subscription Card */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-gray-900">Subscription</h2>
          <p className="text-xs text-muted-foreground">View and manage your current subscription plan</p>
        </div>

        <div className="border-t border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-gray-900">Current Plan</p>
                {isActive && (
                  <span className="text-[10px] font-medium text-green-700 bg-green-50 px-1.5 py-0.5 rounded-full border border-green-200">
                    Active
                  </span>
                )}
                {!isActive && billingData?.isWithinFreeTier && (
                  <span className="text-[10px] font-medium text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded-full">
                    Free
                  </span>
                )}
                {!isActive && !billingData?.isWithinFreeTier && (
                  <span className="text-[10px] font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full border border-amber-200">
                    Upgrade Required
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {isActive && planType === 'monthly' && 'Pro Plan - Pay per user monthly'}
                {isActive && planType === 'annual' && 'Pro Plan - Pay per user annually'}
                {!isActive && billingData?.isWithinFreeTier && 'Free tier - No payment required'}
                {!isActive && !billingData?.isWithinFreeTier && 'You need to subscribe to add more users'}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push('/pricing')}
            >
              {isActive ? 'Manage Plan' : billingData?.isWithinFreeTier ? 'View Plans' : 'Subscribe Now'}
            </Button>
          </div>

          {isActive && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                <Calendar className="h-4 w-4 text-gray-500" />
                <div>
                  <p className="text-sm font-medium text-gray-900">Billing Cycle</p>
                  <p className="text-xs text-muted-foreground">
                    {planType === 'monthly' ? 'Renews monthly' : 'Renews annually'}
                  </p>
                </div>
              </div>

              <Button
                variant="ghost"
                size="sm"
                className="w-full text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200"
                onClick={() => {
                  toast({
                    title: 'Cancel Subscription',
                    description: 'Please contact support to cancel your subscription.',
                  });
                }}
              >
                Cancel Subscription
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Pricing Details Card */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-gray-900">Pricing Details</h2>
          <p className="text-xs text-muted-foreground">How our per-user pricing works</p>
        </div>

        <div className="border-t border-gray-200 px-6 py-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="p-4 border border-gray-200 rounded-xl bg-white">
              <p className="text-sm font-medium text-gray-900 mb-1">Team Members</p>
              <p className="text-2xl font-bold text-gray-900">
                ${PRICING.TEAM_MEMBER_MONTHLY}
                <span className="text-xs font-normal text-muted-foreground">/mo</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1">Infinity free, then pay for all</p>
            </div>
            <div className="p-4 border border-gray-200 rounded-xl bg-white">
              <p className="text-sm font-medium text-gray-900 mb-1">Freelancers</p>
              <p className="text-2xl font-bold text-gray-900">
                ${PRICING.FREELANCER_MONTHLY}
                <span className="text-xs font-normal text-muted-foreground">/mo</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1">Infinity free, then pay for all</p>
            </div>
            <div className="p-4 border border-green-200 rounded-xl bg-green-50/50">
              <p className="text-sm font-medium text-green-700 mb-1">Guests</p>
              <p className="text-2xl font-bold text-green-700">Free</p>
              <p className="text-xs text-green-600 mt-1">Unlimited guest viewers</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            <strong className="font-medium text-gray-700">How it works:</strong> Stay within the free limits and pay nothing.
            Once you exceed either limit, you pay for <em>all</em> users in that tier, not just the overage.
          </p>
        </div>
      </div>
    </div>
  );
}
