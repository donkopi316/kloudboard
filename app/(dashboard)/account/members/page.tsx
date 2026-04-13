"use client";

export const dynamic = "force-dynamic";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Users, Crown, FolderOpen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { MembersSkeleton } from "@/components/skeletons/account-skeleton";
import { useAuth } from "@/contexts/auth-context";
import { useAccountMembers, type AccountMembersResult } from "@/hooks/use-account-members";
import { useQueryClient } from "@tanstack/react-query";
import { getRoleLabel } from "@/lib/permissions/role-labels";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";

interface ProjectMember {
  id: string;
  user_id: string;
  email: string;
  display_name?: string;
  role: string;
  role_tier: "owner" | "admin" | "freelancer" | "guest";
  is_owner: boolean;
  joined_at: string;
  project_id: string;
  project_name: string;
}

interface ProjectGroup {
  project_id: string;
  project_name: string;
  members: ProjectMember[];
}

interface MembershipProject {
  project_id: string;
  project_name: string;
  role_tier: string;
  role: string;
  member_count: number;
}

export default function MembersOverviewPage() {
  const router = useRouter();
  const { user: authUser, loading: authLoading } = useAuth();
  const { data, isLoading } = useAccountMembers();
  const [removingMember, setRemovingMember] = useState<{ id: string; email: string; projectId: string; projectName: string } | null>(null);
  const [removeLoading, setRemoveLoading] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const supabase = createClient();

  const handleRemoveMember = async () => {
    if (!removingMember) return;
    setRemoveLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "";
      const response = await fetch(`${baseUrl}/projects/${removingMember.projectId}/team/${removingMember.id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        credentials: "include",
      });
      if (response.ok) {
        toast({ title: "Member removed", description: `Removed from ${removingMember.projectName}` });
        // Optimistically remove the member from every cached accountMembers query so the UI updates instantly.
        queryClient.setQueriesData<AccountMembersResult>({ queryKey: ["accountMembers"] }, (prev) => {
          if (!prev) return prev;
          const ownedProjects = prev.ownedProjects
            .map((project) => {
              if (project.project_id !== removingMember.projectId) return project;
              return {
                ...project,
                members: project.members.filter((m) => m.id !== removingMember.id),
              };
            })
            .filter((project) => project.members.length > 0);
          return { ...prev, ownedProjects };
        });
        queryClient.invalidateQueries({ queryKey: ["accountMembers"] });
      } else {
        const err = await response.json().catch(() => ({}));
        toast({ title: "Error", description: err.error || "Failed to remove member", variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "An error occurred", variant: "destructive" });
    } finally {
      setRemoveLoading(false);
      setRemovingMember(null);
    }
  };

  useEffect(() => {
    if (!authLoading && !authUser) {
      router.push("/login");
    }
  }, [authLoading, authUser, router]);

  if (authLoading || isLoading || !data) {
    return <MembersSkeleton />;
  }

  const { ownedProjects, memberProjects, totals } = data;

  function getInitials(email: string, name?: string) {
    if (name) return name.substring(0, 2).toUpperCase();
    return email.substring(0, 2).toUpperCase();
  }

  const seatCount = totals.members;
  const totalMembers = seatCount;

  function getTierBadge(tier: string, isOwner: boolean) {
    const { label } = getRoleLabel({
      roleTier: tier,
      isOwner,
    });

    if (label === "Owner") {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full border border-blue-200">
          <Crown className="h-2.5 w-2.5" />
          Owner
        </span>
      );
    }

    if (label === "Guest") {
      return (
        <span className="text-[10px] font-medium text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded-full">
          Guest
        </span>
      );
    }

    return (
      <span className="text-[10px] font-medium text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded-full border border-blue-200">
        Member
      </span>
    );
  }

  function getMemberTierBadge(tier: string) {
    const { label } = getRoleLabel({
      roleTier: tier,
      isOwner: false,
    });

    if (label === "Guest") {
      return (
        <span className="text-[10px] font-medium text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded-full">
          Guest
        </span>
      );
    }

    return (
      <span className="text-[10px] font-medium text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded-full border border-blue-200">
        Member
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-gray-900">Organization</h1>
        <p className="text-sm text-gray-500 mt-1">
          Overview of all members across your projects
        </p>
      </div>

      {/* Your Projects Section */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-medium text-gray-400 uppercase tracking-wider">Your projects</h2>
          {totalMembers > 0 && (
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span><span className="font-medium text-gray-600">{seatCount}</span> members</span>
              <span><span className="font-medium text-gray-600">{totals.guests}</span> guests</span>
            </div>
          )}
        </div>

        {ownedProjects.length === 0 ? (
          <div className="border border-gray-200/60 rounded-2xl bg-white shadow-sm p-10 text-center">
            <Users className="h-8 w-8 text-gray-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-gray-900 mb-1">No team members yet</p>
            <p className="text-xs text-gray-500">Invite members to your projects to see them here</p>
          </div>
        ) : (
          <div className="space-y-3">
            {ownedProjects.map((project) => (
              <div key={project.project_id} className="border border-gray-200/60 rounded-2xl bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3 bg-gray-50/50 flex items-center gap-2.5">
                  <FolderOpen className="h-4 w-4 text-gray-400" />
                  <h3 className="text-[13px] font-medium text-gray-700">{project.project_name}</h3>
                  <span className="text-[11px] text-gray-400">{project.members.length}</span>
                </div>

                <div>
                  {project.members.map((member, idx) => (
                    <div
                      key={member.id}
                      className={`group/row flex items-center justify-between px-5 py-2.5 ${idx < project.members.length - 1 ? 'border-b border-gray-100' : ''
                        }`}
                    >
                      <div className="flex items-center gap-3">
                        <Avatar className="h-7 w-7">
                          <AvatarFallback className="text-[10px] font-medium bg-gray-100 text-gray-500">
                            {getInitials(member.email, member.display_name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm text-gray-900">
                          {member.display_name || member.email}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {!member.is_owner && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0 text-gray-400 hover:text-red-500 hover:bg-red-50"
                            onClick={() => setRemovingMember({
                              id: member.id,
                              email: member.email,
                              projectId: project.project_id,
                              projectName: project.project_name,
                            })}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {getTierBadge(member.role_tier, member.is_owner)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Projects You're In Section */}
      {memberProjects.length > 0 && (
        <div>
          <h2 className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-3">Projects you&apos;re in</h2>
          <div className="border border-gray-200/60 rounded-2xl bg-white shadow-sm overflow-hidden">
            {memberProjects.map((project, idx) => (
              <div
                key={project.project_id}
                className={`flex items-center justify-between px-5 py-3 ${idx < memberProjects.length - 1 ? 'border-b border-gray-100' : ''
                  }`}
              >
                <div className="flex items-center gap-2.5">
                  <FolderOpen className="h-4 w-4 text-gray-400" />
                  <span className="text-sm text-gray-900">{project.project_name}</span>
                  <span className="text-[11px] text-gray-400">
                    {project.member_count} member{project.member_count !== 1 ? 's' : ''}
                  </span>
                </div>
                {getMemberTierBadge(project.role_tier)}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Remove Member Confirmation */}
      <AlertDialog open={!!removingMember} onOpenChange={(open) => !open && setRemovingMember(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove team member</AlertDialogTitle>
            <AlertDialogDescription>
              Remove <span className="font-medium text-gray-900">{removingMember?.email}</span> from{" "}
              <span className="font-medium text-gray-900">{removingMember?.projectName}</span>?
              They will lose access to all project resources.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveMember}
              disabled={removeLoading}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {removeLoading ? "Removing..." : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
