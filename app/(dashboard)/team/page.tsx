"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Loader2, UserPlus, Crown, Trash2, Clock, Users, Mail, UserCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ProjectMember, ProjectInvitation } from "@/lib/types/team.types";
import { InviteMemberDialog, FREE_WORKSPACE_SEAT_LIMIT } from "@/components/team/invite-member-dialog";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useProjectContext } from "@/contexts/project-context";
import { useAuth } from "@/contexts/auth-context";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { TeamSkeleton } from "@/components/skeletons/team-skeleton";

export default function TeamPage() {
  const { projectId: currentProjectId } = useProjectContext();
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { user: authUser, loading: authLoading } = useAuth();
  const { permissions, loading: permissionsLoading } = useProjectPermissionsContext();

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
            <p className="text-muted-foreground">You don't have permission to view this team.</p>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  const isOwner = permissions.is_owner;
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

  return (
    <PageLayout>
      <PageNavbar title="Team" />
      <PageContent scrollable={false}>
        <div className="flex flex-col h-full gap-4">
          {/* Main Grid Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1 min-h-0">
            {/* Left Column - Stats + Members (3/4 width) */}
            <div className="lg:col-span-3 flex flex-col gap-4 min-h-0">
              {/* Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Team Size</p>
                      <p className="text-2xl font-bold text-foreground">{members.length}</p>
                    </div>
                    <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center">
                      <Users className="h-6 w-6 text-foreground" />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Active Members</p>
                      <p className="text-2xl font-bold text-foreground">{members.length}</p>
                    </div>
                    <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center">
                      <UserCheck className="h-6 w-6 text-foreground" />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Pending Invites</p>
                      <p className="text-2xl font-bold text-foreground">{invitations.length}</p>
                    </div>
                    <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center">
                      <Mail className="h-6 w-6 text-foreground" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Members List */}
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 min-h-0 flex flex-col">
                <div className="px-6 py-5 flex items-center justify-between border-b border-gray-100 flex-shrink-0">
                  <h3 className="text-base font-semibold flex items-center gap-3">
                    <div className="h-8 w-8 rounded-xl bg-gray-100 flex items-center justify-center">
                      <Users className="h-4 w-4 text-foreground" />
                    </div>
                    Team Members
                  </h3>
                  {canManageTeam && (
                    <Button
                      size="sm"
                      className="h-9 gap-2 rounded-xl"
                      onClick={() => setInviteDialogOpen(true)}
                    >
                      <UserPlus className="h-4 w-4" />
                      Invite
                    </Button>
                  )}
                </div>
                <div className="p-4 flex-1 min-h-0 overflow-y-auto">
                  {members.length === 0 ? (
                    <div className="text-center py-12">
                      <div className="h-12 w-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                        <Users className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <p className="text-sm font-medium text-foreground mb-1">No team members yet</p>
                      <p className="text-xs text-muted-foreground">Invite members to collaborate on your project</p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {members.map((member) => (
                        <div
                          key={member.id}
                          className="flex items-center justify-between py-3 px-4 rounded-xl hover:bg-gray-50 group transition-all duration-200"
                        >
                          <div className="flex items-center gap-3">
                            <div className="relative">
                              {canManageTeam && !member.is_owner && member.user_id !== authUser?.id ? (
                                <button
                                  onClick={() => handleRemoveMember(member.id)}
                                  disabled={actionLoading === member.id}
                                  className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center transition-all duration-150 group-hover:bg-red-50 group-hover:text-red-500 text-foreground"
                                >
                                  {actionLoading === member.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <>
                                      <span className="group-hover:hidden text-xs font-medium">{getInitials(member.email || "")}</span>
                                      <Trash2 className="h-4 w-4 hidden group-hover:block" />
                                    </>
                                  )}
                                </button>
                              ) : (
                                <Avatar className="h-10 w-10">
                                  <AvatarFallback className="text-xs bg-gray-100 text-foreground font-medium">
                                    {getInitials(member.email || "")}
                                  </AvatarFallback>
                                </Avatar>
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-medium truncate">
                                  {member.full_name || member.email?.split("@")[0] || "Unknown"}
                                </p>
                                {member.is_owner && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-amber-100 text-amber-700 flex items-center gap-1">
                                    <Crown className="h-3 w-3" />
                                    Owner
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {member.email}
                                {formatDate(member.joined_at) && (
                                  <>
                                    <span className="mx-1.5">·</span>
                                    Joined {formatDate(member.joined_at)}
                                  </>
                                )}
                              </p>
                            </div>
                          </div>

                          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-gray-100 text-muted-foreground">
                            {member.role || member.user_type || "Member"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column - Pending Invitations (1/4 width) */}
            <div className="flex flex-col gap-4 h-full">
              {/* Pending Invitations */}
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col">
                <div className="px-5 py-4 border-b border-gray-100">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Pending Invites</h3>
                    <span className="text-xs text-muted-foreground">{invitations.length} pending</span>
                  </div>
                </div>
                <div className="p-4 flex-1">
                  {invitations.length === 0 ? (
                    <div className="text-center py-8">
                      <div className="h-10 w-10 rounded-xl bg-gray-100 flex items-center justify-center mx-auto mb-2">
                        <Mail className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <p className="text-xs text-muted-foreground">No pending invitations</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {invitations.map((invitation) => (
                        <div
                          key={invitation.id}
                          className="p-3 rounded-xl bg-gray-50 hover:bg-gray-100 transition-colors group"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium truncate">
                                {invitation.email}
                              </p>
                              <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                                <Clock className="h-3 w-3" />
                                Expires {getExpiresIn(invitation.expires_at)}
                              </p>
                            </div>
                            {canManageTeam && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                onClick={() => handleCancelInvitation(invitation.id)}
                                disabled={actionLoading === invitation.id}
                              >
                                {actionLoading === invitation.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  "Cancel"
                                )}
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Actions */}
              {canManageTeam && (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-gray-100">
                    <h3 className="text-sm font-semibold">Quick Actions</h3>
                  </div>
                  <div className="p-4">
                    <Button
                      className="w-full h-10 gap-2 rounded-xl"
                      onClick={() => setInviteDialogOpen(true)}
                    >
                      <UserPlus className="h-4 w-4" />
                      Invite Member
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </PageContent>

      {/* Invite Dialog */}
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
