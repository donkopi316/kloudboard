import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/auth-context";

export interface ProjectMember {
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

export interface ProjectGroup {
  project_id: string;
  project_name: string;
  members: ProjectMember[];
}

export interface MembershipProject {
  project_id: string;
  project_name: string;
  role_tier: string;
  role: string;
  member_count: number;
}

export interface AccountMembersResult {
  ownedProjects: ProjectGroup[];
  memberProjects: MembershipProject[];
  totals: { admins: number; freelancers: number; guests: number; members: number };
}

const emptyResult: AccountMembersResult = {
  ownedProjects: [],
  memberProjects: [],
  totals: { admins: 0, freelancers: 0, guests: 0, members: 0 },
};

export function useAccountMembers() {
  const { user, loading: authLoading } = useAuth();
  const supabase = createClient();
  const userId = user?.id ?? null;

  const enabled = Boolean(userId) && !authLoading;

  return useQuery<AccountMembersResult>({
    queryKey: ["accountMembers", userId],
    enabled,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    queryFn: async () => {
      if (!userId) {
        return emptyResult;
      }

      try {
        const baseUrl =
          process.env.NEXT_PUBLIC_BACKEND_URL ||
          process.env.NEXT_PUBLIC_BASE_URL ||
          "";

        const {
          data: { session },
        } = await supabase.auth.getSession();
        const token = session?.access_token;

        const { data: userProjects, error: projectsError } = await supabase
          .from("projects")
          .select("id, name")
          .eq("user_id", userId);

        if (projectsError) {
          throw projectsError;
        }

        const ownedProjectIds = new Set((userProjects || []).map((p) => p.id));

        const { data: memberships, error: membershipsError } = await supabase
          .from("project_members")
          .select("project_id, role_tier, role")
          .eq("user_id", userId);

        if (membershipsError) {
          throw membershipsError;
        }

        const memberProjectsList: MembershipProject[] = [];
        const nonOwnedMemberships = (memberships || []).filter(
          (m) => !ownedProjectIds.has(m.project_id),
        );

        if (nonOwnedMemberships.length > 0) {
          const memberProjectIds = nonOwnedMemberships.map((m) => m.project_id);
          const { data: projectDetails, error: projectDetailsError } =
            await supabase
              .from("projects")
              .select("id, name")
              .in("id", memberProjectIds);

          if (projectDetailsError) {
            throw projectDetailsError;
          }

          if (projectDetails) {
            for (const proj of projectDetails) {
              const membership = nonOwnedMemberships.find(
                (m) => m.project_id === proj.id,
              );
              const { count, error: countError } = await supabase
                .from("project_members")
                .select("id", { count: "exact", head: true })
                .eq("project_id", proj.id);

              if (countError) {
                throw countError;
              }

              memberProjectsList.push({
                project_id: proj.id,
                project_name: proj.name,
                role_tier: membership?.role_tier || "guest",
                role: membership?.role || "",
                member_count: count || 0,
              });
            }
          }
        }

        const projectGroups: ProjectGroup[] = [];
        const uniqueAdmins = new Set<string>();
        const uniqueFreelancers = new Set<string>();
        const uniqueGuests = new Set<string>();

        for (const project of userProjects || []) {
          if (!baseUrl) continue;

          try {
            const response = await fetch(`${baseUrl}/projects/${project.id}/team`, {
              headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                "Content-Type": "application/json",
              },
            });

            if (!response.ok) {
              continue;
            }

            const data = await response.json();
            const members = (data.members || []).map((m: any) => ({
              ...m,
              project_id: project.id,
              project_name: project.name,
            }));

            members.forEach((m: ProjectMember) => {
              if (!m.is_owner && m.user_id) {
                if (m.role_tier === "admin") uniqueAdmins.add(m.user_id);
                else if (m.role_tier === "freelancer") {
                  uniqueFreelancers.add(m.user_id);
                } else if (m.role_tier === "guest") {
                  uniqueGuests.add(m.user_id);
                }
              }
            });

            if (members.length > 0) {
              projectGroups.push({
                project_id: project.id,
                project_name: project.name,
                members,
              });
            }
          } catch (error) {
            // Non-fatal: if one project's team endpoint fails, log a warning and continue.
            console.warn(
              `[useAccountMembers] Error fetching team for project ${project.id}:`,
              error,
            );
          }
        }

        const uniqueMembers = new Set<string>([
          ...uniqueAdmins,
          ...uniqueFreelancers,
          ...uniqueGuests,
        ]);

        return {
          ownedProjects: projectGroups,
          memberProjects: memberProjectsList,
          totals: {
            admins: uniqueAdmins.size,
            freelancers: uniqueFreelancers.size,
            guests: uniqueGuests.size,
            members: uniqueMembers.size,
          },
        };
      } catch (error) {
        // Non-fatal: surface as a warning so dev overlay isn't triggered; UI falls back to empty totals.
        console.warn("[useAccountMembers] Error loading members data:", error);
        return emptyResult;
      }
    },
  });
}

