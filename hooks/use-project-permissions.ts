import { useState, useEffect, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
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

const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes
type CachedPerms = {
  permissions: UserProjectPermissions | null;
  jsonbPermissions: Partial<Permissions> | null;
  channelPermissions: Record<string, Record<string, boolean>> | null;
  ts: number;
};
const permissionsCache = new Map<string, CachedPerms>();

// Track in-flight permission requests so multiple callers share a single network roundtrip
const inFlightPermissions = new Map<
  string,
  Promise<{ permissions: UserProjectPermissions | null; jsonbPermissions: Partial<Permissions> | null; channelPermissions: Record<string, Record<string, boolean>> | null }>
>();

function cacheKey(projectId: string, userId: string) {
  return `${projectId}:${userId}`;
}

function isLegacyFormat(obj: Record<string, unknown>): boolean {
  return "can_view_videos" in obj || "can_view_dashboard" in obj;
}

function toResolvedPerms(raw: Record<string, unknown>): Partial<Permissions> {
  if (isLegacyFormat(raw)) {
    return fromDbPermissions(raw as Parameters<typeof fromDbPermissions>[0]);
  }
  return raw as Partial<Permissions>;
}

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

export function useProjectPermissions(projectId: string | null): UseProjectPermissionsResult {
  const [permissions, setPermissions] = useState<UserProjectPermissions | null>(null);
  const [jsonbPermissions, setJsonbPermissions] = useState<Partial<Permissions> | null>(null);
  const [channelPermissions, setChannelPermissions] = useState<Record<string, Record<string, boolean>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();
  const { user } = useAuth();
  const userId = user?.id ?? (user as { user?: { id?: string } })?.user?.id;

  async function fetchPermissions(forceRefresh = false) {
    if (!projectId) {
      setLoading(false);
      return;
    }

    if (!userId) {
      setError("Not authenticated");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const key = cacheKey(projectId, userId);

      // Serve from TTL cache when available
      const cached = !forceRefresh && permissionsCache.get(key);
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        setPermissions(cached.permissions);
        setJsonbPermissions(cached.jsonbPermissions);
        setChannelPermissions(cached.channelPermissions ?? null);
        setError(null);
        setLoading(false);
        return;
      }

      // Reuse an in-flight request when possible so we don't spam the API
      let promise = inFlightPermissions.get(key);
      if (!promise || forceRefresh) {
        const loadPromise = (async () => {
          try {
            const [rpcResult, memberResult, apiResult] = await Promise.all([
              supabase.rpc("get_user_project_permissions", {
                p_project_id: projectId,
                p_user_id: userId,
              }),
              supabase
                .from("project_members")
                .select("permissions, role_tier")
                .eq("project_id", projectId)
                .eq("user_id", userId)
                .maybeSingle(),
              (async () => {
                try {
                  // Use app token first (set by auth context); fallback to Supabase session so API receives a valid Bearer token
                  const appToken = getAccessToken();
                  const { data: session } = await supabase.auth.getSession();
                  const sessionToken = session?.session?.access_token;
                  const token = appToken ?? sessionToken;
                  const res = await fetch(`/api/projects/${projectId}/member-permissions`, {
                    credentials: "include",
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                  });
                  if (!res.ok) return null;
                  const json = await res.json();
                  return json as { isOwner?: boolean; permissions?: Record<string, boolean> | null };
                } catch {
                  return null;
                }
              })(),
            ]);

            const { data: rpcData, error: permError } = rpcResult;
            const { data: memberData, error: memberError } = memberResult;

            // When RPC fails (e.g., user not in project, RLS blocks), use project_members and API as fallbacks
            if (permError && !memberData && !apiResult) {
              const msg = permError?.message ?? permError?.code ?? "Unknown";
              console.warn("Permissions RPC failed, no fallback data:", msg);
              throw new Error(msg || "Failed to fetch permissions");
            }

            const data = permError ? null : rpcData;
            const selectedPermissions = data && data.length > 0 ? (data[0] as UserProjectPermissions) : null;

            const apiPermissions = apiResult?.permissions;
            const memberPerms = memberData?.permissions;
            const hasApiPerms =
              apiPermissions != null &&
              typeof apiPermissions === "object" &&
              Object.keys(apiPermissions).length > 0;
            const hasMemberPerms =
              !memberError &&
              memberData &&
              memberPerms != null &&
              typeof memberPerms === "object" &&
              Object.keys(memberPerms).length > 0;

            const tierFromMember = memberData?.role_tier as RoleTier | undefined;
            const tierFromRpc =
              data?.[0] != null ? (data[0] as { role_tier?: string }).role_tier : undefined;
            const effectiveTier = (tierFromMember ?? tierFromRpc ?? "freelancer") as RoleTier;
            const effectiveTierStr = effectiveTier as unknown as string;
            const isFreelancerTier = effectiveTierStr === "freelancer";
            const isGuestTier = effectiveTierStr === "guest";

            let resolvedJsonb: Partial<Permissions> | null;
            if (hasApiPerms) {
              resolvedJsonb = toResolvedPerms(apiPermissions as Record<string, unknown>);
            } else if (hasMemberPerms) {
              resolvedJsonb = toResolvedPerms(memberPerms as Record<string, unknown>);
            } else {
              resolvedJsonb =
                effectiveTier !== "owner"
                  ? (getDefaultPermissions(effectiveTier) as Partial<Permissions>)
                  : null;
            }

            // Freelancer/guest must never have Economy access; sanitize so stale DB values don't grant it
            if ((isFreelancerTier || isGuestTier) && resolvedJsonb != null) {
              resolvedJsonb = sanitizeEconomyPermissions(resolvedJsonb);
            }

            // Freelancers always get dashboard home access so they land on the freelancer dashboard, not chat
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

            // Extract and normalize per-channel overrides (from member modal) so chat can enforce them
            const rawPerms = hasApiPerms ? (apiPermissions as Record<string, unknown>) : hasMemberPerms ? (memberPerms as Record<string, unknown>) : null;
            const channelPermsRaw = rawPerms && typeof rawPerms === "object" && "channel_permissions" in rawPerms
              ? (rawPerms as { channel_permissions?: Record<string, Record<string, boolean>> }).channel_permissions
              : undefined;
            const channelPerms = channelPermsRaw && typeof channelPermsRaw === "object" && Object.keys(channelPermsRaw).length > 0
              ? normalizeChannelPermissions(channelPermsRaw)
              : null;

            const result = {
              permissions: selectedPermissions,
              jsonbPermissions: resolvedJsonb,
              channelPermissions: channelPerms,
            };

            permissionsCache.set(key, {
              ...result,
              ts: Date.now(),
            });

            return result;
          } finally {
            // Ensure we always clear the in-flight entry even on error
            if (!forceRefresh) {
              inFlightPermissions.delete(key);
            } else {
              inFlightPermissions.delete(key);
            }
          }
        })();

        inFlightPermissions.set(key, loadPromise);
        promise = loadPromise;
      }

      const result = await promise;

      setPermissions(result.permissions);
      setJsonbPermissions(result.jsonbPermissions);
      setChannelPermissions(result.channelPermissions ?? null);
      setError(null);
      setLoading(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("Failed to fetch") && !msg.includes("NetworkError")) {
        console.error("Error in fetchPermissions:", msg);
      }
      setError("An error occurred");
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPermissions();
  }, [projectId, userId]);

  const { perms, helpers, isOwner, tier } = useMemo(() => {
    if (!permissions) {
      return { perms: null, helpers: null, isOwner: false, tier: null };
    }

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
      ? 'owner'
      : ((permissions as any).role_tier || 'member');

    const newPerms = convertLegacyPermissions(legacyPerms);
    const permHelpers = createPermissionHelpers(
      newPerms,
      detectedTier,
      permissions.role,
      permissions.is_owner
    );

    return {
      perms: newPerms,
      helpers: permHelpers,
      isOwner: permissions.is_owner,
      tier: detectedTier,
    };
  }, [permissions]);

  const can = (key: PermissionKey): boolean => {
    if (isOwner) {
      return true;
    }

    if (jsonbPermissions != null && typeof jsonbPermissions === "object") {
      return jsonbPermissions[key] === true;
    }

    if (!helpers) {
      return false;
    }
    return helpers.can(key);
  };

  // Guest board config — extracted from JSONB permissions
  const boardAccessMode = (jsonbPermissions as any)?.board_access_mode as "all" | "assigned" | "label" | undefined;
  const guestLabelIds = (jsonbPermissions as any)?.guest_label_ids as string[] | undefined;

  // DM access config — extracted from JSONB permissions
  // Owners/admins/members default to "all"; guests default to "none" unless explicitly set
  const dmAccessModeRaw = (jsonbPermissions as any)?.dm_access_mode as "none" | "all" | "specific" | undefined;
  const dmAllowedMemberIds = (jsonbPermissions as any)?.dm_allowed_member_ids as string[] | undefined;
  // Detect guest via tier OR presence of guest-specific keys in the JSONB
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
    channelPermissions,
    refetch: () => fetchPermissions(true),
  };
}
