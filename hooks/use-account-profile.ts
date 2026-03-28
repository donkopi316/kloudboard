import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/auth-context";

export interface AccountProfileRow {
  subscription_status: string | null;
  subscription_plan: string | null;
  stripe_customer_id: string | null;
  avatar_url: string | null;
  full_name: string | null;
}

export function useAccountProfile() {
  const { user, loading: authLoading } = useAuth();
  const supabase = createClient();
  const userId = user?.id ?? null;

  const enabled = Boolean(userId) && !authLoading;

  return useQuery<AccountProfileRow | null>({
    queryKey: ["accountProfile", userId],
    enabled,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    queryFn: async () => {
      if (!userId) {
        return null;
      }

      const { data, error } = await supabase
        .from("users")
        .select(
          "subscription_status, subscription_plan, stripe_customer_id, avatar_url, full_name",
        )
        .eq("id", userId)
        .single();

      if (error) {
        throw error;
      }

      return (data as AccountProfileRow) ?? null;
    },
  });
}

