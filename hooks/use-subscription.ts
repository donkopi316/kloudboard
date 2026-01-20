import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/contexts/auth-context';

export function useSubscription() {
  const [isSubscribed, setIsSubscribed] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    async function checkSubscription() {
      const user = useAuth();
      
      if (!user) {
        setIsSubscribed(false);
        setLoading(false);
        return;
      }

      const { data: userData } = await supabase
        .from('users')
        .select('subscription_status')
        .eq('id', user.user.id)
        .single();

      const subscribed = userData?.subscription_status === 'active';
      setIsSubscribed(subscribed);
      setLoading(false);
    }

    checkSubscription();
  }, [supabase]);

  return {
    isSubscribed,
    loading,
  };
}
