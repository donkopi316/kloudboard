"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";

export const PROJECT_TEAM_QUERY_KEY = "project-team";

export interface ProjectTeamMember {
  user_id: string;
  email: string;
  full_name?: string | null;
  avatar_url?: string | null;
}

export interface FullProjectTeamMember {
  id?: string;
  user_id?: string;
  email?: string | null;
  full_name?: string | null;
  name?: string | null;
  avatar_url?: string | null;
  role?: string | null;
  user_type?: string | null;
  role_tier?: string | null;
  is_owner?: boolean | null;
  joined_at?: string | null;
}

export interface ProjectTeamResponse {
  members: FullProjectTeamMember[];
  invitations?: unknown[];
}

/** Exported for prefetching (e.g. Settings) so Billing/Members share one request. */
export async function fetchProjectTeam(
  projectId: string | null | undefined
): Promise<ProjectTeamResponse> {
  if (!projectId) {
    return { members: [], invitations: [] };
  }
  const res = await apiFetch(`/api/projects/${projectId}/team`);
  if (!res.ok) {
    return { members: [], invitations: [] };
  }
  const data = (await res.json()) as ProjectTeamResponse;
  return {
    members: data.members || [],
    invitations: data.invitations || [],
  };
}

export function useProjectTeam(
  projectId: string | null | undefined,
  options?: { enabled?: boolean }
) {
  return useQuery<ProjectTeamResponse, Error, ProjectTeamMember[]>({
    queryKey: [PROJECT_TEAM_QUERY_KEY, projectId],
    enabled: Boolean(projectId) && options?.enabled !== false,
    staleTime: 5 * 60 * 1000,
    queryFn: () => fetchProjectTeam(projectId),
    select: (data) =>
      (data.members || []).map((m) => ({
        user_id: m.user_id || m.id || "",
        email: m.email ?? "",
        full_name: m.full_name ?? m.name ?? null,
        avatar_url: m.avatar_url ?? null,
      })),
  });
}

export function useProjectTeamFull(
  projectId: string | null | undefined,
  options?: { enabled?: boolean }
) {
  return useQuery<ProjectTeamResponse, Error, FullProjectTeamMember[]>({
    queryKey: [PROJECT_TEAM_QUERY_KEY, projectId],
    enabled: Boolean(projectId) && options?.enabled !== false,
    staleTime: 5 * 60 * 1000,
    queryFn: () => fetchProjectTeam(projectId),
    select: (data) => data.members || [],
  });
}

export function useProjectTeamWithInvitations(
  projectId: string | null | undefined,
  options?: { enabled?: boolean }
) {
  return useQuery<ProjectTeamResponse>({
    queryKey: [PROJECT_TEAM_QUERY_KEY, projectId],
    enabled: Boolean(projectId) && options?.enabled !== false,
    staleTime: 5 * 60 * 1000,
    queryFn: () => fetchProjectTeam(projectId),
  });
}

