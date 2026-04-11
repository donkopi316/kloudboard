"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Loader2, UserPlus, Crown, Trash2, Clock, X, MoreHorizontal, SlidersHorizontal, Users, User } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ProjectMember, ProjectInvitation } from "@/lib/types/team.types";
import { InviteMemberDialog, FREE_WORKSPACE_SEAT_LIMIT } from "@/components/team/invite-member-dialog";
import { TemplateManagementDialog } from "@/components/team/template-management-dialog";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useProjectContext } from "@/contexts/project-context";
import { useAuth } from "@/contexts/auth-context";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { TeamSkeleton } from "@/components/skeletons/team-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function TeamPage() {
  const { projectId: currentProjectId } = useProjectContext();
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [showRolesDialog, setShowRolesDialog] = useState(false);
  const [roleTemplates, setRoleTemplates] = useState<any[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { user: authUser, loading: authLoading } = useAuth();
  const { permissions, loading: permissionsLoading, isOwner } = useProjectPermissionsContext();

  const loadTeamData = useCallback(async (projectId: string) => {
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabaseClient = createClient();
      const { data: { session } } = await supabaseClient.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(`${baseUrl}/projects/${projectId}/team`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
      });
      if (response.ok) {
        const data = await response.json();
        setMembers(data.members || []);
        setInvitations(data.invitations || []);
      }
    } catch (error) {
      console.error("Error loading team data:", error);
    }
  }, []);

  useEffect(() => {
    async function loadData() {
      if (!authUser?.id) {
        if (!authLoading) {
          router.push("/login");
        }
        return;
      }

      if (currentProjectId) {
        await loadTeamData(currentProjectId);
      }

      setLoading(false);
    }

    if (!authLoading) {
      loadData();
    }
  }, [authUser, authLoading, router, loadTeamData, currentProjectId]);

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
    if (!confirm("Are you sure you want to remove this member?")) return;

    setActionLoading(memberId);
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(`${baseUrl}/projects/${currentProjectId}/team/${memberId}`, {
        method: "DELETE",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        toast({ title: "Member removed" });
        await loadTeamData(currentProjectId);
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

  async function handleCancelInvitation(invitationId: string) {
    setActionLoading(invitationId);
    try {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(
        `${baseUrl}/projects/${currentProjectId}/invitations/${invitationId}`,
        {
          method: "DELETE",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'Content-Type': 'application/json',
          },
        },
      );

      if (response.ok) {
        toast({ title: "Invitation cancelled" });
        await loadTeamData(currentProjectId);
      } else {
        const error = await response.json().catch(() => null);
        toast({ title: error?.error || "Failed to cancel invitation", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to cancel invitation", variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  }

  const getBackendBase = () => {
    const rawBase = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000";
    return rawBase.replace(/\/$/, "").replace(/\/api$/, "");
  };

  const loadRoleTemplates = useCallback(async () => {
    if (!currentProjectId) return;
    setRolesLoading(true);
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const supabaseClient = createClient();
      const { data: { session } } = await supabaseClient.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(`${getBackendBase()}/api/projects/${currentProjectId}/permissions`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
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
    if (!confirm(`Delete template "${templateName}"?`)) return;
    setDeletingRoleId(templateName);
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const supabaseClient = createClient();
      const { data: { session } } = await supabaseClient.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(`${getBackendBase()}/api/projects/${currentProjectId}/permissions/${encodeURIComponent(templateName)}`, {
        method: "DELETE",
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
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

  function getInitials(email: string) {
    return email.substring(0, 2).toUpperCase();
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

  if (authLoading || loading || permissionsLoading) {
    return (
      <PageLayout>
        <PageNavbar title="Team" />
        <PageContent>
          <TeamSkeleton />
        </PageContent>
      </PageLayout>
    );
  }

  if (!currentProjectId) {
    return (
      <PageLayout>
        <PageNavbar title="Team" />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">No Project Selected</h2>
            <p className="text-muted-foreground mb-4">Select or create a project to manage your team.</p>
            <Button onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}>
              Create Project
            </Button>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  if (!permissions) {
    return (
      <PageLayout>
        <PageNavbar title="Team" />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
            <p className="text-muted-foreground">You don&apos;t have permission to view this team.</p>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  const canManageTeam = permissions.can_manage_team || isOwner;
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

  const pendingInvitations = invitations.filter((i) => i.status === "pending");

  return (
    <PageLayout>
      <PageNavbar
        title="Team"
        actions={
          canManageTeam ? (
            <div className="flex items-center gap-2">
              {isOwner && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1.5 text-xs text-gray-500 hover:text-gray-700"
                  onClick={() => { setShowRolesDialog(true); loadRoleTemplates(); }}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  Templates
                </Button>
              )}
              <Button
                size="sm"
                className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
                onClick={() => setInviteDialogOpen(true)}
              >
                <UserPlus className="h-3 w-3" />
                Invite
              </Button>
            </div>
          ) : undefined
        }
      />
      <PageContent>
        <div className="max-w-3xl space-y-5">
          {/* Seats usage bar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-[13px] font-medium text-gray-900">
                {members.length} {members.length === 1 ? "member" : "members"}
              </span>
              {pendingInvitations.length > 0 && (
                <span className="text-[12px] text-amber-600 font-medium">
                  {pendingInvitations.length} pending
                </span>
              )}
            </div>
            <span className="text-[12px] text-gray-400">
              {billableSeatCount} / {seatLimit} seats used
            </span>
          </div>

          {/* Pending invitations */}
          {pendingInvitations.length > 0 && (
            <div className="border border-amber-200/60 rounded-lg overflow-hidden divide-y divide-amber-100">
              {pendingInvitations.map((invitation) => (
                <div
                  key={invitation.id}
                  className="flex items-center gap-3 px-4 py-2.5 bg-amber-50/50"
                >
                  <div className="h-7 w-7 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                    <Clock className="h-3 w-3 text-amber-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[13px] text-gray-700 truncate block">{invitation.email}</span>
                  </div>
                  <span className="text-[11px] text-amber-500 shrink-0">
                    {getExpiresIn(invitation.expires_at)}
                  </span>
                  {canManageTeam && (
                    <button
                      onClick={() => handleCancelInvitation(invitation.id)}
                      disabled={actionLoading === invitation.id}
                      className="shrink-0 p-1 rounded text-gray-300 hover:text-red-500 transition-colors"
                    >
                      {actionLoading === invitation.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Members table */}
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            {/* Table header */}
            <div className="grid grid-cols-[1fr_40px] sm:grid-cols-[1fr_120px_40px] md:grid-cols-[1fr_120px_140px_40px] gap-3 px-4 py-2 bg-gray-50 border-b border-gray-200">
              <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Member</span>
              <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider hidden sm:block">Role</span>
              <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider hidden md:block">Joined</span>
              <span />
            </div>

            {/* Rows */}
            <div className="divide-y divide-gray-100">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="grid grid-cols-[1fr_40px] sm:grid-cols-[1fr_120px_40px] md:grid-cols-[1fr_120px_140px_40px] gap-3 items-center px-4 py-3 group hover:bg-gray-50/50 transition-colors"
                >
                  {/* Member info */}
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarFallback className="text-[10px] bg-gray-100 text-gray-500 font-medium">
                        {getInitials(member.email || "")}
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
                  <span className="text-[12px] text-gray-500 hidden sm:block">
                    {member.is_owner ? "Owner" : (member.role || member.user_type || "Member")}
                  </span>

                  {/* Joined */}
                  <span className="text-[12px] text-gray-400 hidden md:block">
                    {formatDate(member.joined_at) || "—"}
                  </span>

                  {/* Actions */}
                  <div className="flex justify-end">
                    {canManageTeam && !member.is_owner && member.user_id !== authUser?.id && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="h-7 w-7 flex items-center justify-center rounded-md text-gray-300 opacity-0 group-hover:opacity-100 hover:text-gray-500 hover:bg-gray-100 transition-all">
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-36">
                          <DropdownMenuItem
                            className="text-red-600 focus:text-red-600 focus:bg-red-50 text-[13px]"
                            onClick={() => handleRemoveMember(member.id)}
                            disabled={actionLoading === member.id}
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-2" />
                            Remove
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </PageContent>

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
          onInviteSent={() => loadTeamData(currentProjectId)}
          open={inviteDialogOpen}
          onOpenChange={setInviteDialogOpen}
          maxSeatsReached={isSeatLimitReached}
          maxSeats={seatLimit}
          {...({ seatReservedByPendingInvite: isSeatReservedByPendingInvite } as any)}
        />
      )}
    </PageLayout>
  );
}
