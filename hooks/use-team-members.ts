"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiFetch } from "@/lib/api-client";
import type { ProjectMember, ProjectInvitation } from "@/lib/types/team.types";

export interface TeamMember {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  role?: string;
}

const TEAM_MEMBERS_KEY = "teamMembers";
const TEAM_DATA_KEY = "teamData";

async function fetchTeamRaw(projectId: string) {
  const res = await apiFetch(`/api/projects/${projectId}/team`, {
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch team data (status ${res.status})`);
  }
  return res.json();
}

async function fetchTeamMembers(projectId: string): Promise<TeamMember[]> {
  const data = await fetchTeamRaw(projectId);
  const raw = (data?.data?.members ?? data?.members ?? []) as any[];
  return raw.map((m: any) => ({
    id: m.id,
    user_id: m.user_id,
    full_name: m.full_name || null,
    email: m.email || null,
    avatar_url: m.avatar_url || null,
    role: m.role || undefined,
  }));
}

interface TeamData {
  members: ProjectMember[];
  invitations: ProjectInvitation[];
}

async function fetchTeamData(projectId: string): Promise<TeamData> {
  const data = await fetchTeamRaw(projectId);
  return {
    members: data?.members ?? data?.data?.members ?? [],
    invitations: data?.invitations ?? data?.data?.invitations ?? [],
  };
}

export function useTeamMembers(projectId: string | undefined | null) {
  return useQuery({
    queryKey: [TEAM_MEMBERS_KEY, projectId],
    queryFn: () => fetchTeamMembers(projectId!),
    enabled: Boolean(projectId),
  });
}

/** Returns both members and invitations — used by team management pages. */
export function useTeamData(projectId: string | undefined | null) {
  return useQuery({
    queryKey: [TEAM_DATA_KEY, projectId],
    queryFn: () => fetchTeamData(projectId!),
    enabled: Boolean(projectId),
  });
}

export function useInvalidateTeamMembers() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId?: string) => {
      // Invalidate both the members-only and full team data queries
      const membersKey = projectId
        ? [TEAM_MEMBERS_KEY, projectId]
        : [TEAM_MEMBERS_KEY];
      const dataKey = projectId
        ? [TEAM_DATA_KEY, projectId]
        : [TEAM_DATA_KEY];
      void queryClient.invalidateQueries({ queryKey: membersKey });
      return queryClient.invalidateQueries({ queryKey: dataKey });
    },
    [queryClient],
  );
}
