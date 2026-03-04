"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";

interface ProjectTeamMember {
  user_id: string;
  email: string;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface ProjectTeamResponse {
  members: Array<{
    user_id?: string;
    id?: string;
    email?: string | null;
    full_name?: string | null;
    name?: string | null;
    avatar_url?: string | null;
  }>;
  invitations?: unknown[];
}

export function useProjectTeam(
  projectId: string | null | undefined,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: ["project-team", projectId],
    enabled: Boolean(projectId) && options?.enabled !== false,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<ProjectTeamMember[]> => {
      if (!projectId) return [];
      const res = await apiFetch(`/api/projects/${projectId}/team`);
      if (!res.ok) {
        return [];
      }
      const data = (await res.json()) as ProjectTeamResponse;
      return (data.members || []).map((m) => ({
        user_id: m.user_id || m.id || "",
        email: m.email ?? "",
        full_name: m.full_name ?? m.name ?? null,
        avatar_url: m.avatar_url ?? null,
      }));
    },
  });
}

