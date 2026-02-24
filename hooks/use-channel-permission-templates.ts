import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  ChannelPermissionTemplate,
  ChannelMemberPermissions,
} from "@/lib/permissions/chat-channel-permissions";

interface UseChannelPermissionTemplatesResult {
  templates: ChannelPermissionTemplate[];
  loading: boolean;
  createTemplate: (name: string, permissions: ChannelMemberPermissions, createdBy: string) => Promise<void>;
  deleteTemplate: (templateId: string) => Promise<void>;
  applyToMembers: (
    channelId: string,
    permissions: ChannelMemberPermissions,
    memberUserIds: string[]
  ) => Promise<void>;
  applyAsDefaults: (channelId: string, permissions: ChannelMemberPermissions) => Promise<void>;
  refetch: () => void;
}

export function useChannelPermissionTemplates(
  projectId: string
): UseChannelPermissionTemplatesResult {
  const [templates, setTemplates] = useState<ChannelPermissionTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  const fetchTemplates = useCallback(async () => {
    if (!projectId) {
      setTemplates([]);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("channel_permission_templates")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false });

      if (error) {
        if (error.code === "42P01" || error.message?.includes("does not exist")) {
          setTemplates([]);
          return;
        }
        console.error("Error fetching permission templates:", error);
        setTemplates([]);
        return;
      }

      setTemplates(
        (data || []).map((row: any) => ({
          id: row.id,
          project_id: row.project_id,
          name: row.name,
          permissions: row.permissions || {},
          created_by: row.created_by,
          created_at: row.created_at,
        }))
      );
    } catch (err) {
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  }, [projectId, supabase]);

  useEffect(() => {
    fetchTemplates();
  }, [projectId]);

  const createTemplate = useCallback(
    async (name: string, permissions: ChannelMemberPermissions, createdBy: string) => {
      if (!projectId) return;

      try {
        const { data, error } = await supabase
          .from("channel_permission_templates")
          .insert({
            project_id: projectId,
            name,
            permissions,
            created_by: createdBy,
          })
          .select("*")
          .single();

        if (error) throw error;

        setTemplates(prev => [
          {
            id: data.id,
            project_id: data.project_id,
            name: data.name,
            permissions: data.permissions || {},
            created_by: data.created_by,
            created_at: data.created_at,
          },
          ...prev,
        ]);
      } catch (err) {
        console.error("Error creating permission template:", err);
        throw err;
      }
    },
    [projectId, supabase]
  );

  const deleteTemplate = useCallback(
    async (templateId: string) => {
      const previous = templates;

      // Optimistic
      setTemplates(prev => prev.filter(t => t.id !== templateId));

      try {
        const { error } = await supabase
          .from("channel_permission_templates")
          .delete()
          .eq("id", templateId);

        if (error) throw error;
      } catch (err) {
        console.error("Error deleting permission template:", err);
        setTemplates(previous);
        throw err;
      }
    },
    [templates, supabase]
  );

  const applyToMembers = useCallback(
    async (
      channelId: string,
      permissions: ChannelMemberPermissions,
      memberUserIds: string[]
    ) => {
      try {
        // Upsert permissions for each member
        const rows = memberUserIds.map(uid => ({
          channel_id: channelId,
          user_id: uid,
          permissions,
        }));

        const { error } = await supabase
          .from("channel_member_permissions")
          .upsert(rows, { onConflict: "channel_id,user_id" });

        if (error) throw error;
      } catch (err) {
        console.error("Error applying template to members:", err);
        throw err;
      }
    },
    [supabase]
  );

  const applyAsDefaults = useCallback(
    async (channelId: string, permissions: ChannelMemberPermissions) => {
      try {
        const { error } = await supabase
          .from("chat_channels")
          .update({ default_permissions: permissions })
          .eq("id", channelId);

        if (error) throw error;
      } catch (err) {
        console.error("Error applying template as defaults:", err);
        throw err;
      }
    },
    [supabase]
  );

  return {
    templates,
    loading,
    createTemplate,
    deleteTemplate,
    applyToMembers,
    applyAsDefaults,
    refetch: fetchTemplates,
  };
}
