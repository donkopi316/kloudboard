import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/contexts/auth-context';

export function useGoogleCalendarPrompt() {
  const [shouldShowPrompt, setShouldShowPrompt] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    checkIfShouldShowPrompt();
  }, []);

  const checkIfShouldShowPrompt = async () => {
    try {
      const user = useAuth();
      
      if (!user) {
        setIsChecking(false);
        return;
      }

      const hasBeenPrompted = localStorage.getItem(`google_calendar_prompted_${user.user.id}`);
      if (hasBeenPrompted) {
        setIsChecking(false);
        return;
      }

      const isGoogleUser = user.user.app_metadata?.provider === 'google';
      if (!isGoogleUser) {
        setIsChecking(false);
        return;
      }

      const { data: userData } = await supabase
        .from('users')
        .select('google_refresh_token')
        .eq('id', user.user.id)
        .single();

      const isCalendarConnected = !!userData?.google_refresh_token;
      if (isCalendarConnected) {
        setIsChecking(false);
        return;
      }

      setShouldShowPrompt(true);
      setIsChecking(false);
    } catch (error) {
      console.error('Error checking Google Calendar prompt status:', error);
      setIsChecking(false);
    }
  };

  const dismissPrompt = () => {
    setShouldShowPrompt(false);
  };

  return {
    shouldShowPrompt,
    isChecking,
    dismissPrompt,
  };
}
