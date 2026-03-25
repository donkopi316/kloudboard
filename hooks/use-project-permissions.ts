import { createContext, useContext, useCallback, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserProjectPermissions } from "@/lib/types/team.types";
import {
  PermissionKey,
  RoleTier,
  Permissions,
  createPermissionHelpers,
  convertLegacyPermissions,
  LegacyPermissions,
  UsePermissionsResult,
  getDefaultPermissions,
  sanitizeEconomyPermissions,
} from "@/lib/permissions";
import { fromDbPermissions } from "@/lib/permissions/legacy-compat";
import { normalizeChannelPermissions } from "@/lib/permissions/chat-channel-permissions";
import { useAuth } from "@/contexts/auth-context";
import { getAccessToken } from "@/lib/utils/token";

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type PermissionsFetchResult = {
  permissions: UserProjectPermissions | null;
  jsonbPermissions: Partial<Permissions> | null;
  channelPermissions: Record<string, Record<string, boolean>> | null;
};

export interface UseProjectPermissionsResult {
  permissions: UserProjectPermissions | null;
  perms: Permissions | null;
  helpers: UsePermissionsResult | null;
  loading: boolean;
  error: string | null;
  can: (key: PermissionKey) => boolean;
  isOwner: boolean;
  tier: RoleTier | null;
  boardAccessMode: "all" | "assigned" | "label";
  guestLabelIds: string[];
  dmAccessMode: "none" | "all" | "specific";
  dmAllowedMemberIds: string[];
  channelPermissions: Record<string, Record<string, boolean>> | null;
  refetch: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Pure fetch function (no hooks, no React state)
// ---------------------------------------------------------------------------

function isLegacyFormat(obj: Record<string, unknown>): boolean {
  return "can_view_videos" in obj || "can_view_dashboard" in obj;
}

function toResolvedPerms(raw: Record<string, unknown>): Partial<Permissions> {
  if (isLegacyFormat(raw)) {
    return fromDbPermissions(raw as Parameters<typeof fromDbPermissions>[0]);
  }
  return raw as Partial<Permissions>;
}

export async function fetchPermissionsForUser(
  projectId: string,
  _userId: string,
): Promise<PermissionsFetchResult> {
  const token = getAccessToken();
  const res = await fetch(`/api/projects/${projectId}/member-permissions`, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    throw new Error("Failed to fetch permissions");
  }

  const apiResult = await res.json() as {
    isOwner?: boolean;
    permissions?: Record<string, unknown> | null;
    role_tier?: string | null;
    role?: string | null;
  };

  const isOwner = apiResult.isOwner === true;
  const apiPermissions = apiResult.permissions;
  const hasApiPerms =
    apiPermissions != null &&
    typeof apiPermissions === "object" &&
    Object.keys(apiPermissions).length > 0;

  const effectiveTier = (apiResult.role_tier ?? (isOwner ? "owner" : "freelancer")) as RoleTier;

  // Debug: log what the API returned so we can trace permission issues
  if (!isOwner) {
    const pageKeys = hasApiPerms
      ? Object.entries(apiPermissions as Record<string, unknown>).filter(([k]) => k.startsWith("page_")).map(([k, v]) => `${k}=${v}`)
      : [];
    console.log("[permissions] API response — isOwner:", isOwner, "role_tier:", apiResult.role_tier, "hasApiPerms:", hasApiPerms, "effectiveTier:", effectiveTier, "pageKeys:", pageKeys);
  }
  const effectiveTierStr = effectiveTier as unknown as string;
  const isFreelancerTier = effectiveTierStr === "freelancer";
  const isGuestTier = effectiveTierStr === "guest";

  // Build a synthetic legacy permissions object so derivePermissionsResult can work
  const selectedPermissions: UserProjectPermissions = {
    is_owner: isOwner,
    role: apiResult.role ?? (isOwner ? "owner" : "member"),
    role_tier: effectiveTier,
    can_view_dashboard: true,
    can_view_expenses: isOwner,
    can_view_income: isOwner,
    can_view_chat: true,
    can_view_team: true,
    can_view_videos: true,
    can_view_settings: isOwner,
    can_manage_team: isOwner,
    can_manage_settings: isOwner,
    can_view_economy: isOwner,
    can_view_wallet: false,
    can_approve_payouts: isOwner,
    can_execute_payouts: isOwner,
    can_complete_videos: true,
    can_create_videos: true,
    can_edit_videos: true,
    can_delete_videos: isOwner,
    can_move_videos: true,
  } as UserProjectPermissions;

  let resolvedJsonb: Partial<Permissions> | null;
  if (hasApiPerms) {
    const fromApi = toResolvedPerms(apiPermissions as Record<string, unknown>);
    // Merge with tier defaults so any keys missing from the DB JSONB fall back
    // to the tier's default value instead of being treated as `false`.
    const tierDefaults = getDefaultPermissions(effectiveTier) as Partial<Permissions>;
    resolvedJsonb = { ...tierDefaults, ...fromApi };
  } else {
    resolvedJsonb =
      effectiveTier !== "owner"
        ? (getDefaultPermissions(effectiveTier) as Partial<Permissions>)
        : null;
  }

  if ((isFreelancerTier || isGuestTier) && resolvedJsonb != null) {
    resolvedJsonb = sanitizeEconomyPermissions(resolvedJsonb);
  }

  if (isFreelancerTier && resolvedJsonb != null) {
    resolvedJsonb = {
      ...resolvedJsonb,
      page_dashboard: true,
      dashboard_view_stats: true,
      dashboard_view_inbox: true,
      dashboard_view_platforms: true,
      dashboard_refresh_stats: true,
    };
  }

  // Team Member (invite role): DB role_tier is `admin`. Ensure My Earnings is always available
  // even when custom JSONB enabled economy admin (overview) but omitted wallet flags.
  const isTeamMemberTier = effectiveTierStr === "admin";
  const isTeamMemberByRole =
    typeof apiResult.role === "string" &&
    apiResult.role.toLowerCase().includes("team member");
  if (!isOwner && resolvedJsonb != null && (isTeamMemberTier || isTeamMemberByRole)) {
    resolvedJsonb = {
      ...resolvedJsonb,
      economy_view_wallet: true,
      economy_request_payout: true,
      page_wallet: true,
      page_economy: true,
    };
  }

  const rawPerms = hasApiPerms ? (apiPermissions as Record<string, unknown>) : null;
  const channelPermsRaw = rawPerms && typeof rawPerms === "object" && "channel_permissions" in rawPerms
    ? (rawPerms as { channel_permissions?: Record<string, Record<string, boolean>> }).channel_permissions
    : undefined;
  const channelPerms = channelPermsRaw && typeof channelPermsRaw === "object" && Object.keys(channelPermsRaw).length > 0
    ? normalizeChannelPermissions(channelPermsRaw)
    : null;

  return {
    permissions: selectedPermissions,
    jsonbPermissions: resolvedJsonb,
    channelPermissions: channelPerms,
  };
}

// ---------------------------------------------------------------------------
// React Query key helper
// ---------------------------------------------------------------------------

export const permissionsQueryKey = (projectId: string | null, userId: string | null) =>
  ["project-permissions", projectId, userId] as const;

// ---------------------------------------------------------------------------
// Derive computed fields from raw fetch result
// ---------------------------------------------------------------------------

function derivePermissionsResult(
  fetchResult: PermissionsFetchResult | undefined,
  loading: boolean,
  error: string | null,
  refetch: () => Promise<void>,
): UseProjectPermissionsResult {
  const { permissions, jsonbPermissions, channelPermissions } = fetchResult ?? {
    permissions: null,
    jsonbPermissions: null,
    channelPermissions: null,
  };

  let perms: Permissions | null = null;
  let helpers: UsePermissionsResult | null = null;
  let isOwner = false;
  let tier: RoleTier | null = null;

  if (permissions) {
    const legacyPerms: LegacyPermissions = {
      is_owner: permissions.is_owner,
      role: permissions.role,
      role_tier: (permissions as any).role_tier,
      can_view_dashboard: permissions.can_view_dashboard,
      can_view_expenses: permissions.can_view_expenses,
      can_view_income: permissions.can_view_income,
      can_view_chat: permissions.can_view_chat,
      can_view_team: permissions.can_view_team,
      can_view_videos: permissions.can_view_videos,
      can_view_settings: permissions.can_view_settings,
      can_manage_team: permissions.can_manage_team,
      can_manage_settings: permissions.can_manage_settings,
      can_view_economy: permissions.can_view_economy,
      can_view_wallet: permissions.can_view_wallet,
      can_approve_payouts: permissions.can_approve_payouts,
      can_execute_payouts: permissions.can_execute_payouts,
      can_complete_videos: permissions.can_complete_videos,
      can_create_videos: permissions.can_create_videos,
      can_edit_videos: permissions.can_edit_videos,
      can_delete_videos: permissions.can_delete_videos,
      can_move_videos: permissions.can_move_videos,
    };

    const detectedTier: RoleTier = permissions.is_owner
      ? "owner"
      : ((permissions as any).role_tier || "member");

    const newPerms = convertLegacyPermissions(legacyPerms);
    const permHelpers = createPermissionHelpers(
      newPerms,
      detectedTier,
      permissions.role,
      permissions.is_owner,
    );

    perms = newPerms;
    helpers = permHelpers;
    isOwner = permissions.is_owner;
    tier = detectedTier;
  }

  const can = (key: PermissionKey): boolean => {
    if (isOwner) return true;
    if (jsonbPermissions != null && typeof jsonbPermissions === "object") {
      return jsonbPermissions[key] === true;
    }
    if (!helpers) return false;
    return helpers.can(key);
  };

  const boardAccessMode = (jsonbPermissions as any)?.board_access_mode as "all" | "assigned" | "label" | undefined;
  const guestLabelIds = (jsonbPermissions as any)?.guest_label_ids as string[] | undefined;
  const dmAccessModeRaw = (jsonbPermissions as any)?.dm_access_mode as "none" | "all" | "specific" | undefined;
  const dmAllowedMemberIds = (jsonbPermissions as any)?.dm_allowed_member_ids as string[] | undefined;
  const isGuest = tier === "guest" || "board_access_mode" in (jsonbPermissions ?? {}) || "guest_label_ids" in (jsonbPermissions ?? {});
  const dmAccessModeDefault = isGuest ? "none" : "all";

  return {
    permissions,
    perms,
    helpers,
    loading,
    error,
    can,
    isOwner,
    tier,
    boardAccessMode: boardAccessMode ?? "assigned",
    guestLabelIds: guestLabelIds ?? [],
    dmAccessMode: dmAccessModeRaw ?? dmAccessModeDefault,
    dmAllowedMemberIds: dmAllowedMemberIds ?? [],
    channelPermissions: channelPermissions ?? null,
    refetch,
  };
}

// ---------------------------------------------------------------------------
// React Query-backed hook (replaces the old useState/useEffect version)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// localStorage cache for instant sidebar rendering
// ---------------------------------------------------------------------------

const PERMS_CACHE_KEY = "kloud-perms-cache";

function readCachedPermissions(
  projectId: string,
  userId: string,
): PermissionsFetchResult | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = localStorage.getItem(PERMS_CACHE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (parsed?.projectId === projectId && parsed?.userId === userId && parsed?.data) {
      return parsed.data as PermissionsFetchResult;
    }
  } catch {
    // ignore corrupt cache
  }
  return undefined;
}

function writeCachedPermissions(
  projectId: string,
  userId: string,
  data: PermissionsFetchResult,
) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      PERMS_CACHE_KEY,
      JSON.stringify({ projectId, userId, data }),
    );
  } catch {
    // ignore quota errors
  }
}

export function useProjectPermissions(projectId: string | null): UseProjectPermissionsResult {
  const { user } = useAuth();
  const userId: string | undefined = user?.id ?? (user as { user?: { id?: string } })?.user?.id;
  const queryClient = useQueryClient();

  const enabled = Boolean(projectId && userId);

  // Read cached permissions so the first render is instant
  const cached = useMemo(
    () => (projectId && userId ? readCachedPermissions(projectId, userId) : undefined),
    [projectId, userId],
  );

  const { data, isLoading, error: queryError } = useQuery<PermissionsFetchResult>({
    queryKey: permissionsQueryKey(projectId, userId ?? null),
    queryFn: () => fetchPermissionsForUser(projectId!, userId!),
    enabled,
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
    initialData: cached,
    // Mark cached data as "time zero" so React Query refetches immediately in the
    // background while still rendering with the cache. Without this, initialData is
    // treated as freshly fetched and the staleTime prevents a refetch — causing the
    // sidebar to show stale permissions until the user hard-refreshes.
    initialDataUpdatedAt: cached ? 0 : undefined,
  });

  // Persist fresh permissions to localStorage when they arrive
  useEffect(() => {
    if (data && projectId && userId) {
      writeCachedPermissions(projectId, userId, data);
    }
  }, [data, projectId, userId]);

  const refetch = useCallback(async () => {
    if (projectId && userId) {
      await queryClient.invalidateQueries({
        queryKey: permissionsQueryKey(projectId, userId),
      });
    }
  }, [projectId, userId, queryClient]);

  // If we have cached data, we're not in a loading state
  const loading = enabled ? (isLoading && !cached) : !projectId;

  return derivePermissionsResult(
    data,
    loading,
    queryError ? "An error occurred" : null,
    refetch,
  );
}

// ---------------------------------------------------------------------------
// Context-based provider + hook for the dashboard layout
// ---------------------------------------------------------------------------

const defaultPermissionsResult: UseProjectPermissionsResult = {
  permissions: null,
  perms: null,
  helpers: null,
  loading: true,
  error: null,
  can: () => false,
  isOwner: false,
  tier: null,
  boardAccessMode: "all",
  guestLabelIds: [],
  dmAccessMode: "none",
  dmAllowedMemberIds: [],
  channelPermissions: null,
  refetch: async () => {},
};

const ProjectPermissionsContext = createContext<UseProjectPermissionsResult>(defaultPermissionsResult);

export const ProjectPermissionsProvider = ProjectPermissionsContext.Provider;

export function useProjectPermissionsContext(): UseProjectPermissionsResult {
  return useContext(ProjectPermissionsContext);
}
