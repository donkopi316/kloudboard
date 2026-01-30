"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Loader2, DollarSign, AlertCircle, Check, Users } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ContributorSelection } from "@/lib/types/economy.types";
import { createClient } from "@/lib/supabase/client";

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

      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const authHeaders = {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const teamRes = await fetch(`/api/projects/${projectId}/team`, {
        credentials: "include",
        headers: authHeaders,
      });
      if (!teamRes.ok) throw new Error("Failed to fetch team");
      const teamData = await teamRes.json();

      const profilesRes = await fetch(`/api/projects/${projectId}/payment-profiles`, {
        credentials: "include",
        headers: authHeaders,
      });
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
              const configRes = await fetch(`/api/projects/${projectId}/team/${m.id}/payout-config`, {
                credentials: "include",
                headers: authHeaders,
              });
              if (configRes.ok) {
                const configData = await configRes.json();
                if (configData.config?.type === 'per_item' && configData.config?.amount > 0) {
                  payoutRate = configData.config.amount;
                }
              }
            } catch (e) {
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

      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch(`/api/projects/${projectId}/videos/${videoId}/complete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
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
      <DialogContent className="max-w-lg bg-[#ffffff]" style={{ paddingBottom: "10vh" }}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Check className="h-5 w-5 text-green-600" />
            Complete Video
          </DialogTitle>
          <DialogDescription>
            Select contributors for "<span className="font-medium">{videoTitle}</span>" and confirm payouts.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : teamMembers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Users className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>No team members found.</p>
              <p className="text-sm">Add team members to assign payouts.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <Label className="text-sm font-medium">
                Who contributed to this video?
              </Label>

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                {teamMembers.map((member) => {
                  const isSelected = selectedContributors.has(member.user_id);
                  const contributor = selectedContributors.get(member.user_id);

                  return (
                    <div
                      key={member.user_id}
                      className={`p-3 border rounded-lg transition-colors ${isSelected
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-muted-foreground/30"
                        }`}
                    >
                      <div className="flex items-center gap-3">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleContributor(member)}
                        />

                        <Avatar className="h-8 w-8">
                          {member.avatar_url && (
                            <AvatarImage src={member.avatar_url} />
                          )}
                          <AvatarFallback className="text-xs">
                            {getInitials(member.full_name, member.email)}
                          </AvatarFallback>
                        </Avatar>

                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">
                            {member.full_name || member.email}
                          </p>
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="text-xs">
                              {member.role}
                            </Badge>
                            {member.default_rate === 0 && (
                              <span className="text-xs text-orange-600 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                No rate set
                              </span>
                            )}
                          </div>
                        </div>

                        {isSelected && (
                          <div className="flex items-center gap-1">
                            <DollarSign className="h-4 w-4 text-muted-foreground" />
                            <Input
                              type="number"
                              value={contributor?.amount || 0}
                              onChange={(e) => updateContributorAmount(member.user_id, parseFloat(e.target.value) || 0)}
                              className="w-24 h-8 text-right"
                              min={0}
                              step={0.01}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedContributors.size > 0 && (
                <div className="pt-4 border-t">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {selectedContributors.size} contributor{selectedContributors.size !== 1 ? "s" : ""} selected
                    </span>
                    <span className="font-semibold">
                      Total: {formatCurrency(totalPayout)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleComplete}
            disabled={loading || submitting}
            className="bg-green-600 hover:bg-green-700"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Completing...
              </>
            ) : selectedContributors.size === 0 ? (
              <>
                <Check className="h-4 w-4 mr-2" />
                Complete Video
              </>
            ) : (
              <>
                <Check className="h-4 w-4 mr-2" />
                Complete & Create Payouts
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
