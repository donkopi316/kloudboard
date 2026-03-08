"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Users, Crown, FolderOpen } from "lucide-react";
import { MembersSkeleton } from "@/components/skeletons/account-skeleton";
import { useAuth } from "@/contexts/auth-context";

interface ProjectMember {
  id: string;
  user_id: string;
  email: string;
  display_name?: string;
  role: string;
  role_tier: 'owner' | 'admin' | 'freelancer' | 'guest';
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
  const [loading, setLoading] = useState(true);
  const [ownedProjects, setOwnedProjects] = useState<ProjectGroup[]>([]);
  const [memberProjects, setMemberProjects] = useState<MembershipProject[]>([]);
  const [totals, setTotals] = useState({ admins: 0, freelancers: 0, guests: 0 });
  const router = useRouter();
  const supabase = createClient();
  const auth = useAuth();

  useEffect(() => {
    async function loadData() {
      const user = auth?.user;
      if (!user) {
        if (auth !== undefined) {
          router.push("/login");
        }
        return;
      }

      try {
        const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || '';
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;

        // Fetch projects user owns (via projects table)
        const { data: userProjects } = await supabase
          .from('projects')
          .select('id, name')
          .eq('user_id', user.id);

        const ownedProjectIds = new Set((userProjects || []).map(p => p.id));

        // Fetch projects user is a member of (exclude owned)
        const { data: memberships } = await supabase
          .from('project_members')
          .select('project_id, role_tier, role')
          .eq('user_id', user.id);

        const memberProjectsList: MembershipProject[] = [];
        const nonOwnedMemberships = (memberships || []).filter(m => !ownedProjectIds.has(m.project_id));

        if (nonOwnedMemberships.length > 0) {
          const memberProjectIds = nonOwnedMemberships.map(m => m.project_id);
          const { data: projectDetails } = await supabase
            .from('projects')
            .select('id, name')
            .in('id', memberProjectIds);

          if (projectDetails) {
            for (const proj of projectDetails) {
              const membership = nonOwnedMemberships.find(m => m.project_id === proj.id);
              const { count } = await supabase
                .from('project_members')
                .select('id', { count: 'exact', head: true })
                .eq('project_id', proj.id);

              memberProjectsList.push({
                project_id: proj.id,
                project_name: proj.name,
                role_tier: membership?.role_tier || 'guest',
                role: membership?.role || '',
                member_count: count || 0,
              });
            }
          }
        }

        // Fetch team members for owned projects
        const projectGroups: ProjectGroup[] = [];
        const uniqueAdmins = new Set<string>();
        const uniqueFreelancers = new Set<string>();
        const uniqueGuests = new Set<string>();

        for (const project of (userProjects || [])) {
          if (!baseUrl) continue;

          try {
            const response = await fetch(`${baseUrl}/projects/${project.id}/team`, {
              headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                'Content-Type': 'application/json',
              },
            });

            if (response.ok) {
              const data = await response.json();
              const members = (data.members || []).map((m: any) => ({
                ...m,
                project_id: project.id,
                project_name: project.name,
              }));

              members.forEach((m: ProjectMember) => {
                if (!m.is_owner && m.user_id) {
                  if (m.role_tier === 'admin') uniqueAdmins.add(m.user_id);
                  else if (m.role_tier === 'freelancer') uniqueFreelancers.add(m.user_id);
                  else if (m.role_tier === 'guest') uniqueGuests.add(m.user_id);
                }
              });

              if (members.length > 0) {
                projectGroups.push({
                  project_id: project.id,
                  project_name: project.name,
                  members,
                });
              }
            }
          } catch (error) {
            console.error(`Error fetching team for project ${project.id}:`, error);
          }
        }

        setOwnedProjects(projectGroups);
        setMemberProjects(memberProjectsList);
        setTotals({
          admins: uniqueAdmins.size,
          freelancers: uniqueFreelancers.size,
          guests: uniqueGuests.size
        });
      } catch (error) {
        console.error('Error loading members data:', error);
        setOwnedProjects([]);
        setMemberProjects([]);
        setTotals({ admins: 0, freelancers: 0, guests: 0 });
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [auth, router, supabase]);

  if (loading) {
    return <MembersSkeleton />;
  }

  function getInitials(email: string, name?: string) {
    if (name) return name.substring(0, 2).toUpperCase();
    return email.substring(0, 2).toUpperCase();
  }

  const totalMembers = totals.admins + totals.freelancers + totals.guests;

  function getTierBadge(tier: string, isOwner: boolean) {
    if (isOwner) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full border border-blue-200">
          <Crown className="h-2.5 w-2.5" />
          Owner
        </span>
      );
    }
    switch (tier) {
      case 'admin':
        return (
          <span className="text-[10px] font-medium text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded-full border border-blue-200">
            Team Member
          </span>
        );
      case 'freelancer':
        return (
          <span className="text-[10px] font-medium text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded-full border border-purple-200">
            Freelancer
          </span>
        );
      case 'guest':
        return (
          <span className="text-[10px] font-medium text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded-full">
            Guest
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-medium text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded-full">
            {tier}
          </span>
        );
    }
  }

  function getMemberTierBadge(tier: string) {
    switch (tier) {
      case 'admin':
        return (
          <span className="text-[10px] font-medium text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded-full border border-blue-200">
            Team Member
          </span>
        );
      case 'freelancer':
        return (
          <span className="text-[10px] font-medium text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded-full border border-purple-200">
            Freelancer
          </span>
        );
      case 'guest':
        return (
          <span className="text-[10px] font-medium text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded-full">
            Guest
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-medium text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded-full">
            {tier}
          </span>
        );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Organization</h1>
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
              <span><span className="font-medium text-gray-600">{totals.admins}</span> team</span>
              <span><span className="font-medium text-gray-600">{totals.freelancers}</span> freelancers</span>
              <span><span className="font-medium text-gray-600">{totals.guests}</span> guests</span>
            </div>
          )}
        </div>

        {ownedProjects.length === 0 ? (
          <div className="border border-gray-200 rounded-xl p-10 text-center">
            <Users className="h-8 w-8 text-gray-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-gray-900 mb-1">No team members yet</p>
            <p className="text-xs text-gray-500">Invite members to your projects to see them here</p>
          </div>
        ) : (
          <div className="space-y-3">
            {ownedProjects.map((project) => (
              <div key={project.project_id} className="border border-gray-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 bg-gray-50/50 flex items-center gap-2.5">
                  <FolderOpen className="h-4 w-4 text-gray-400" />
                  <h3 className="text-[13px] font-medium text-gray-700">{project.project_name}</h3>
                  <span className="text-[11px] text-gray-400">{project.members.length}</span>
                </div>

                <div>
                  {project.members.map((member, idx) => (
                    <div
                      key={member.id}
                      className={`flex items-center justify-between px-5 py-2.5 ${
                        idx < project.members.length - 1 ? 'border-b border-gray-100' : ''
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
                      {getTierBadge(member.role_tier, member.is_owner)}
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
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            {memberProjects.map((project, idx) => (
              <div
                key={project.project_id}
                className={`flex items-center justify-between px-5 py-3 ${
                  idx < memberProjects.length - 1 ? 'border-b border-gray-100' : ''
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
    </div>
  );
}
