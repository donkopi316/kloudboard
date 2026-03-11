"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Calendar, CheckCircle2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";

interface GoogleCalendarPromptProps {
  open: boolean;
  onClose: () => void;
}

export function GoogleCalendarPrompt({ open, onClose }: GoogleCalendarPromptProps) {
  const [connecting, setConnecting] = useState(false);
  const { toast } = useToast();
  const supabase = createClient();
  const { user } = useAuth();

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const response = await apiFetch('/api/social/google/auth');
      const { authUrl } = await response.json();
      
      if (user) {
        localStorage.setItem(`google_calendar_prompted_${user.user.id}`, 'true');
      }
      
      window.location.href = authUrl;
    } catch (error) {
      console.error('Error connecting to Google Calendar:', error);
      toast({
        title: "Connection Error",
        description: "Failed to connect to Google Calendar. Please try again.",
        variant: "destructive",
      });
      setConnecting(false);
    }
  };

  const handleSkip = async () => {
    if (user) {
      localStorage.setItem(`google_calendar_prompted_${user.user.id}`, 'true');
    }
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(open) => !open && handleSkip()}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-blue-50">
              <Calendar className="h-6 w-6 text-blue-600" />
            </div>
            <DialogTitle className="text-xl">Connect Your Calendar?</DialogTitle>
          </div>
          <DialogDescription className="text-base pt-2">
            You signed up with Google! Would you like to sync your kloudboard meetings with Google Calendar and get real Google Meet links?
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-4">
          <div className="flex items-start gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
            <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-gray-900">Auto-sync meetings</p>
              <p className="text-xs text-gray-600 mt-0.5">
                All meetings you create will automatically appear in your Google Calendar
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
            <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-gray-900">Real Google Meet links</p>
              <p className="text-xs text-gray-600 mt-0.5">
                Get authentic Google Meet URLs instead of placeholder links
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
            <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-gray-900">Automatic invitations</p>
              <p className="text-xs text-gray-600 mt-0.5">
                Team members receive proper Google Calendar invitations with one click
              </p>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button 
            variant="ghost" 
            onClick={handleSkip}
            disabled={connecting}
          >
            Skip for now
          </Button>
          <Button 
            onClick={handleConnect}
            disabled={connecting}
            className="gap-2"
          >
            {connecting ? (
              "Connecting..."
            ) : (
              <>
                <Calendar className="h-4 w-4" />
                Yes, Connect Calendar
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
