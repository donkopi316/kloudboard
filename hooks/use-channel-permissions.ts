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

interface UseChannelPermissionsOptions {
  channelId: string | null;
  projectId: string;
  userId: string;
  isOwner: boolean;
  globalCan: (key: ChannelPermissionKey) => boolean;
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
}: UseChannelPermissionsOptions): UseChannelPermissionsResult {
  const [memberOverrides, setMemberOverrides] = useState<ChannelMemberPermissionRow[]>([]);
  const [channelDefaults, setChannelDefaults] = useState<ChannelMemberPermissions | null>(null);
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  const fetchData = useCallback(async () => {
    if (!channelId) {
      setMemberOverrides([]);
      setChannelDefaults(null);
      return;
    }

    setLoading(true);
    try {
      // Fetch member permission overrides
      const { data: memberData, error: memberError } = await supabase
        .from("channel_member_permissions")
        .select("*")
        .eq("channel_id", channelId);

      if (memberError) {
        // Table may not exist yet — silently fall through to global defaults
        if (memberError.code === "42P01" || memberError.message?.includes("does not exist")) {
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

      // Fetch channel defaults
      const { data: channelData, error: channelError } = await supabase
        .from("chat_channels")
        .select("default_permissions")
        .eq("id", channelId)
        .single();

      if (channelError) {
        // Column may not exist yet
        if (
          channelError.message?.includes("column") ||
          channelError.message?.includes("does not exist") ||
          channelError.code === "PGRST116"
        ) {
          setChannelDefaults(null);
        } else {
          console.error("Error fetching channel defaults:", channelError);
          setChannelDefaults(null);
        }
      } else {
        setChannelDefaults(channelData?.default_permissions || null);
      }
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
      memberOverrides,
      channelDefaults,
      globalCan,
    });
  }, [isOwner, userId, memberOverrides, channelDefaults, globalCan]);

  const channelCan = useCallback(
    (key: string): boolean => {
      if (isOwner) return true;
      const k = key as ChannelPermissionKey;
      if (resolved && k in resolved) return resolved[k];
      return globalCan(k);
    },
    [isOwner, resolved, globalCan]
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
            .single();

          if (error) throw error;

          // Update with real id
          setMemberOverrides(prev =>
            prev.map(o =>
              o.user_id === targetUserId && !o.id
                ? { ...o, id: data.id }
                : o
            )
          );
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
            .single();

          if (error) throw error;

          setMemberOverrides(prev =>
            prev.map(o =>
              o.user_id === targetUserId && !o.id
                ? { ...o, id: data.id }
                : o
            )
          );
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
