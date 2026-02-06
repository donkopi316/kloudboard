"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Loader2, Trash2, ChevronRight, DollarSign, Users, Briefcase, Eye } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ProjectMember, ProjectInvitation } from "@/lib/types/team.types";
import { InviteMemberDialog } from "@/components/team/invite-member-dialog";
import { PermissionEditor } from "@/components/permissions/permission-editor";
import { RoleTier, Permissions, PermissionKey, PartialPermissions } from "@/lib/permissions";
import { getDefaultPermissions } from "@/lib/permissions/defaults";
import { createClient } from "@/lib/supabase/client";

const getBackendBase = () => {
  const rawBase =
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    "http://localhost:5000";
  return rawBase.replace(/\/$/, "").replace(/\/api$/, "");
};

interface PayoutConfig {
  type: "recurring" | "per_item" | "per_hour" | "none";
  amount: number;
  frequency?: "weekly" | "biweekly" | "monthly";
}

interface MembersSectionProps {
  projectId: string;
  isOwner: boolean;
}

export function MembersSection({ projectId, isOwner }: MembersSectionProps) {
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [editingMember, setEditingMember] = useState<ProjectMember | null>(null);
  const [memberTier, setMemberTier] = useState<RoleTier>('freelancer');
  const [memberPermissions, setMemberPermissions] = useState<Partial<Permissions>>({});
  const [payoutConfig, setPayoutConfig] = useState<PayoutConfig>({ type: "none", amount: 0 });
  const [saving, setSaving] = useState(false);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);

  const [originalTier, setOriginalTier] = useState<RoleTier>('freelancer');
  const [originalPayoutConfig, setOriginalPayoutConfig] = useState<PayoutConfig>({ type: "none", amount: 0 });
  const [originalPermissions, setOriginalPermissions] = useState<Partial<Permissions>>({});

  const { toast } = useToast();
  const supabase = createClient();

  const getAuthHeaders = useCallback(async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      let currentSession = session;

      if (
        currentSession?.expires_at &&
        currentSession.expires_at <= Math.floor(Date.now() / 1000) + 60
      ) {
        const { data, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError) {
          console.error("Error refreshing session:", refreshError);
        } else {
          currentSession = data.session ?? currentSession;
        }
      }

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (currentSession?.access_token) {
        headers.Authorization = `Bearer ${currentSession.access_token}`;
      } else if (error) {
        console.error("Error getting session:", error);
      }
      return headers;
    } catch (error) {
      console.error("Error in getAuthHeaders:", error);
      return { "Content-Type": "application/json" };
    }
  }, [supabase]);

  const permissionsChanged = () => {
    const currentKeys = Object.keys(memberPermissions) as PermissionKey[];
    const originalKeys = Object.keys(originalPermissions) as PermissionKey[];
    const allKeys = new Set([...currentKeys, ...originalKeys]);

    for (const key of allKeys) {
      if (memberPermissions[key] !== originalPermissions[key]) {
        return true;
      }
    }
    return false;
  };

  const hasUnsavedChanges = editingMember && (
    memberTier !== originalTier ||
    payoutConfig.type !== originalPayoutConfig.type ||
    payoutConfig.amount !== originalPayoutConfig.amount ||
    payoutConfig.frequency !== originalPayoutConfig.frequency ||
    permissionsChanged()
  );

  const loadTeamData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${getBackendBase()}/api/projects/${projectId}/team`, {
        headers,
        credentials: "include",
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        setMembers(data.members || []);
        setInvitations(data.invitations || []);
      } else {
        const errorData = await response.json().catch(() => ({ error: "Unknown error" }));
        console.error("Failed to load team data:", response.status, response.statusText, errorData);
        if (response.status === 401) {
          toast({
            title: "Authentication error",
            description: "Please refresh the page and try again",
            variant: "destructive",
          });
        } else if (response.status === 500) {
          toast({
            title: "Server error",
            description: errorData?.error || errorData?.details || "Failed to load team members. Please try again.",
            variant: "destructive",
          });
        }
      }
    } catch (error) {
      console.error("Error loading team data:", error);
      toast({
        title: "Error",
        description: "Failed to load team members",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [projectId, getAuthHeaders, toast]);

  useEffect(() => {
    loadTeamData();
  }, [loadTeamData]);

  async function openEditDialog(member: ProjectMember) {
    setEditingMember(member);
    const tier = (member.role_tier as RoleTier) || 'freelancer';
    setMemberTier(tier);
    setOriginalTier(tier);

    const savedPermissions = (member as any).permissions;
    const perms = savedPermissions && Object.keys(savedPermissions).length > 0
      ? savedPermissions
      : getDefaultPermissions(tier);
    setMemberPermissions(perms);
    setOriginalPermissions(perms);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`${getBackendBase()}/api/projects/${projectId}/team/${member.id}/payout-config`, {
        headers,
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        const config = data.config || { type: "none", amount: 0 };
        setPayoutConfig(config);
        setOriginalPayoutConfig(config);
      } else {
        setPayoutConfig({ type: "none", amount: 0 });
        setOriginalPayoutConfig({ type: "none", amount: 0 });
      }
    } catch {
      setPayoutConfig({ type: "none", amount: 0 });
      setOriginalPayoutConfig({ type: "none", amount: 0 });
    }
  }

  function handleCloseDialog() {
    if (hasUnsavedChanges) {
      setShowUnsavedWarning(true);
    } else {
      setEditingMember(null);
    }
  }

  function handleDiscardChanges() {
    setShowUnsavedWarning(false);
    setEditingMember(null);
  }

  function handleTierChange(newTier: RoleTier) {
    setMemberTier(newTier);
    setMemberPermissions(getDefaultPermissions(newTier));
  }

  function handlePermissionChange(key: PermissionKey, value: boolean) {
    setMemberPermissions(prev => ({ ...prev, [key]: value }));
  }

  function handleBulkPermissionChange(updates: PartialPermissions) {
    setMemberPermissions(prev => ({ ...prev, ...updates }));
  }

  async function handleSaveMember() {
    if (!editingMember) return;

    setSaving(true);
    try {
      const headers = await getAuthHeaders();

      const response = await fetch(`${getBackendBase()}/api/projects/${projectId}/team/${editingMember.id}`, {
        method: "PATCH",
        headers,
        credentials: "include",
        body: JSON.stringify({
          role_tier: memberTier,
          permissions: memberPermissions,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to update member");
      }

      await fetch(`${getBackendBase()}/api/projects/${projectId}/team/${editingMember.id}/payout-config`, {
        method: "PUT",
        headers,
        credentials: "include",
        body: JSON.stringify({ config: payoutConfig }),
      });

      toast({
        title: "Member updated",
        description: "Member settings have been saved",
      });
      setEditingMember(null);
      await loadTeamData();
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    if (!confirm("Are you sure you want to remove this member?")) return;

    setActionLoading(memberId);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${getBackendBase()}/api/projects/${projectId}/team/${memberId}`, {
        method: "DELETE",
        headers,
        credentials: "include",
      });

      if (response.ok) {
        toast({
          title: "Member removed",
          description: "Team member has been removed successfully",
        });
        await loadTeamData();
      } else {
        const error = await response.json();
        toast({
          title: "Error",
          description: error.error || "Failed to remove member",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An error occurred",
        variant: "destructive",
      });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCancelInvitation(invitationId: string) {
    setActionLoading(invitationId);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${getBackendBase()}/api/projects/${projectId}/invitations/${invitationId}`, {
        method: "DELETE",
        headers,
        credentials: "include",
      });

      if (response.ok) {
        toast({
          title: "Invitation cancelled",
          description: "The invitation has been cancelled",
        });
        await loadTeamData();
      } else {
        const error = await response.json().catch(() => ({ error: "Unknown error" }));
        toast({
          title: "Error",
          description: error.error || "Failed to cancel invitation",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to cancel invitation",
        variant: "destructive",
      });
    } finally {
      setActionLoading(null);
    }
  }

  function getInitials(email: string) {
    return email.substring(0, 2).toUpperCase();
  }

  function formatDate(dateString: string) {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function getExpiresIn(expiresAt: string) {
    const now = new Date();
    const expires = new Date(expiresAt);
    const diffMs = expires.getTime() - now.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return "Expired";
    if (diffDays === 0) return "Expires today";
    if (diffDays === 1) return "Expires tomorrow";
    return `Expires in ${diffDays} days`;
  }

  function getTierLabel(tier: string) {
    switch (tier) {
      case 'admin': return 'Team Member';
      case 'freelancer': return 'Freelancer';
      case 'guest': return 'Guest';
      default: return tier;
    }
  }

  if (loading) {
    return (
      <div className="space-y-8">
        {/* Header skeleton */}
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-4 w-56" />
          </div>
          <Skeleton className="h-9 w-32" />
        </div>

        {/* Section title skeleton */}
        <div className="space-y-4">
          <Skeleton className="h-4 w-36" />

          {/* Member cards skeleton */}
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between py-3 px-4 rounded-lg border border-gray-100"
              >
                <div className="flex items-center gap-3 flex-1">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                </div>
                <Skeleton className="h-8 w-8 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Members</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage who has access to this project
          </p>
        </div>
        {isOwner && (
          <InviteMemberDialog
            projectId={projectId}
            onInviteSent={loadTeamData}
          />
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-sm font-medium text-muted-foreground">
          Active Members ({members.length})
        </h2>

        {members.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            No team members yet
          </p>
        ) : (
          <div className="space-y-2">
            {members.map((member) => (
              <div
                key={member.id}
                className={`flex items-center justify-between py-3 px-4 rounded-lg border border-gray-100 transition-all duration-200 ${member.is_owner
                    ? 'bg-gray-50/50'
                    : 'hover:bg-gray-50 cursor-pointer'
                  }`}
                onClick={() => !member.is_owner && isOwner && openEditDialog(member)}
              >
                <div className="flex items-center gap-3 flex-1">
                  <Avatar className="h-9 w-9">
                    <AvatarFallback className="text-sm bg-primary/10 text-primary">
                      {getInitials(member.email || "")}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium truncate">{member.email || "No email"}</p>
                      {member.is_owner && (
                        <span className="text-xs text-primary font-medium">Owner</span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {getTierLabel(member.role_tier || 'freelancer')} · Joined {formatDate(member.joined_at)}
                    </p>
                  </div>
                </div>

                {isOwner && !member.is_owner && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveMember(member.id);
                      }}
                      disabled={actionLoading === member.id}
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                    >
                      {actionLoading === member.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {isOwner && invitations.length > 0 && (
        <>
          <div className="border-t border-gray-100" />

          <div className="space-y-4">
            <h2 className="text-sm font-medium text-gray-900">
              Pending Invitations ({invitations.length})
            </h2>

            <div className="space-y-2">
              {invitations.map((invitation) => (
                <div
                  key={invitation.id}
                  className="flex items-center justify-between rounded-xl border border-dashed border-gray-200 bg-white px-5 py-4"
                >
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="text-sm bg-gray-100 text-gray-700">
                        {getInitials(invitation.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{invitation.email}</p>
                      <p className="text-xs text-gray-500">
                        {invitation.role} · {getExpiresIn(invitation.expires_at)}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCancelInvitation(invitation.id)}
                    disabled={actionLoading === invitation.id}
                    className="h-auto px-3 py-2 text-sm font-medium text-[#2463EB] hover:bg-transparent hover:text-[#1D4ED8] active:text-[#1E40AF]"
                  >
                    {actionLoading === invitation.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Cancel"
                    )}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <Dialog open={showUnsavedWarning} onOpenChange={setShowUnsavedWarning}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Unsaved Changes</DialogTitle>
            <DialogDescription>
              You have unsaved changes. Do you want to save them before closing?
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="outline" onClick={handleDiscardChanges}>
              Discard
            </Button>
            <Button onClick={() => {
              setShowUnsavedWarning(false);
              handleSaveMember();
            }}>
              Save Changes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingMember} onOpenChange={(open) => !open && handleCloseDialog()}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto p-0" aria-describedby="edit-member-description">
          <DialogDescription id="edit-member-description" className="sr-only">
            Edit member role, permissions, and payout
          </DialogDescription>
          <div className="px-6 pt-6 pb-4 border-b">
            <div className="flex items-center gap-3">
              <Avatar className="h-12 w-12">
                <AvatarFallback className="text-lg">
                  {getInitials(editingMember?.email || "")}
                </AvatarFallback>
              </Avatar>
              <div>
                <DialogTitle className="text-lg">{editingMember?.email}</DialogTitle>
                <p className="text-sm text-muted-foreground">
                  Joined {editingMember?.joined_at ? formatDate(editingMember.joined_at) : ""}
                </p>
              </div>
            </div>
          </div>

          <Tabs defaultValue="role" className="w-full">
            <div className="px-6 pt-4">
              <TabsList className="w-full h-auto p-1 grid grid-cols-3 gap-1">
                <TabsTrigger value="role" className="py-2">Role</TabsTrigger>
                <TabsTrigger value="permissions" className="py-2">Permissions</TabsTrigger>
                <TabsTrigger value="payout" className="py-2">Payout</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="role" className="px-6 py-4 space-y-4 mt-0">
              <div className="space-y-3">
                {[
                  {
                    id: "admin" as RoleTier,
                    title: "Team Member",
                    description: "Full access to most features including economy, settings, and team management.",
                    icon: Users,
                  },
                  {
                    id: "freelancer" as RoleTier,
                    title: "Freelancer",
                    description: "Access to board, chat, calendar, and their own wallet. Cannot view finances or manage team.",
                    icon: Briefcase,
                  },
                  {
                    id: "guest" as RoleTier,
                    title: "Guest",
                    description: "View-only access. Cannot make changes or participate in chat.",
                    icon: Eye,
                  },
                ].map((role) => {
                  const Icon = role.icon;
                  const isSelected = memberTier === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => handleTierChange(role.id)}
                      className={`w-full text-left p-4 rounded-lg border-2 transition-all ${isSelected
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-muted-foreground/30 hover:bg-muted/50"
                        }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`mt-0.5 p-2 rounded-md ${isSelected ? "bg-primary/10" : "bg-muted"}`}>
                          <Icon className={`h-4 w-4 ${isSelected ? "text-primary" : "text-muted-foreground"}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{role.title}</span>
                            {isSelected && (
                              <Badge variant="secondary" className="text-xs">Selected</Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">{role.description}</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </TabsContent>

            <TabsContent value="permissions" className="px-6 py-4 mt-0">
              <PermissionEditor
                permissions={memberPermissions}
                tier={memberTier}
                onChange={handlePermissionChange}
                onBulkChange={handleBulkPermissionChange}
              />
            </TabsContent>

            <TabsContent value="payout" className="px-6 py-4 space-y-5 mt-0">
              <div className="space-y-3">
                <Label className="text-sm font-medium">Payment Type</Label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "none", label: "No Payout" },
                    { id: "per_item", label: "Per Project" },
                    { id: "per_hour", label: "Per Hour" },
                    { id: "recurring", label: "Recurring" },
                  ].map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => setPayoutConfig({ ...payoutConfig, type: type.id as PayoutConfig["type"] })}
                      className={`p-3 rounded-lg border-2 text-sm font-medium transition-all ${payoutConfig.type === type.id
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border hover:border-muted-foreground/30"
                        }`}
                    >
                      {type.label}
                    </button>
                  ))}
                </div>
              </div>

              {payoutConfig.type !== "none" && (
                <div className="space-y-4 pt-2">
                  <Separator />
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">
                      Rate
                      {payoutConfig.type === "per_hour" && " (per hour)"}
                      {payoutConfig.type === "per_item" && " (per project)"}
                      {payoutConfig.type === "recurring" && " (per period)"}
                    </Label>
                    <div className="relative">
                      <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={payoutConfig.amount || ""}
                        onChange={(e) => setPayoutConfig({ ...payoutConfig, amount: parseFloat(e.target.value) || 0 })}
                        className="pl-9 text-lg h-12"
                        placeholder="0.00"
                      />
                    </div>
                  </div>

                  {payoutConfig.type === "recurring" && (
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Frequency</Label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: "weekly", label: "Weekly" },
                          { id: "biweekly", label: "Bi-weekly" },
                          { id: "monthly", label: "Monthly" },
                        ].map((freq) => (
                          <button
                            key={freq.id}
                            type="button"
                            onClick={() => setPayoutConfig({ ...payoutConfig, frequency: freq.id as PayoutConfig["frequency"] })}
                            className={`p-2.5 rounded-lg border-2 text-sm font-medium transition-all ${(payoutConfig.frequency || "monthly") === freq.id
                                ? "border-primary bg-primary/5 text-primary"
                                : "border-border hover:border-muted-foreground/30"
                              }`}
                          >
                            {freq.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </TabsContent>
          </Tabs>

          <div className="px-6 py-4 border-t bg-muted/30 flex items-center justify-between">
            {hasUnsavedChanges && (
              <p className="text-sm text-amber-600 font-medium">Unsaved changes</p>
            )}
            {!hasUnsavedChanges && <div />}
            <div className="flex gap-3">
              <Button variant="outline" onClick={handleCloseDialog} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={handleSaveMember} disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
