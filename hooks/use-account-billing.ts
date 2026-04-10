import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { PRICING, calculateBilling } from "@/lib/pricing";

interface SubscriptionData {
  subscription_status: string | null;
  subscription_plan: "monthly" | "annual" | null;
  stripe_customer_id: string | null;
}

export interface BillingData {
  adminCount: number;
  freelancerCount: number;
  guestCount: number;
  memberCount: number;
  billableMembers: number;
  isWithinFreeTier: boolean;
  exceedsMemberLimit: boolean;
  totalMonthly: number;
  totalAnnual: number;
}

export interface AccountBillingResult {
  subscriptionData: SubscriptionData | null;
  billingData: BillingData;
}

const getDefaultBillingData = (): BillingData => ({
  adminCount: 0,
  freelancerCount: 0,
  guestCount: 0,
  memberCount: 0,
  billableMembers: 0,
  isWithinFreeTier: true,
  exceedsMemberLimit: false,
  totalMonthly: 0,
  totalAnnual: 0,
});

export function useAccountBilling() {
  const { user, loading: authLoading } = useAuth();
  const supabase = createClient();
  const userId = user?.id ?? null;

  const enabled = Boolean(userId) && !authLoading;

  return useQuery<AccountBillingResult>({
    queryKey: ["accountBilling", userId],
    enabled,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    queryFn: async () => {
      if (!userId) {
        return {
          subscriptionData: null,
          billingData: getDefaultBillingData(),
        };
      }

      const { data: userData, error: userError } = await supabase
        .from("users")
        .select("subscription_status, subscription_plan, stripe_customer_id")
        .eq("id", userId)
        .single();

      if (userError) {
        throw userError;
      }

      let billingData: BillingData = getDefaultBillingData();

      try {
        const { data: userProjects, error: projectsError } = await supabase
          .from("projects")
          .select("id")
          .eq("user_id", userId);

        if (projectsError) {
          throw projectsError;
        }

        if (userProjects && userProjects.length > 0) {
          const projectIds = userProjects.map((p) => p.id);

          const { data: teamMembers, error: membersError } = await supabase
            .from("project_members")
            .select("id, user_id, role_tier")
            .eq("is_owner", false)
            .in("project_id", projectIds);

          if (membersError) {
            throw membersError;
          }

          const uniqueAdmins = new Set<string>();
          const uniqueFreelancers = new Set<string>();
          const uniqueGuests = new Set<string>();

          teamMembers?.forEach((m) => {
            if (m.user_id) {
              if (m.role_tier === "admin") uniqueAdmins.add(m.user_id);
              else if (m.role_tier === "freelancer") {
                uniqueFreelancers.add(m.user_id);
              } else if (m.role_tier === "guest") {
                uniqueGuests.add(m.user_id);
              }
            }
          });

          const adminCount = uniqueAdmins.size;
          const freelancerCount = uniqueFreelancers.size;
          const guestCount = uniqueGuests.size;

          const planType =
            (userData?.subscription_plan || "monthly") as "monthly" | "annual";
          const isProPlan = userData?.subscription_status === "active";

          const baseBilling = calculateBilling(
            adminCount + freelancerCount,
            isProPlan ? "pro" : "free",
            planType,
          );

          billingData = {
            ...baseBilling,
            adminCount,
            freelancerCount,
            guestCount,
          };
        }
      } catch (e) {
        console.error("Failed to calculate billing data:", e);
        billingData = getDefaultBillingData();
      }

      return {
        subscriptionData: userData ?? null,
        billingData,
      };
    },
  });
}

