"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiFetch } from "@/lib/api-client";

export interface TeamMember {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  role?: string;
}

const TEAM_MEMBERS_KEY = "teamMembers";

async function fetchTeamMembers(projectId: string): Promise<TeamMember[]> {
  const res = await apiFetch(`/api/projects/${projectId}/team`, {
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch team members (status ${res.status})`);
  }
  const data = await res.json();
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

export function useTeamMembers(projectId: string | undefined | null) {
  return useQuery({
    queryKey: [TEAM_MEMBERS_KEY, projectId],
    queryFn: () => fetchTeamMembers(projectId!),
    enabled: Boolean(projectId),
  });
}

export function useInvalidateTeamMembers() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId?: string) => {
      const queryKey = projectId
        ? [TEAM_MEMBERS_KEY, projectId]
        : [TEAM_MEMBERS_KEY];
      return queryClient.invalidateQueries({ queryKey });
    },
    [queryClient],
  );
}
