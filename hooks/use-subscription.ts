import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/contexts/auth-context';

export function useSubscription() {
  const { user, loading: authLoading } = useAuth();
  const [isSubscribed, setIsSubscribed] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setIsSubscribed(false);
      setLoading(false);
      return;
    }

    async function checkSubscription() {
      const { data: userData } = await supabase
        .from('users')
        .select('subscription_status')
        .eq('id', user!.id)
        .single();

      const subscribed = userData?.subscription_status === 'active';
      setIsSubscribed(subscribed);
      setLoading(false);
    }

    checkSubscription();
  }, [user, authLoading, supabase]);

  return {
    isSubscribed,
    loading,
  };
}
