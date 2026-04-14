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
  const teamData = await fetchTeamRaw(projectId);

  const members = teamData?.members ?? teamData?.data?.members ?? [];
  const invitations =
    teamData?.invitations ??
    teamData?.data?.invitations ??
    [];

  return { members, invitations };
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

/** Optimistically add a pending invitation to the cached team data. */
export function useAddPendingInvitation() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId: string, invitation: ProjectInvitation) => {
      // Cancel any in-flight refetches so they don't overwrite the optimistic update
      queryClient.cancelQueries({ queryKey: [TEAM_DATA_KEY, projectId] });
      queryClient.setQueryData<TeamData>(
        [TEAM_DATA_KEY, projectId],
        (prev) => {
          if (!prev) return { members: [], invitations: [invitation] };
          const exists = prev.invitations.some((i) => i.id === invitation.id);
          if (exists) return prev;
          return { ...prev, invitations: [...prev.invitations, invitation] };
        },
      );
      // Prevent automatic refetch from overwriting the optimistic data for 30s
      // (gives backend time to process the invitation creation)
      queryClient.setQueryDefaults([TEAM_DATA_KEY, projectId], {
        staleTime: 30_000,
      });
      setTimeout(() => {
        queryClient.setQueryDefaults([TEAM_DATA_KEY, projectId], {});
      }, 30_000);
    },
    [queryClient],
  );
}

/** Optimistically remove a pending invitation from the cached team data. */
export function useRemovePendingInvitation() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId: string, invitationId: string) => {
      queryClient.cancelQueries({ queryKey: [TEAM_DATA_KEY, projectId] });
      queryClient.setQueryData<TeamData>(
        [TEAM_DATA_KEY, projectId],
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            invitations: prev.invitations.filter((i) => i.id !== invitationId),
          };
        },
      );
      // Prevent automatic refetch from restoring the deleted invitation for 30s
      queryClient.setQueryDefaults([TEAM_DATA_KEY, projectId], {
        staleTime: 30_000,
      });
      setTimeout(() => {
        queryClient.setQueryDefaults([TEAM_DATA_KEY, projectId], {});
      }, 30_000);
    },
    [queryClient],
  );
}
