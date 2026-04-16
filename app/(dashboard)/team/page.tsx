"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2, UserPlus, Crown, Trash2, Clock, X, SlidersHorizontal, Users, User, Mail, ArrowRight, Send } from "lucide-react";
import { MemberEditDialog } from "@/components/team/member-edit-dialog";
import { useToast } from "@/hooks/use-toast";
import { InviteMemberDialog, FREE_WORKSPACE_SEAT_LIMIT } from "@/components/team/invite-member-dialog";
import { TemplateManagementDialog } from "@/components/team/template-management-dialog";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useProjectContext } from "@/contexts/project-context";
import { useAuth } from "@/contexts/auth-context";
import { PageLayout, PageNavbar } from "@/components/page-layout";
import { TeamSkeleton } from "@/components/skeletons/team-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { useTeamData, useInvalidateTeamMembers, useAddPendingInvitation, useRemovePendingInvitation } from "@/hooks/use-team-members";
import { apiFetch } from "@/lib/api-client";

export default function TeamPage() {
  const { projectId: currentProjectId } = useProjectContext();
  const { data: teamData, isLoading: teamLoading } = useTeamData(currentProjectId || null);
  const invalidateTeam = useInvalidateTeamMembers();
  const addPendingInvitation = useAddPendingInvitation();
  const removePendingInvitation = useRemovePendingInvitation();
  const members = teamData?.members ?? [];
  const invitations = teamData?.invitations ?? [];
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [editingMember, setEditingMember] = useState<any>(null);
  const [memberToRemove, setMemberToRemove] = useState<any>(null);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [showRolesDialog, setShowRolesDialog] = useState(false);
  const [roleTemplates, setRoleTemplates] = useState<any[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);
  const [deleteTemplateConfirm, setDeleteTemplateConfirm] = useState<string | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  const { user: authUser, loading: authLoading } = useAuth();
  const { permissions, loading: permissionsLoading, isOwner } = useProjectPermissionsContext();
  const loading = authLoading || teamLoading || permissionsLoading;

  useEffect(() => {
    if (typeof window !== 'undefined' && !loading) {
      const params = new URLSearchParams(window.location.search);
      if (params.get('invite') === 'true') {
        setInviteDialogOpen(true);
        window.history.replaceState({}, '', '/team');
      }
    }
  }, [loading]);

  async function handleRemoveMember(memberId: string) {
    setMemberToRemove(null);
    setActionLoading(memberId);
    try {
      const response = await apiFetch(`/api/projects/${currentProjectId}/team/${memberId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        toast({ title: "Member removed" });
        invalidateTeam(currentProjectId);
      } else {
        const error = await response.json();
        toast({ title: error.error || "Failed to remove member", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "An error occurred", variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleResendInvitation(invitationId: string) {
    setActionLoading(`resend-${invitationId}`);
    try {
      const response = await apiFetch(
        `/api/projects/${currentProjectId}/invitations/${invitationId}/resend`,
        {
          method: "POST",
          credentials: "include",
        },
      );

      if (response.ok) {
        toast({ title: "Invitation resent", description: "Expiration reset to 7 days" });
        invalidateTeam(currentProjectId);
      } else {
        const error = await response.json().catch(() => null);
        toast({ title: error?.error || "Failed to resend invitation", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to resend invitation", variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCancelInvitation(invitationId: string) {
    // Optimistically remove from UI immediately
    if (currentProjectId) {
      removePendingInvitation(currentProjectId, invitationId);
    }
    toast({ title: "Invitation cancelled" });

    try {
      const response = await apiFetch(
        `/api/projects/${currentProjectId}/invitations/${invitationId}`,
        {
          method: "DELETE",
          credentials: "include",
        },
      );

      if (!response.ok) {
        const error = await response.json().catch(() => null);
        toast({ title: error?.error || "Failed to cancel invitation", variant: "destructive" });
        // Re-fetch to restore correct state
        invalidateTeam(currentProjectId);
      }
    } catch (error) {
      toast({ title: "Failed to cancel invitation", variant: "destructive" });
      invalidateTeam(currentProjectId);
    }
  }

  const loadRoleTemplates = useCallback(async () => {
    if (!currentProjectId) return;
    setRolesLoading(true);
    try {
      const res = await apiFetch(`/api/projects/${currentProjectId}/permissions`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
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
  }, [currentProjectId]);

  async function handleDeleteTemplate(templateName: string) {
    setDeleteTemplateConfirm(null);
    setDeletingRoleId(templateName);
    try {
      const res = await apiFetch(`/api/projects/${currentProjectId}/permissions/${encodeURIComponent(templateName)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        toast({ title: "Template deleted" });
        loadRoleTemplates();
      }
    } catch {
      toast({ title: "Failed to delete template", variant: "destructive" });
    } finally {
      setDeletingRoleId(null);
    }
  }

  function getInitials(nameOrEmail: string) {
    if (nameOrEmail.includes(" ")) {
      return nameOrEmail.split(" ").map((n) => n[0]).join("").substring(0, 2).toUpperCase();
    }
    return nameOrEmail.substring(0, 2).toUpperCase();
  }

  function formatDate(dateString: string | null | undefined) {
    if (!dateString) return "";
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", {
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
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    return `${diffDays}d`;
  }

  if (loading) {
    return (
      <PageLayout>
        <PageNavbar title="Team" />
        <div className="flex-1 overflow-auto px-4 md:px-6 pt-3 pb-4">
          <TeamSkeleton />
        </div>
      </PageLayout>
    );
  }

  if (!currentProjectId) {
    return (
      <PageLayout>
        <PageNavbar title="Team" />
        <div className="flex-1 overflow-auto px-4 md:px-6 pt-3 pb-4 flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">No Project Selected</h2>
            <p className="text-muted-foreground mb-4">Select or create a project to manage your team.</p>
            <Button onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}>
              Create Project
            </Button>
          </div>
        </div>
      </PageLayout>
    );
  }

  if (!permissions) {
    return (
      <PageLayout>
        <PageNavbar title="Team" />
        <div className="flex-1 overflow-auto px-4 md:px-6 pt-3 pb-4 flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
            <p className="text-muted-foreground">You don&apos;t have permission to view this team.</p>
          </div>
        </div>
      </PageLayout>
    );
  }

  const canManageTeam = permissions.can_manage_team || isOwner;
  const seatLimit = FREE_WORKSPACE_SEAT_LIMIT;
  const totalSeatCount = members.length;
  const billableSeatCount = members.filter((m) => !m.is_owner).length;
  const billablePendingInvites = invitations.filter(
    (invitation) => invitation.status === "pending",
  ).length;
  const isSeatLimitReached = billableSeatCount >= seatLimit;
  const isSeatReservedByPendingInvite =
    !isSeatLimitReached &&
    billableSeatCount === seatLimit - 1 &&
    billablePendingInvites > 0;

  const pendingInvitations = invitations.filter((i) => i.status === "pending");

  return (
    <PageLayout>
      <PageNavbar title="Team" />
      <div className="flex-1 overflow-auto px-4 md:px-6 pt-3 pb-4">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Main column */}
          <div className="lg:col-span-3 space-y-4">
            {/* Stats row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Members</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{members.length}</p>
                  </div>
                  <div className="h-7 w-7 rounded bg-gray-50 flex items-center justify-center">
                    <Users className="h-3.5 w-3.5 text-gray-400" />
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Pending</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{pendingInvitations.length}</p>
                  </div>
                  <div className="h-7 w-7 rounded bg-gray-50 flex items-center justify-center">
                    <Mail className="h-3.5 w-3.5 text-gray-400" />
                  </div>
                </div>
              </div>
            </div>

            {/* Upgrade banner — shown when seat limit reached */}
            {isSeatLimitReached && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium text-gray-900">You&apos;ve reached the free seat limit</p>
                  <p className="text-[12px] text-gray-500 mt-0.5">Upgrade your plan to invite more team members.</p>
                </div>
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shrink-0"
                  onClick={() => router.push("/account/billing")}
                >
                  Upgrade
                  <ArrowRight className="h-3 w-3" />
                </Button>
              </div>
            )}

            {/* Pending invitations */}
            {pendingInvitations.length > 0 && (
              <div>
                <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider px-1 mb-2 block">
                  Pending Invitations
                </span>
                <div className="rounded-xl border border-amber-200/60 overflow-hidden divide-y divide-amber-100">
                  {pendingInvitations.map((invitation) => (
                    <div
                      key={invitation.id}
                      className="flex items-center gap-3 px-4 py-2.5 bg-amber-50/40"
                    >
                      <div className="h-7 w-7 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                        <Clock className="h-3 w-3 text-amber-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-[13px] text-gray-700 truncate block">{invitation.email}</span>
                      </div>
                      <span className="text-[11px] text-amber-500 font-medium shrink-0">
                        Expires {getExpiresIn(invitation.expires_at)}
                      </span>
                      {canManageTeam && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={() => handleResendInvitation(invitation.id)}
                            disabled={actionLoading === `resend-${invitation.id}`}
                            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-amber-700 hover:bg-amber-100/80 transition-colors disabled:opacity-50"
                          >
                            {actionLoading === `resend-${invitation.id}` ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Send className="h-3 w-3" />
                            )}
                            Resend
                          </button>
                          <button
                            onClick={() => handleCancelInvitation(invitation.id)}
                            disabled={actionLoading === invitation.id}
                            className="p-1 rounded text-gray-300 hover:text-red-500 transition-colors"
                            title="Cancel invitation"
                          >
                            {actionLoading === invitation.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <X className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Members list */}
            <div>
              <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider px-1 mb-2 block">
                Members
              </span>
              <div className="rounded-xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
                {/* Table header */}
                <div className="grid grid-cols-[1fr_80px] sm:grid-cols-[1fr_120px_80px] md:grid-cols-[1fr_120px_140px_80px] gap-3 px-4 py-2 bg-gray-50/80 border-b border-gray-100">
                  <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider text-left min-w-0">Member</span>
                  <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider hidden sm:block text-center">Role</span>
                  <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider hidden md:block text-center tabular-nums">Joined</span>
                  <span aria-hidden />
                </div>

                {/* Rows */}
                <div className="divide-y divide-gray-100">
                  {members.map((member, idx) => (
                    <div
                      key={member.user_id || member.id || idx}
                      className="grid grid-cols-[1fr_80px] sm:grid-cols-[1fr_120px_80px] md:grid-cols-[1fr_120px_140px_80px] gap-3 items-center px-4 py-3 hover:bg-gray-50/50 transition-colors"
                    >
                      {/* Member info */}
                      <div className="flex items-center gap-3 min-w-0 w-full">
                        <Avatar className="h-8 w-8 shrink-0">
                          {member.avatar_url && (
                            <AvatarImage src={member.avatar_url} alt={member.full_name || ""} />
                          )}
                          <AvatarFallback className="text-[10px] bg-gray-100 text-gray-500 font-medium">
                            {getInitials(member.full_name || member.email || "")}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-medium text-gray-900 truncate">
                              {member.full_name || member.email?.split("@")[0] || "Unknown"}
                            </span>
                            {member.is_owner && (
                              <Crown className="h-3 w-3 text-amber-500 shrink-0" />
                            )}
                          </div>
                          <span className="text-[12px] text-gray-400 truncate block">{member.email}</span>
                        </div>
                      </div>

                      {/* Role */}
                      <div className="hidden sm:flex sm:w-full sm:min-w-0 sm:justify-center sm:items-center">
                        <span className={`inline-flex text-[11px] font-medium px-2 py-0.5 rounded-md ${
                          member.is_owner
                            ? "bg-amber-50 text-amber-700"
                            : member.user_type === "guest"
                              ? "bg-gray-100 text-gray-500"
                              : "bg-gray-100 text-gray-600"
                        }`}>
                          {member.is_owner ? "Owner" : (member.role || member.user_type || "Member")}
                        </span>
                      </div>

                      {/* Joined */}
                      <span className="text-[12px] text-gray-400 hidden md:block w-full min-w-0 text-center tabular-nums">
                        {formatDate(member.joined_at ?? member.created_at) || "—"}
                      </span>

                      {/* Actions */}
                      <div className="flex w-full min-w-0 items-center justify-end gap-1">
                        {canManageTeam && !member.is_owner && member.user_id !== authUser?.id ? (
                          <>
                            <button
                              onClick={() => setEditingMember(member)}
                              className="h-7 w-7 flex items-center justify-center rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                              title="Edit permissions"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setMemberToRemove(member)}
                              disabled={actionLoading === member.id}
                              className="h-7 w-7 flex items-center justify-center rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
                              title="Remove member"
                            >
                              {actionLoading === member.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <X className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </>
                        ) : (
                          <div />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar column */}
          <div className="space-y-3">
            {/* Invite CTA card */}
            {canManageTeam && !isSeatLimitReached && members.length <= seatLimit && (
              <div className="rounded-lg border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-4">
                <div className="h-8 w-8 rounded-lg bg-gray-900 flex items-center justify-center mb-2">
                  <UserPlus className="h-3.5 w-3.5 text-white" />
                </div>
                <h3 className="text-[13px] font-semibold text-gray-900 mb-0.5">Grow your team</h3>
                <p className="text-[11px] text-gray-500 leading-relaxed mb-3">
                  Invite collaborators to work together on projects, review content, and manage your workspace.
                </p>
                <Button
                  size="sm"
                  className="w-full h-8 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800"
                  onClick={() => setInviteDialogOpen(true)}
                >
                  Invite member
                  <ArrowRight className="h-3 w-3" />
                </Button>
              </div>
            )}

            {/* Seat usage card */}
            <div className="rounded-lg border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-4">
              <h3 className="text-[11px] font-medium text-gray-400 uppercase tracking-wider mb-2">Seat usage</h3>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-gray-900">
                    {totalSeatCount} / {seatLimit}
                  </span>
                  <span className="text-[11px] text-gray-400">seats used</span>
                </div>
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gray-900 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min((totalSeatCount / seatLimit) * 100, 100)}%` }}
                  />
                </div>
                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-gray-500">Owner</span>
                    <span className="text-gray-400 tabular-nums">1 (free)</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-gray-500">Members</span>
                    <span className="text-gray-400 tabular-nums">{members.filter(m => !m.is_owner).length}</span>
                  </div>
                  {pendingInvitations.length > 0 && (
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-gray-500">Pending</span>
                      <span className="text-amber-500 tabular-nums">{pendingInvitations.length}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Roles card */}
            {isOwner && (
              <div className="rounded-xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-4">
                <h3 className="text-[11px] font-medium text-gray-400 uppercase tracking-wider mb-3">Permissions</h3>
                <p className="text-[12px] text-gray-500 leading-relaxed mb-3">
                  Create role templates to quickly assign permissions when inviting new members.
                </p>
                <Button
                  size="sm"
                  className="w-full h-8 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800"
                  onClick={() => { setShowRolesDialog(true); loadRoleTemplates(); }}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  Manage templates
                  <ArrowRight className="h-3 w-3" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Permission Templates Dialog */}
      <Dialog open={showRolesDialog} onOpenChange={setShowRolesDialog}>
        <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-zinc-200 shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Permission Templates</DialogTitle>
          <DialogDescription className="sr-only">Create reusable permission templates to quickly assign roles to team members.</DialogDescription>

          <div className="flex items-center gap-4 px-5 py-4 border-b border-zinc-200">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="h-4 w-4 text-gray-500" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-gray-900">Permission Templates</h2>
              <p className="text-sm text-gray-500">Create and manage reusable templates</p>
            </div>
          </div>

          <div className="px-5 py-4">
            {rolesLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-lg" />
                ))}
              </div>
            ) : roleTemplates.length === 0 ? (
              <div className="text-center py-8">
                <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
                  <SlidersHorizontal className="h-4 w-4 text-gray-500" />
                </div>
                <p className="text-sm font-medium text-gray-900 mb-1">No templates yet</p>
                <p className="text-xs text-gray-500 mb-4">Create a template to get started</p>
                <TemplateManagementDialog projectId={currentProjectId} onSaved={loadRoleTemplates} />
              </div>
            ) : (
              <div className="space-y-1">
                {roleTemplates.map((template) => {
                  const tier = template.permissions?.role_tier || 'member';
                  const permCount = Object.entries(template.permissions || {}).filter(([key, value]) => value === true && key.startsWith('can_')).length;
                  return (
                    <div key={template.role} className="flex items-center rounded-xl hover:bg-gray-50 transition-colors">
                      <div className="flex-1 flex items-center gap-3 px-3 py-2.5">
                        {tier === 'guest' ? <User className="h-4 w-4 text-gray-400" /> : <Users className="h-4 w-4 text-gray-400" />}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{template.role}</p>
                          <p className="text-xs text-gray-500">
                            {tier === 'guest' ? 'Guest' : 'Member'} · {permCount} permissions
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 px-3">
                        <TemplateManagementDialog
                          projectId={currentProjectId}
                          mode="edit"
                          existingTemplate={template}
                          onSaved={loadRoleTemplates}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setDeleteTemplateConfirm(template.role)}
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

          <div className="px-5 py-3 border-t border-zinc-200 bg-gray-50 flex items-center justify-between">
            <Button variant="ghost" size="sm" onClick={() => setShowRolesDialog(false)}>
              Close
            </Button>
            {roleTemplates.length > 0 && (
              <TemplateManagementDialog projectId={currentProjectId} onSaved={loadRoleTemplates} />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {canManageTeam && (
        <InviteMemberDialog
          projectId={currentProjectId}
          onInviteSent={(invitation?: any) => {
            if (invitation && currentProjectId) {
              addPendingInvitation(currentProjectId, invitation);
            }
          }}
          open={inviteDialogOpen}
          onOpenChange={setInviteDialogOpen}
          maxSeatsReached={isSeatLimitReached}
          maxSeats={seatLimit}
          {...({ seatReservedByPendingInvite: isSeatReservedByPendingInvite } as any)}
        />
      )}

      {/* Delete template confirmation */}
      <AlertDialog open={!!deleteTemplateConfirm} onOpenChange={(open) => !open && setDeleteTemplateConfirm(null)}>
        <AlertDialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <AlertDialogHeader className="p-0">
            <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
              <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <Trash2 className="h-4 w-4 text-red-600" />
              </div>
              <div className="flex-1">
                <AlertDialogTitle className="text-lg font-semibold text-gray-900">
                  Delete template
                </AlertDialogTitle>
                <AlertDialogDescription className="text-sm text-gray-500">
                  Are you sure you want to delete &ldquo;{deleteTemplateConfirm}&rdquo;? This action cannot be undone.
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2 sm:space-x-0">
            <AlertDialogCancel className="mt-0">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTemplateConfirm && handleDeleteTemplate(deleteTemplateConfirm)}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Member Edit Dialog */}
      {canManageTeam && currentProjectId && (
        <MemberEditDialog
          projectId={currentProjectId}
          member={editingMember}
          open={!!editingMember}
          onOpenChange={(open) => !open && setEditingMember(null)}
          onSaved={() => {
            setEditingMember(null);
          }}
          members={members}
          currentUserId={authUser?.id ?? null}
        />
      )}

      {/* Remove Member Confirmation */}
      <AlertDialog open={!!memberToRemove} onOpenChange={(open) => !open && setMemberToRemove(null)}>
        <AlertDialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <AlertDialogHeader className="p-0">
            <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
              <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <Trash2 className="h-4 w-4 text-red-600" />
              </div>
              <div className="flex-1">
                <AlertDialogTitle className="text-lg font-semibold text-gray-900">
                  Remove member
                </AlertDialogTitle>
                <AlertDialogDescription className="text-sm text-gray-500">
                  Are you sure you want to remove {memberToRemove?.full_name || memberToRemove?.email?.split("@")[0] || "this member"}? They will lose access to all project resources.
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2 sm:space-x-0">
            <AlertDialogCancel className="mt-0">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => memberToRemove && handleRemoveMember(memberToRemove.id)}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageLayout>
  );
}
