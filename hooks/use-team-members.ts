"use client";

import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiFetch } from "@/lib/api-client";
import type { ProjectMember, ProjectInvitation } from "@/lib/types/team.types";
import {
  PROJECT_TEAM_QUERY_KEY,
  type ProjectTeamResponse,
  type FullProjectTeamMember,
} from "@/hooks/use-project-team";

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

export type SavedMemberRow = {
  id: string;
  user_id?: string;
  role?: string | null;
  role_tier?: string | null;
  permissions?: unknown;
};

function displayTierFromRow(
  isOwner: boolean | undefined,
  rowTier: string | null | undefined,
  existingTier: string | null | undefined
): "owner" | "guest" | "member" {
  if (isOwner) return "owner";
  return String(rowTier ?? existingTier ?? "member").toLowerCase() === "guest" ? "guest" : "member";
}

/** Updates team caches from PATCH response so UI matches saved permissions without refetching. */
export function applySavedMemberRowToTeamCaches(
  queryClient: QueryClient,
  projectId: string,
  row: SavedMemberRow
): void {
  const match = (m: { id?: string; user_id?: string }) =>
    m.id === row.id || (row.user_id != null && m.user_id === row.user_id);

  queryClient.setQueryData<TeamData>([TEAM_DATA_KEY, projectId], (prev) => {
    if (!prev) return prev;
    return {
      ...prev,
      members: prev.members.map((m) => {
        if (!match(m)) return m;
        const tier = displayTierFromRow(m.is_owner, row.role_tier, m.role_tier) as ProjectMember["role_tier"];
        const next: ProjectMember = {
          ...m,
          role_tier: tier,
          ...(row.role != null && String(row.role).trim() !== "" ? { role: String(row.role) } : {}),
        };
        if (row.permissions != null && typeof row.permissions === "object") {
          (next as ProjectMember & { permissions?: Record<string, unknown> }).permissions =
            row.permissions as Record<string, unknown>;
        }
        return next;
      }),
    };
  });

  queryClient.setQueryData<ProjectTeamResponse>([PROJECT_TEAM_QUERY_KEY, projectId], (prev) => {
    if (!prev?.members?.length) return prev;
    return {
      ...prev,
      members: prev.members.map((m: FullProjectTeamMember) => {
        if (!match(m)) return m;
        return {
          ...m,
          role_tier: displayTierFromRow(!!m.is_owner, row.role_tier, m.role_tier),
          ...(row.role != null && String(row.role).trim() !== "" ? { role: row.role } : {}),
          ...(row.permissions != null && typeof row.permissions === "object"
            ? { permissions: row.permissions as Record<string, unknown> }
            : {}),
        };
      }),
    };
  });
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

// Track pending staleTime resets per-projectId so rapid repeated invites don't
// stack timeouts that all reset the defaults. Each new call supersedes the prior.
const pendingStaleResetTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleStaleReset(queryClient: ReturnType<typeof useQueryClient>, projectId: string) {
  const existing = pendingStaleResetTimers.get(projectId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    pendingStaleResetTimers.delete(projectId);
    queryClient.setQueryDefaults([TEAM_DATA_KEY, projectId], {});
  }, 30_000);
  pendingStaleResetTimers.set(projectId, timer);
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
      scheduleStaleReset(queryClient, projectId);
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
      scheduleStaleReset(queryClient, projectId);
    },
    [queryClient],
  );
}
