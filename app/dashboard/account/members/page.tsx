"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Loader2, Users, UserCheck, Eye, Crown, Building2 } from "lucide-react";
import { AccountSkeleton } from "@/components/skeletons/account-skeleton";
import { PRICING } from "@/lib/pricing";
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

export default function MembersOverviewPage() {
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<ProjectGroup[]>([]);
  const [totals, setTotals] = useState({ admins: 0, freelancers: 0, guests: 0 });
  const router = useRouter();
  const supabase = createClient();
  const auth = useAuth();

  useEffect(() => {
    async function loadData() {
      const user = auth?.user;
      if (!user) {
        if (auth !== undefined) {
          // Auth is loaded but no user, redirect to login
          router.push("/login");
        }
        return;
      }

      try {
        const { data: userProjects } = await supabase
          .from('projects')
          .select('id, name')
          .eq('user_id', user.id);

        if (!userProjects || userProjects.length === 0) {
          setProjects([]);
          setTotals({ admins: 0, freelancers: 0, guests: 0 });
          setLoading(false);
          return;
        }

        const projectGroups: ProjectGroup[] = [];
        const uniqueAdmins = new Set<string>();
        const uniqueFreelancers = new Set<string>();
        const uniqueGuests = new Set<string>();

        const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || '';
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;

        for (const project of userProjects) {
          if (!baseUrl) {
            console.warn('NEXT_PUBLIC_BACKEND_URL or NEXT_PUBLIC_BASE_URL not set');
            continue;
          }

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

        setProjects(projectGroups);
        setTotals({ 
          admins: uniqueAdmins.size, 
          freelancers: uniqueFreelancers.size, 
          guests: uniqueGuests.size 
        });
      } catch (error) {
        console.error('Error loading members data:', error);
        setProjects([]);
        setTotals({ admins: 0, freelancers: 0, guests: 0 });
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [auth, router, supabase]);

  if (loading) {
    return <AccountSkeleton />;
  }

  const exceedsAdminLimit = totals.admins > PRICING.FREE_TEAM_MEMBERS;
  const exceedsFreelancerLimit = totals.freelancers > PRICING.FREE_FREELANCERS;

  function getInitials(email: string, name?: string) {
    if (name) return name.substring(0, 2).toUpperCase();
    return email.substring(0, 2).toUpperCase();
  }

  function getTierBadge(tier: string, isOwner: boolean) {
    if (isOwner) {
      return <Badge variant="default" className="flex items-center gap-1"><Crown className="h-3 w-3" />Owner</Badge>;
    }
    switch (tier) {
      case 'admin':
        return <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">Team Member</Badge>;
      case 'freelancer':
        return <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-100">Freelancer</Badge>;
      case 'guest':
        return <Badge variant="secondary">Guest</Badge>;
      default:
        return <Badge variant="outline">{tier}</Badge>;
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Organization Members</h1>
        <p className="text-sm text-gray-600 mt-1">
          All team members across all your projects. To manage members for a specific project, go to that project's settings.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <div className="flex items-center gap-2 mb-4">
            <Users className="h-5 w-5 text-gray-900" />
            <p className="text-base font-medium text-gray-900">Team Members</p>
          </div>
          <div className="text-2xl font-bold text-gray-900 mb-2">{totals.admins}</div>
          <p className="text-sm text-gray-600">
            Infinity free, then ${PRICING.TEAM_MEMBER_MONTHLY}/mo each
          </p>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <div className="flex items-center gap-2 mb-4">
            <UserCheck className="h-5 w-5 text-gray-900" />
            <p className="text-base font-medium text-gray-900">Freelancers</p>
          </div>
          <div className="text-2xl font-bold text-gray-900 mb-2">{totals.freelancers}</div>
          <p className="text-sm text-gray-600">
            Infinity free, then ${PRICING.FREELANCER_MONTHLY}/mo each
          </p>
        </div>

        <div className="bg-green-50 border border-green-300 rounded-lg p-6">
          <div className="flex items-center gap-2 mb-4">
            <Eye className="h-5 w-5 text-green-700" />
            <p className="text-base font-medium text-green-700">Guests</p>
          </div>
          <div className="text-2xl font-bold text-green-700 mb-2">{totals.guests}</div>
          <p className="text-sm text-green-600">
            Unlimited & always free
          </p>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-12 text-center">
          <Users className="h-12 w-12 mx-auto mb-4 text-gray-400" />
          <p className="text-base font-bold text-gray-900 mb-2">No team members yet</p>
          <p className="text-sm text-gray-600">Invite members to your projects to see them here</p>
        </div>
      ) : (
        projects.map((project) => (
          <Card key={project.project_id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                {project.project_name}
              </CardTitle>
              <CardDescription>
                {project.members.length} member{project.members.length !== 1 ? 's' : ''}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {project.members.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between p-3 border rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarFallback className="text-sm">
                          {getInitials(member.email, member.display_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium text-sm">
                          {member.display_name || member.email}
                        </p>
                        {member.display_name && (
                          <p className="text-xs text-muted-foreground">{member.email}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {member.role && (
                        <span className="text-xs text-muted-foreground">{member.role}</span>
                      )}
                      {getTierBadge(member.role_tier, member.is_owner)}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
