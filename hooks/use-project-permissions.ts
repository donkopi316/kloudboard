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
} from "@/lib/permissions";
import { useAuth } from "@/contexts/auth-context";
export interface UseProjectPermissionsResult {
  permissions: UserProjectPermissions | null;
  perms: Permissions | null;
  helpers: UsePermissionsResult | null;
  loading: boolean;
  error: string | null;
  can: (key: PermissionKey) => boolean;
  isOwner: boolean;
  tier: RoleTier | null;
  refetch: () => Promise<void>;
}

export function useProjectPermissions(projectId: string | null): UseProjectPermissionsResult {
  const [permissions, setPermissions] = useState<UserProjectPermissions | null>(null);
  const [jsonbPermissions, setJsonbPermissions] = useState<Partial<Permissions> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();
  const { user } = useAuth();

  async function fetchPermissions() {
    if (!projectId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      if (!user?.id) {
        setError("Not authenticated");
        setLoading(false);
        return;
      }

      const { data, error: permError } = await supabase
        .rpc("get_user_project_permissions", {
          p_project_id: projectId,
          p_user_id: user.id,
        });

      if (permError) {
        const errMessage = (permError as { message?: string })?.message ?? permError?.code ?? String(permError);
        console.error("Error fetching permissions:", errMessage);
        // Fallback when RPC is missing or fails (e.g. function not in DB yet)
        const isRpcMissing =
          permError?.code === "PGRST202" ||
          permError?.code === "42883" ||
          (typeof (permError as { message?: string }).message === "string" &&
            ((permError as { message?: string }).message?.includes("function") && (permError as { message?: string }).message?.includes("does not exist")));
        if (isRpcMissing) {
          const { data: memberData } = await supabase
            .from("project_members")
            .select("role_tier, is_owner")
            .eq("project_id", projectId)
            .eq("user_id", user?.id || "")
            .maybeSingle();
          const legacyPerms = memberData
            ? {
                is_owner: !!memberData.is_owner,
                role: (memberData as { role?: string })?.role ?? "member",
                role_tier: (memberData as { role_tier?: string })?.role_tier ?? "freelancer",
                can_view_dashboard: true,
                can_view_expenses: true,
                can_view_income: true,
                can_view_chat: true,
                can_view_team: true,
                can_view_videos: true,
                can_view_settings: memberData.is_owner,
                can_manage_team: !!memberData.is_owner,
                can_manage_settings: !!memberData.is_owner,
                can_view_economy: true,
                can_view_wallet: true,
                can_approve_payouts: false,
                can_execute_payouts: false,
                can_complete_videos: true,
                can_create_videos: true,
                can_edit_videos: true,
                can_delete_videos: !!memberData.is_owner,
                can_move_videos: true,
              }
            : null;
          setPermissions(legacyPerms);
          setError(null);
        } else {
          setError("Failed to fetch permissions");
        }
        setLoading(false);
        return;
      }

      if (data && data.length > 0) {
        const legacyPerms = data[0];

        try {
          const { data: memberData, error: memberError } = await supabase
            .from("project_members")
            .select("permissions, role_tier")
            .eq("project_id", projectId)
            .eq("user_id", user?.id || "")
            .maybeSingle();

          if (memberError) {
            setJsonbPermissions(null);
          } else if (memberData) {
            if (memberData.permissions && typeof memberData.permissions === 'object' && Object.keys(memberData.permissions).length > 0) {
              setJsonbPermissions(memberData.permissions);
            } else {
              setJsonbPermissions(null);
            }
          } else {
            setJsonbPermissions(null);
          }
        } catch (err: any) {
          setJsonbPermissions(null);
        }

        setPermissions(legacyPerms);
      } else {
        setPermissions(null);
      }

      setLoading(false);
    } catch (err) {
      console.error("Error in fetchPermissions:", err);
      setError("An error occurred");
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPermissions();
  }, [projectId, user]);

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
      : ((permissions as any).role_tier || 'freelancer');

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

    if (jsonbPermissions && key in jsonbPermissions) {
      return jsonbPermissions[key] === true;
    }

    if (!helpers) {
      return false;
    }
    return helpers.can(key);
  };

  return {
    permissions,
    perms,
    helpers,
    loading,
    error,
    can,
    isOwner,
    tier,
    refetch: fetchPermissions,
  };
}
