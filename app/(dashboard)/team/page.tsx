"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Loader2, UserPlus, Crown, Trash2, Clock, X } from "lucide-react";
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
            <p className="text-muted-foreground">You don&apos;t have permission to view this team.</p>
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

  const pendingInvitations = invitations.filter((i) => i.status === "pending");

  return (
    <PageLayout>
      <PageNavbar
        title={
          <span className="flex items-center gap-2.5">
            Team
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              {members.length} {members.length === 1 ? "member" : "members"}
            </span>
          </span>
        }
        actions={
          canManageTeam ? (
            <Button
              size="sm"
              className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
              onClick={() => setInviteDialogOpen(true)}
            >
              <UserPlus className="h-3 w-3" />
              Invite
            </Button>
          ) : undefined
        }
      />
      <PageContent>
        <div className="max-w-2xl">
          {/* Pending invitations banner */}
          {pendingInvitations.length > 0 && (
            <div className="mb-4 space-y-2">
              {pendingInvitations.map((invitation) => (
                <div
                  key={invitation.id}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200/60"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span className="text-[13px] text-amber-800 truncate">{invitation.email}</span>
                    <span className="text-[11px] text-amber-500 shrink-0">expires {getExpiresIn(invitation.expires_at)}</span>
                  </div>
                  {canManageTeam && (
                    <button
                      onClick={() => handleCancelInvitation(invitation.id)}
                      disabled={actionLoading === invitation.id}
                      className="shrink-0 p-1 rounded text-amber-400 hover:text-amber-600 transition-colors"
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

          {/* Member list */}
          <div className="border border-gray-200 rounded-lg divide-y divide-gray-100">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex items-center gap-3 px-4 py-3 group"
              >
                <div className="relative shrink-0">
                  {canManageTeam && !member.is_owner && member.user_id !== authUser?.id ? (
                    <button
                      onClick={() => handleRemoveMember(member.id)}
                      disabled={actionLoading === member.id}
                      className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center transition-colors group-hover:bg-red-50 group-hover:text-red-500 text-gray-500"
                    >
                      {actionLoading === member.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <span className="group-hover:hidden text-[10px] font-medium">{getInitials(member.email || "")}</span>
                          <Trash2 className="h-3.5 w-3.5 hidden group-hover:block" />
                        </>
                      )}
                    </button>
                  ) : (
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="text-[10px] bg-gray-100 text-gray-500 font-medium">
                        {getInitials(member.email || "")}
                      </AvatarFallback>
                    </Avatar>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium text-gray-900 truncate">
                      {member.full_name || member.email?.split("@")[0] || "Unknown"}
                    </span>
                    {member.is_owner && (
                      <span className="text-[10px] px-1.5 py-px rounded font-medium bg-amber-100 text-amber-700 flex items-center gap-0.5 shrink-0">
                        <Crown className="h-2.5 w-2.5" />
                        Owner
                      </span>
                    )}
                  </div>
                  <span className="text-[12px] text-gray-400">
                    {member.email}
                    {formatDate(member.joined_at) && (
                      <>
                        <span className="mx-1">·</span>
                        {formatDate(member.joined_at)}
                      </>
                    )}
                  </span>
                </div>

                <span className="text-[11px] px-2 py-0.5 rounded-md font-medium bg-gray-100 text-gray-500 shrink-0">
                  {member.role || member.user_type || "Member"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </PageContent>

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
