"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Calendar, Users, UserCheck, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { AccountSkeleton } from "@/components/skeletons/account-skeleton";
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
    return <AccountSkeleton />;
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

      <div className="bg-white rounded-xl p-6">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Team Usage</h2>
            <p className="text-base text-gray-700 mt-1">
              Your current team size and billing status
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/dashboard/account/members')}
            className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-white text-sm font-normal text-gray-700 border border-gray-300 px-4 py-2.5 hover:bg-gray-50 hover:text-gray-900 hover:border-gray-400 transition-colors"
          >
            View all members
          </button>
        </div>
        <div className="space-y-0">
          <div className="py-3 border-b border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-gray-700" />
                <span className="text-base font-medium text-gray-700">Team Members</span>
              </div>
              <span className="text-base font-normal text-gray-600">
                {billingData?.adminCount ?? 0} / Infinity free
              </span>
            </div>
            <div className="w-full h-2 bg-blue-200 rounded-full">
              <div className="h-full bg-blue-200 rounded-full" style={{ width: '0%' }} />
            </div>
          </div>
          <div className="py-3 border-b border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-gray-700" />
                <span className="text-base font-medium text-gray-700">Freelancers</span>
              </div>
              <span className="text-base font-normal text-gray-600">
                {billingData?.freelancerCount ?? 0} / Infinity free
              </span>
            </div>
            <div className="w-full h-2 bg-blue-200 rounded-full">
              <div className="h-full bg-blue-200 rounded-full" style={{ width: '0%' }} />
            </div>
          </div>
          <div className="py-3">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-gray-700" />
                <span className="text-base font-medium text-gray-700">Guests</span>
              </div>
              <span className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-white text-sm font-normal text-gray-700 border border-gray-300 px-3 py-1 hover:bg-gray-50 hover:text-gray-900 hover:border-gray-400 transition-colors">
                Unlimited & Free
              </span>
            </div>
            <p className="text-xs text-gray-500 italic ml-6">
              {billingData?.guestCount ?? 0} guest viewers (always free)
            </p>
          </div>
          <div className="pt-4 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <span className="text-lg font-bold text-gray-900">Monthly Total</span>
              <span>
                <span className="text-xl font-semibold text-gray-900">${billingData?.totalMonthly ?? 0}</span>
                <span className="text-sm font-normal text-gray-600">/mo</span>
              </span>
            </div>
            {billingData?.isWithinFreeTier && (
              <p className="text-sm text-green-600 mt-1">You&apos;re within the free tier!</p>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900">Subscription</h2>
          <p className="text-sm text-gray-600 mt-1">
            View and manage your current subscription plan
          </p>
        </div>
        <div className="space-y-6">
          <div className="flex items-center justify-between p-4 border border-gray-300 rounded-lg bg-white">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <p className="text-base font-medium text-gray-700">Current Plan</p>
                {isActive && (
                  <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-sm font-medium text-gray-700">
                    Active
                  </span>
                )}
                {!isActive && billingData?.isWithinFreeTier && (
                  <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-sm font-medium text-gray-700">
                    Free
                  </span>
                )}
                {!isActive && !billingData?.isWithinFreeTier && (
                  <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-sm font-medium text-gray-700">
                    Upgrade Required
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-600">
                {isActive && planType === 'monthly' && 'Pro Plan - Pay per user monthly'}
                {isActive && planType === 'annual' && 'Pro Plan - Pay per user annually'}
                {!isActive && billingData?.isWithinFreeTier && 'Free tier - No payment required'}
                {!isActive && !billingData?.isWithinFreeTier && 'You need to subscribe to add more users'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push('/pricing')}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-white text-sm font-normal text-gray-700 border border-gray-300 px-4 py-2.5 hover:bg-gray-50 hover:text-gray-900 hover:border-gray-400 transition-colors"
            >
              {isActive ? 'Manage Plan' : billingData?.isWithinFreeTier ? 'View Plans' : 'Subscribe Now'}
            </button>
          </div>

            {isActive && (
              <div className="space-y-4">
                <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg">
                  <Calendar className="h-5 w-5 mt-0.5 text-gray-500" />
                  <div>
                    <p className="font-medium text-gray-900">Billing Cycle</p>
                    <p className="text-sm text-gray-600">
                      {planType === 'monthly' ? 'Renews monthly' : 'Renews annually'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    toast({
                      title: 'Cancel Subscription',
                      description: 'Please contact support to cancel your subscription.',
                    });
                  }}
                  className="w-full inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-white text-sm font-normal text-red-600 border border-red-300 px-4 py-2.5 hover:bg-red-50 hover:text-red-700 hover:border-red-400 transition-colors"
                >
                  Cancel Subscription
                </button>
              </div>
            )}
          </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900">Pricing Details</h2>
          <p className="text-sm text-gray-600 mt-1">
            How our per-user pricing works
          </p>
        </div>
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="p-6 border border-gray-200 rounded-lg bg-white">
              <p className="font-semibold text-gray-900 mb-1">Team Members</p>
              <p className="text-2xl font-bold text-gray-900 mb-1">
                ${PRICING.TEAM_MEMBER_MONTHLY}
                <span className="text-sm font-normal text-gray-600">/mo</span>
              </p>
              <p className="text-sm text-gray-600 mt-1">Infinity free, then pay for all</p>
            </div>
            <div className="p-6 border border-gray-200 rounded-lg bg-white">
              <p className="font-semibold text-gray-900 mb-1">Freelancers</p>
              <p className="text-2xl font-bold text-gray-900 mb-1">
                ${PRICING.FREELANCER_MONTHLY}
                <span className="text-sm font-normal text-gray-600">/mo</span>
              </p>
              <p className="text-sm text-gray-600 mt-1">Infinity free, then pay for all</p>
            </div>
            <div className="p-6 border border-green-300 rounded-lg bg-green-50">
              <p className="font-semibold text-green-700 mb-1">Guests</p>
              <p className="text-2xl font-bold text-green-700 mb-1">Free</p>
              <p className="text-sm text-green-600 mt-1">Unlimited guest viewers</p>
            </div>
          </div>
          <p className="text-sm text-gray-600">
            <strong className="font-bold">How it works:</strong> Stay within the free limits and pay nothing. 
            Once you exceed either limit, you pay for <em>all</em> users in that tier, not just the overage.
          </p>
        </div>
      </div>
    </div>
  );
}
