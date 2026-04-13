import { useState, useEffect, useCallback, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  ChannelPermissionKey,
  ChannelMemberPermissionRow,
  ChannelMemberPermissions,
  resolveChannelPermission,
  resolveAllChannelPermissions,
  CHANNEL_PERMISSION_KEYS,
} from "@/lib/permissions/chat-channel-permissions";

// Legacy helpers kept for backward compatibility; no-op now that
// channel_member_permissions is part of the schema everywhere.
function isChannelMemberPermissionsTableMissing(): boolean {
  return false;
}

function setChannelMemberPermissionsTableMissing(): void {
  // no-op
}

/**
 * When true, skips all reads/writes to channel_member_permissions.
 *
 * This was previously enabled by default because many databases were
 * missing the supporting tables, which caused noisy 404 / 42P01 errors.
 *
 * We now rely on runtime detection via isChannelMemberPermissionsTableMissing()
 * and only skip after we actually see a "table does not exist" style error.
 */
const SKIP_CHANNEL_MEMBER_PERMISSIONS_FETCH = false;

interface UseChannelPermissionsOptions {
  channelId: string | null;
  projectId: string;
  userId: string;
  isOwner: boolean;
  globalCan: (key: ChannelPermissionKey) => boolean;
  /** Per-channel overrides for the current user (e.g. from project_members.permissions.channel_permissions). When set, these are applied so the chat UI reflects modal settings. */
  memberChannelOverrides?: ChannelMemberPermissions | null;
  /** When true, all channel permission checks short-circuit to allow. DMs are always fully permitted for participants. */
  isDM?: boolean;
}

interface UseChannelPermissionsResult {
  channelCan: (key: string) => boolean;
  memberOverrides: ChannelMemberPermissionRow[];
  channelDefaults: ChannelMemberPermissions | null;
  loading: boolean;
  refetch: () => void;
  updateMemberPermission: (userId: string, key: ChannelPermissionKey, value: boolean) => Promise<void>;
  updateMemberPermissions: (userId: string, permissions: ChannelMemberPermissions) => Promise<void>;
  updateChannelDefaults: (defaults: ChannelMemberPermissions) => Promise<void>;
}

export function useChannelPermissions({
  channelId,
  projectId,
  userId,
  isOwner,
  globalCan,
  memberChannelOverrides = null,
  isDM = false,
}: UseChannelPermissionsOptions): UseChannelPermissionsResult {
  const [memberOverrides, setMemberOverrides] = useState<ChannelMemberPermissionRow[]>([]);
  const [channelDefaults, setChannelDefaults] = useState<ChannelMemberPermissions | null>(null);
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  // Merge in current user's overrides from project_members.permissions.channel_permissions so chat respects modal settings
  const effectiveMemberOverrides = useMemo(() => {
    if (!channelId || !userId || !memberChannelOverrides || typeof memberChannelOverrides !== "object") return memberOverrides;
    const existing = memberOverrides.find((o) => o.user_id === userId);
    if (existing) return memberOverrides;
    return [
      { id: "", channel_id: channelId, user_id: userId, permissions: memberChannelOverrides },
      ...memberOverrides,
    ];
  }, [memberOverrides, memberChannelOverrides, userId, channelId]);

  const fetchData = useCallback(async () => {
    if (!channelId) {
      setMemberOverrides([]);
      setChannelDefaults(null);
      return;
    }

    setLoading(true);
    try {
      if (!SKIP_CHANNEL_MEMBER_PERMISSIONS_FETCH) {
        const { data: memberData, error: memberError } = await supabase
          .from("channel_member_permissions")
          .select("*")
          .eq("channel_id", channelId);

        if (memberError) {
          const tableMissing =
            memberError.code === "42P01" ||
            memberError.code === "PGRST205" ||
            memberError.message?.includes("does not exist") ||
            memberError.message?.includes("Could not find the table");
          if (tableMissing) {
            setChannelMemberPermissionsTableMissing();
            setMemberOverrides([]);
          } else {
            console.error("Error fetching channel member permissions:", memberError);
            setMemberOverrides([]);
          }
        } else {
          setMemberOverrides(
            (memberData || []).map((row: any) => ({
              id: row.id,
              channel_id: row.channel_id,
              user_id: row.user_id,
              permissions: row.permissions || {},
            }))
          );
        }
      }

      // Channel-level defaults are optional; many databases don't have default_permissions yet.
      // To avoid hitting /rest/v1/chat_channels?select=default_permissions (which 400s when the column is missing),
      // just treat channelDefaults as null for now and rely on globalCan/memberOverrides.
      setChannelDefaults(null);
    } catch (err) {
      // Silently handle — fall through to global defaults
      setMemberOverrides([]);
      setChannelDefaults(null);
    } finally {
      setLoading(false);
    }
  }, [channelId, supabase]);

  useEffect(() => {
    fetchData();
  }, [channelId]);

  const resolved = useMemo(() => {
    if (!userId) return null;
    return resolveAllChannelPermissions({
      isOwner,
      userId,
      memberOverrides: effectiveMemberOverrides,
      channelDefaults,
      globalCan,
    });
  }, [isOwner, userId, effectiveMemberOverrides, channelDefaults, globalCan]);

  const channelCan = useCallback(
    (key: string): boolean => {
      // DMs are always fully permitted — there is no concept of restricted access
      // in a 1:1 conversation between two participants.
      if (isDM) return true;
      if (isOwner) return true;
      const k = key as ChannelPermissionKey;
      if (resolved && k in resolved) return resolved[k];
      return globalCan(k);
    },
    [isDM, isOwner, resolved, globalCan]
  );

  const updateMemberPermission = useCallback(
    async (targetUserId: string, key: ChannelPermissionKey, value: boolean) => {
      if (!channelId) return;

      const existing = memberOverrides.find(o => o.user_id === targetUserId);
      const newPermissions = { ...(existing?.permissions || {}), [key]: value };

      // Optimistic update
      setMemberOverrides(prev => {
        const idx = prev.findIndex(o => o.user_id === targetUserId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], permissions: newPermissions };
          return updated;
        }
        return [...prev, { id: '', channel_id: channelId, user_id: targetUserId, permissions: newPermissions }];
      });

      try {
        if (SKIP_CHANNEL_MEMBER_PERMISSIONS_FETCH) {
          return;
        }

        if (existing?.id) {
          const { error } = await supabase
            .from("channel_member_permissions")
            .update({ permissions: newPermissions, updated_at: new Date().toISOString() })
            .eq("id", existing.id);
          if (error) throw error;
        } else {
          const { data, error } = await supabase
            .from("channel_member_permissions")
            .upsert({
              channel_id: channelId,
              user_id: targetUserId,
              permissions: newPermissions,
            }, { onConflict: 'channel_id,user_id' })
            .select("id")
            .maybeSingle();

          if (error) throw error;

          // Update with real id when returned
          if (data?.id) {
            setMemberOverrides(prev =>
              prev.map(o =>
                o.user_id === targetUserId && !o.id
                  ? { ...o, id: data.id }
                  : o
              )
            );
          }
        }
      } catch (err) {
        console.error("Error updating member permission:", err);
        // Revert optimistic update
        setMemberOverrides(prev => {
          if (existing) {
            return prev.map(o => o.user_id === targetUserId ? existing : o);
          }
          return prev.filter(o => o.user_id !== targetUserId);
        });
      }
    },
    [channelId, memberOverrides, supabase]
  );

  const updateMemberPermissions = useCallback(
    async (targetUserId: string, permissions: ChannelMemberPermissions) => {
      if (!channelId) return;

      const existing = memberOverrides.find(o => o.user_id === targetUserId);

      // Optimistic update
      setMemberOverrides(prev => {
        const idx = prev.findIndex(o => o.user_id === targetUserId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], permissions };
          return updated;
        }
        return [...prev, { id: '', channel_id: channelId, user_id: targetUserId, permissions }];
      });

      try {
        if (SKIP_CHANNEL_MEMBER_PERMISSIONS_FETCH) {
          return;
        }

        if (existing?.id) {
          const { error } = await supabase
            .from("channel_member_permissions")
            .update({ permissions, updated_at: new Date().toISOString() })
            .eq("id", existing.id);
          if (error) throw error;
        } else {
          const { data, error } = await supabase
            .from("channel_member_permissions")
            .upsert({
              channel_id: channelId,
              user_id: targetUserId,
              permissions,
            }, { onConflict: 'channel_id,user_id' })
            .select("id")
            .maybeSingle();

          if (error) throw error;

          if (data?.id) {
            setMemberOverrides(prev =>
              prev.map(o =>
                o.user_id === targetUserId && !o.id
                  ? { ...o, id: data.id }
                  : o
              )
            );
          }
        }
      } catch (err) {
        console.error("Error updating member permissions:", err);
        // Revert
        setMemberOverrides(prev => {
          if (existing) {
            return prev.map(o => o.user_id === targetUserId ? existing : o);
          }
          return prev.filter(o => o.user_id !== targetUserId);
        });
      }
    },
    [channelId, memberOverrides, supabase]
  );

  const updateChannelDefaults = useCallback(
    async (defaults: ChannelMemberPermissions) => {
      if (!channelId) return;

      const previousDefaults = channelDefaults;

      // Optimistic update
      setChannelDefaults(defaults);

      try {
        const { error } = await supabase
          .from("chat_channels")
          .update({ default_permissions: defaults })
          .eq("id", channelId);

        if (error) throw error;
      } catch (err) {
        console.error("Error updating channel defaults:", err);
        setChannelDefaults(previousDefaults);
      }
    },
    [channelId, channelDefaults, supabase]
  );

  return {
    channelCan,
    memberOverrides,
    channelDefaults,
    loading,
    refetch: fetchData,
    updateMemberPermission,
    updateMemberPermissions,
    updateChannelDefaults,
  };
}
