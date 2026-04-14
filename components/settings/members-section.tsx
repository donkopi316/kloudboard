"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2, Trash2, ChevronRight, Users, Mail, SlidersHorizontal, User } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ProjectMember, ProjectInvitation } from "@/lib/types/team.types";
import { InviteMemberDialog, FREE_WORKSPACE_SEAT_LIMIT } from "@/components/team/invite-member-dialog";
import { TemplateManagementDialog } from "@/components/team/template-management-dialog";
import { MemberEditDialog } from "@/components/team/member-edit-dialog";
import { createClient } from "@/lib/supabase/client";
import { getDisplayName, getUserInitials } from "@/lib/utils/user";
import { useProjectTeamWithInvitations } from "@/hooks/use-project-team";
import { getRoleLabel } from "@/lib/permissions/role-labels";

const getBackendBase = () => {
  const rawBase =
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    "http://localhost:5000";
  return rawBase.replace(/\/$/, "").replace(/\/api$/, "");
};

interface MembersSectionProps {
  projectId: string;
  isOwner: boolean;
  /** If true, show Invite Member and allow inviting. Defaults to isOwner when not provided. */
  canInviteMembers?: boolean;
}

export function MembersSection({ projectId, isOwner, canInviteMembers = isOwner }: MembersSectionProps) {
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<string | null>(null);
  const [editingMember, setEditingMember] = useState<ProjectMember | null>(null);

  const seatLimit = FREE_WORKSPACE_SEAT_LIMIT;
  const billableSeatCount = members.filter((m) => !m.is_owner).length;
  const billablePendingInvites = invitations.filter(
    (invitation) => invitation.status === "pending",
  ).length;
  const isSeatLimitReached = billableSeatCount >= seatLimit;
  const isSeatReservedByPendingInvite =
    !isSeatLimitReached &&
    billableSeatCount === seatLimit - 1 &&
    billablePendingInvites > 0;

  // Roles management
  const [showRolesDialog, setShowRolesDialog] = useState(false);
  const [roleTemplates, setRoleTemplates] = useState<any[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const { toast } = useToast();
  const {
    data: teamData,
    isLoading: loading,
    refetch: refetchTeam,
  } = useProjectTeamWithInvitations(projectId);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setCurrentUserId(data.user.id);
    });
  }, [supabase]);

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

  const loadTeamData = useCallback(async () => {
    await refetchTeam();
  }, [refetchTeam]);

  const loadRoleTemplates = useCallback(async (updated?: { role: string; permissions: unknown }) => {
    if (updated) {
      setRoleTemplates((prev) =>
        prev.map((r) =>
          r.role === updated.role ? { ...r, permissions: updated.permissions } : r
        )
      );
      return;
    }
    setRolesLoading(true);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/projects/${projectId}/permissions?_=${Date.now()}`,
        {
          headers: { ...headers, "Content-Type": "application/json" },
          credentials: "include",
          cache: "no-store",
        }
      );
      if (response.ok) {
        const data = await response.json();
        const templateData = (data.roles || []).filter(
          (r: any) => r.role !== "Owner" && r.permissions?.is_template === true
        );
        setRoleTemplates(templateData);
      }
    } catch (error) {
      console.error("Error loading templates:", error);
    } finally {
      setRolesLoading(false);
    }
  }, [projectId, getAuthHeaders]);

  useEffect(() => {
    if (teamData) {
      setMembers((teamData.members as ProjectMember[]) || []);
      setInvitations((teamData.invitations as ProjectInvitation[]) || []);
    }
  }, [teamData]);

  async function handleDeleteTemplate(templateName: string) {
    if (!confirm(`Delete template "${templateName}"?`)) return;

    setDeletingRoleId(templateName);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/projects/${projectId}/permissions/${encodeURIComponent(templateName)}`,
        {
          method: "DELETE",
          headers,
          credentials: "include",
        }
      );
      if (response.ok) {
        toast({ title: "Template deleted" });
        loadRoleTemplates();
      } else {
        const data = await response.json();
        toast({ title: "Error", description: data.error, variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Failed to delete", variant: "destructive" });
    } finally {
      setDeletingRoleId(null);
    }
  }

  async function handleRemoveMember(memberId: string) {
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
        const message = error?.message ?? error?.error ?? "Failed to cancel invitation";
        toast({
          title: "Error",
          description: message,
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

  function getInitials(member: { full_name?: string | null; email?: string }) {
    return getUserInitials(getDisplayName(member));
  }

  function formatDate(dateString: string) {
    if (!dateString) return "";
    const d = new Date(dateString);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", {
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

  function getRoleBadge(tier: string | null | undefined, isOwner: boolean) {
    const { label } = getRoleLabel({
      roleTier: tier ?? undefined,
      isOwner,
    });

    if (label === "Owner") {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium text-blue-600 bg-blue-50 border border-blue-200">
          <User className="h-2.5 w-2.5" />
          Owner
        </span>
      );
    }

    if (label === "Admin") {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium text-red-700 bg-red-50 border border-red-200">
          Admin
        </span>
      );
    }

    if (label === "Guest") {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium text-gray-600 bg-gray-100">
          Guest
        </span>
      );
    }

    // Member (default)
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium text-purple-700 bg-purple-50 border border-purple-200">
        Member
      </span>
    );
  }

  if (loading) {
    return (
      <div>
        <div className="py-6">
          <div className="flex items-center justify-between pb-5">
            <div className="space-y-1">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-3.5 w-56" />
            </div>
            <Skeleton className="h-9 w-28 rounded-lg" />
          </div>
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className={`flex items-center gap-3 py-3.5 px-4 ${i < 3 ? 'border-b border-gray-100' : ''}`}
              >
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-48" />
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
    <div>
      {/* Active Members */}
      <div className="py-6">
        <div className="flex items-center justify-between pb-5">
          <div>
            <h3 className="text-sm font-medium text-foreground">
              Team Members
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Four members in this project excluding the owner
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isOwner && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowRolesDialog(true);
                  loadRoleTemplates();
                }}
                className="gap-1.5 text-gray-500 hover:text-gray-700"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Permission Templates
              </Button>
            )}
            {canInviteMembers && (
              <InviteMemberDialog
                projectId={projectId}
                onInviteSent={loadTeamData}
                maxSeatsReached={isSeatLimitReached}
                maxSeats={seatLimit}
                {...({ seatReservedByPendingInvite: isSeatReservedByPendingInvite } as any)}
              />
            )}
          </div>
        </div>

        {members.length === 0 ? (
          <div className="border border-gray-200 rounded-xl py-10 text-center">
            <Users className="h-8 w-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">
              No team members yet
            </p>
          </div>
        ) : (
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            {members.map((member, index) => {
              const memberIsOwner = member.is_owner || (isOwner && member.user_id === currentUserId);
              return (
                <div
                  key={member.id}
                  className={`flex items-center justify-between py-3.5 px-4 transition-all ${index < members.length - 1 ? 'border-b border-gray-100' : ''
                    } ${memberIsOwner ? '' : 'hover:bg-gray-50 cursor-pointer transition-colors'}`}
                  onClick={() => !memberIsOwner && isOwner && setEditingMember(member)}
                >
                  <div className="flex items-center gap-3 flex-1">
                    <Avatar className="h-9 w-9">
                      <AvatarImage src={member.avatar_url || undefined} />
                      <AvatarFallback className="text-sm bg-primary/10 text-primary">
                        {getInitials(member)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium truncate">{getDisplayName(member)}</p>
                        {getRoleBadge(member.role_tier || member.role || null, memberIsOwner)}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {[member.email, getRoleLabel({
                          roleTier: member.role_tier,
                          role: member.role,
                          userType: member.user_type,
                          isOwner: memberIsOwner,
                        }).label, (() => {
                          const dateStr = formatDate(member.joined_at || member.created_at || "");
                          return dateStr ? `Joined ${dateStr}` : "";
                        })()].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>

                  {isOwner && !memberIsOwner && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMemberToRemove(member.id);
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
              );
            })}
          </div>
        )}
      </div>

      {/* Pending Invitations */}
      {isOwner && invitations.length > 0 && (
        <>
          <div className="border-t border-gray-200" />
          <div className="py-6">
            <div className="pb-5">
              <h3 className="text-sm font-medium text-foreground">
                Pending Invitations
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                {invitations.length} pending {invitations.length === 1 ? 'invitation' : 'invitations'}
              </p>
            </div>
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              {invitations.map((invitation, index) => (
                <div
                  key={invitation.id}
                  className={`flex items-center justify-between py-3.5 px-4 hover:bg-gray-50 transition-colors ${index < invitations.length - 1 ? 'border-b border-gray-100' : ''
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{invitation.email}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {invitation.role} · {getExpiresIn(invitation.expires_at)}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCancelInvitation(invitation.id)}
                    disabled={actionLoading === invitation.id}
                    className="h-auto px-3 py-2 text-sm font-medium text-muted-foreground hover:text-destructive"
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

      <MemberEditDialog
        projectId={projectId}
        member={editingMember}
        open={!!editingMember}
        onOpenChange={(open) => !open && setEditingMember(null)}
        onSaved={() => { setEditingMember(null); loadTeamData(); }}
        members={members}
        currentUserId={currentUserId}
      />


      {/* Remove Member Confirmation */}
      <AlertDialog open={!!memberToRemove} onOpenChange={(open) => !open && setMemberToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove team member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove this member from the project? They will lose access to all project resources.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setMemberToRemove(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (memberToRemove) {
                  handleRemoveMember(memberToRemove);
                  setMemberToRemove(null);
                }
              }}
              className="bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Roles Management Dialog */}
      <Dialog open={showRolesDialog} onOpenChange={setShowRolesDialog}>
        <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Permission Templates</DialogTitle>
          <DialogDescription className="sr-only">Create reusable permission templates to quickly assign roles to team members.</DialogDescription>

          {/* Header */}
          <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="h-4 w-4 text-gray-500" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-gray-900">Permission Templates</h2>
              <p className="text-sm text-gray-500">Create and manage reusable templates</p>
            </div>
          </div>

          {/* Content */}
          <div className="px-5 py-4">
            {rolesLoading ? (
              <div className="space-y-3 px-5 py-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-lg" />
                ))}
              </div>
            ) : roleTemplates.length === 0 ? (
              <div className="text-center py-8">
                <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
                  <SlidersHorizontal className="h-4 w-4 text-gray-500" />
                </div>
                <p className="text-sm font-medium text-gray-900 mb-1">No roles yet</p>
                <p className="text-xs text-gray-500 mb-4">Create a template to get started</p>
                <TemplateManagementDialog projectId={projectId} onSaved={loadRoleTemplates} />
              </div>
            ) : (
              <div className="space-y-1">
                {roleTemplates.map((template) => {
                  const tier = template.permissions?.role_tier || 'member';
                  const permCount = Object.entries(template.permissions || {}).filter(([key, value]) => value === true && key.startsWith('can_')).length;
                  return (
                    <div key={template.role} className="flex items-center rounded-xl hover:bg-gray-50 transition-colors">
                      <div className="flex-1 flex items-center gap-3 px-3 py-2.5">
                        {tier === 'member' ? <Users className="h-4 w-4 text-gray-400" /> :
                          tier === 'guest' ? <User className="h-4 w-4 text-gray-400" /> :
                            <Users className="h-4 w-4 text-gray-400" />}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{template.role}</p>
                          <p className="text-xs text-gray-500">
                            {tier === 'member' ? 'Member' : tier === 'guest' ? 'Guest' : 'Member'} · {permCount} permissions
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 px-3">
                        <TemplateManagementDialog
                          projectId={projectId}
                          mode="edit"
                          existingTemplate={template}
                          onSaved={loadRoleTemplates}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleDeleteTemplate(template.role)}
                          disabled={deletingRoleId === template.role}
                        >
                          {deletingRoleId === template.role ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4 text-gray-400 hover:text-red-500" />
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-between">
            <Button variant="ghost" size="sm" onClick={() => setShowRolesDialog(false)}>
              Close
            </Button>
            {roleTemplates.length > 0 && (
              <TemplateManagementDialog projectId={projectId} onSaved={loadRoleTemplates} />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
