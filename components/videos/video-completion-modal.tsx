"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2, AlertCircle, Check, UserPlus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ContributorSelection } from "@/lib/types/economy.types";
import { cn } from "@/lib/utils";

interface VideoCompletionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  videoId: string;
  videoTitle: string;
  currentAssignees?: Array<{
    id: string;
    user_id?: string;
    user?: {
      id: string;
      email: string;
      full_name?: string;
      avatar_url?: string;
    };
  }>;
  onComplete: () => void;
}

interface TeamMember {
  id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: string;
  default_rate: number;
}

export function VideoCompletionModal({
  open,
  onOpenChange,
  projectId,
  videoId,
  videoTitle,
  currentAssignees = [],
  onComplete,
}: VideoCompletionModalProps) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [selectedContributors, setSelectedContributors] = useState<Map<string, ContributorSelection>>(new Map());
  const { toast } = useToast();

  useEffect(() => {
    if (open && projectId) {
      fetchTeamMembers();
    }
  }, [open, projectId]);

  useEffect(() => {
    if (currentAssignees.length > 0 && teamMembers.length > 0) {
      const newSelected = new Map<string, ContributorSelection>();

      currentAssignees.forEach(assignee => {
        const userId = assignee.user_id || assignee.user?.id;
        if (!userId) return;

        const member = teamMembers.find(m => m.user_id === userId);
        if (member) {
          newSelected.set(member.user_id, {
            user_id: member.user_id,
            email: member.email,
            full_name: member.full_name,
            avatar_url: member.avatar_url,
            default_rate: member.default_rate,
            amount: member.default_rate,
            role: member.role,
          });
        }
      });

      setSelectedContributors(newSelected);
    }
  }, [currentAssignees, teamMembers]);

  const fetchTeamMembers = async () => {
    try {
      setLoading(true);

      const teamRes = await apiFetch(`/api/projects/${projectId}/team`);
      if (!teamRes.ok) throw new Error("Failed to fetch team");
      const teamData = await teamRes.json();

      const profilesRes = await apiFetch(`/api/projects/${projectId}/payment-profiles`);
      let profilesMap = new Map<string, number>();

      if (profilesRes.ok) {
        const profilesData = await profilesRes.json();
        profilesMap = new Map(
          (profilesData.profiles || []).map((p: any) => [p.user_id, p.default_rate_per_video || 0])
        );
      }

      const members: TeamMember[] = await Promise.all(
        (teamData.members || [])
          .filter((m: any) => !m.is_owner)
          .map(async (m: any) => {
            let payoutRate = profilesMap.get(m.user_id) || 0;

            try {
              const configRes = await apiFetch(`/api/projects/${projectId}/team/${m.id}/payout-config`);
              if (configRes.ok) {
                const configData = await configRes.json();
                if (configData.config?.type === 'per_item' && configData.config?.amount > 0) {
                  payoutRate = configData.config.amount;
                }
              } else if (configRes.status === 404) {
                // Endpoint doesn't exist yet - silently ignore
              } else {
                // Only log non-404 errors
                console.warn("Error fetching payout config:", configRes.status, configRes.statusText);
              }
            } catch (e) {
              // Network errors only
              console.error("Error fetching payout config:", e);
            }

            return {
              id: m.id,
              user_id: m.user_id,
              email: m.email || m.user?.email || "Unknown",
              full_name: m.full_name || m.user?.full_name || null,
              avatar_url: m.avatar_url || m.user?.avatar_url || null,
              role: m.role,
              default_rate: payoutRate,
            };
          })
      );

      setTeamMembers(members);
    } catch (error) {
      console.error("Error fetching team members:", error);
      toast({
        title: "Error",
        description: "Failed to load team members",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleContributor = (member: TeamMember) => {
    const newSelected = new Map(selectedContributors);

    if (newSelected.has(member.user_id)) {
      newSelected.delete(member.user_id);
    } else {
      newSelected.set(member.user_id, {
        user_id: member.user_id,
        email: member.email,
        full_name: member.full_name,
        avatar_url: member.avatar_url,
        default_rate: member.default_rate,
        amount: member.default_rate,
        role: member.role,
      });
    }

    setSelectedContributors(newSelected);
  };

  const updateContributorAmount = (userId: string, amount: number) => {
    const newSelected = new Map(selectedContributors);
    const contributor = newSelected.get(userId);

    if (contributor) {
      newSelected.set(userId, { ...contributor, amount });
      setSelectedContributors(newSelected);
    }
  };

  const handleComplete = async () => {
    try {
      setSubmitting(true);

      const contributors = Array.from(selectedContributors.values()).map(c => ({
        user_id: c.user_id,
        amount_override: c.amount !== c.default_rate ? c.amount : undefined,
      }));

      const res = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contributors }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to complete video");
      }

      const data = await res.json();

      toast({
        title: "Video completed",
        description: `Created ${data.payout_lines?.length || 0} payout line(s) for approval`,
      });

      onComplete();
      onOpenChange(false);
    } catch (error) {
      console.error("Error completing video:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to complete video",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(amount);
  };

  const totalPayout = Array.from(selectedContributors.values()).reduce(
    (sum, c) => sum + c.amount,
    0
  );

  const getInitials = (name: string | null, email: string) => {
    if (name) {
      return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
    }
    return email[0].toUpperCase();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Complete "{videoTitle}"</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : teamMembers.length === 0 ? (
          <div className="py-6 text-center">
            <UserPlus className="h-8 w-8 text-muted-foreground/50 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              No team members to assign payouts.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {teamMembers.map((member) => {
              const isSelected = selectedContributors.has(member.user_id);
              const contributor = selectedContributors.get(member.user_id);

              return (
                <div
                  key={member.user_id}
                  onClick={() => toggleContributor(member)}
                  className={cn(
                    "flex items-center gap-3 px-2 py-2 rounded-lg cursor-pointer transition-colors",
                    isSelected ? "bg-accent" : "hover:bg-accent/50"
                  )}
                >
                  <div className={cn(
                    "h-4 w-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors",
                    isSelected
                      ? "bg-foreground border-foreground"
                      : "border-muted-foreground/30"
                  )}>
                    {isSelected && <Check className="h-3 w-3 text-background" />}
                  </div>

                  <Avatar className="h-7 w-7">
                    {member.avatar_url && <AvatarImage src={member.avatar_url} />}
                    <AvatarFallback className="text-[10px] font-medium">
                      {getInitials(member.full_name, member.email)}
                    </AvatarFallback>
                  </Avatar>

                  <span className="text-sm flex-1 truncate">
                    {member.full_name || member.email}
                  </span>

                  {isSelected ? (
                    <div onClick={(e) => e.stopPropagation()}>
                      <Input
                        type="number"
                        value={contributor?.amount || 0}
                        onChange={(e) => updateContributorAmount(member.user_id, parseFloat(e.target.value) || 0)}
                        className="w-20 h-7 text-right text-sm bg-input"
                        min={0}
                        step={0.01}
                      />
                    </div>
                  ) : member.default_rate > 0 ? (
                    <span className="text-xs text-muted-foreground">
                      {formatCurrency(member.default_rate)}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground/50 flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" />
                      No rate
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between pt-4">
          {selectedContributors.size > 0 ? (
            <span className="text-sm text-muted-foreground">
              Total: <span className="font-medium text-foreground">{formatCurrency(totalPayout)}</span>
            </span>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleComplete}
              disabled={loading || submitting}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Complete"
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
