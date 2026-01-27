"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Loader2, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string;
  avatar_url?: string;
}

interface StartDMModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  currentUserId: string;
  teamMembers: TeamMember[];
  onSuccess: (channelId: string) => void;
}

export function StartDMModal({
  open,
  onOpenChange,
  projectId,
  currentUserId,
  teamMembers,
  onSuccess,
}: StartDMModalProps) {
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const supabase = createClient();

  const handleStartDM = async (userId: string) => {
    setLoading(true);
    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;

      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }

      const response = await fetch(`/api/projects/${projectId}/chat/dms`, {
        method: "POST",
        headers,
        body: JSON.stringify({ user_id: userId }),
      });

      if (!response.ok) {
        let errorMessage = "Failed to start DM";
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
        } catch {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();

      toast({
        title: "Success",
        description: "Direct message started",
      });

      onOpenChange(false);
      onSuccess(data.channel.id);
    } catch (error: any) {
      console.error("Error starting DM:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to start DM",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const availableMembers = teamMembers.filter(m => m.user_id !== currentUserId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px] bg-[#ffffff]">
        <DialogHeader>
          <DialogTitle>Start Direct Message</DialogTitle>
          <DialogDescription>
            Select a team member to start a direct conversation
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 max-h-96 overflow-y-auto">
          {availableMembers.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">
              No team members available
            </p>
          ) : (
            availableMembers.map((member) => (
              <button
                key={member.user_id}
                onClick={() => handleStartDM(member.user_id)}
                disabled={loading}
                className="w-full flex items-center gap-3 p-3 rounded-lg border hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <MessageCircle className="h-5 w-5 text-gray-400" />
                <span className="text-sm font-medium">
                  {member.full_name || member.email || `User ${member.user_id.substring(0, 8)}`}
                </span>
                {loading && <Loader2 className="ml-auto h-4 w-4 animate-spin" />}
              </button>
            ))
          )}
        </div>

        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
