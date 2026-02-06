"use client";

import { useEffect, useState, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";
import { truncateMessage } from "@/lib/notifications/chat-notification-service";
import { shouldPlayInboxSound, playChatSound } from "@/lib/notifications/notification-helpers";
import { normalCall } from "@/lib/axios";
import { useActiveChatChannel } from "@/contexts/active-chat-channel-context";
import type { NotificationPreferences } from "@/lib/types/notification-preferences.types";

/**
 * Listens for chat_inbox INSERTs and shows a toast when the current user
 * receives a DM, mention, or reply. Mounted at dashboard level so toasts
 * appear regardless of which page the user is on.
 */
const VALID_INBOX_TYPES = ["dm", "mention", "thread_reply", "starred_channel", "message"] as const;
type InboxItemType = (typeof VALID_INBOX_TYPES)[number];

function toInboxItemType(type: string): InboxItemType {
  return VALID_INBOX_TYPES.includes(type as InboxItemType) ? (type as InboxItemType) : "message";
}

/** Resolve sender display name from channel_messages.user_id via project team lookup (and optional fallback). */
async function getSenderDisplayName(
  senderUserId: string,
  projectId: string | undefined
): Promise<string> {
  if (!senderUserId) return "Someone";

  if (projectId) {
    try {
      const teamRes = await normalCall.get<{
        members?: Array<{ user_id: string; full_name?: string | null; email?: string | null }>;
      }>(`/api/projects/${projectId}/team-with-names`);
      const members = teamRes.data?.members ?? [];
      const sender = members.find((m) => m.user_id === senderUserId);
      if (sender) {
        const name = sender.full_name || sender.email?.split("@")[0];
        if (name) return name;
      }
    } catch {
      // Fallback: try frontend proxy URL in case base URL is frontend origin
      try {
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "";
        if (baseUrl) {
          const { createClient } = await import("@/lib/supabase/client");
          const supabase = createClient();
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token;
          const res = await fetch(`${baseUrl.replace(/\/$/, "")}/projects/${projectId}/team-with-names`, {
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
          });
          if (res.ok) {
            const json = await res.json();
            const members = json?.members ?? [];
            const sender = members.find((m: { user_id: string }) => m.user_id === senderUserId);
            if (sender) {
              const name = sender.full_name || sender.email?.split("@")[0];
              if (name) return name;
            }
          }
        }
      } catch {
        // Ignore
      }
    }
  }

  return "Someone";
}

export function ChatInboxToastListener() {
  const { user } = useAuth();
  const supabase = createClient();
  const { activeChatChannelId } = useActiveChatChannel();
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const preferencesRef = useRef<NotificationPreferences | null>(null);
  preferencesRef.current = preferences;

  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const response = await normalCall.get("/notifications/preferences");
        if (response.status === 200 && response.data?.preferences) {
          setPreferences(response.data.preferences);
        } else {
          setPreferences(null);
        }
      } catch {
        setPreferences(null);
      }
    };
    loadPreferences();
  }, []);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;

    const channel = supabase
      .channel(`chat_inbox_toast_${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_inbox",
          filter: `user_id=eq.${userId}`,
        },
        async (payload: { new?: Record<string, unknown> }) => {
          const row = payload.new;
          if (!row) return;

          const messageId = row.message_id as string;
          const channelId = row.channel_id as string;
          const projectId = row.project_id as string;
          const type = (row.type as string) || "message";
          if (!messageId || !channelId) return;

          if (channelId === activeChatChannelId) return;

          try {
            const [msgRes, chRes] = await Promise.all([
              supabase
                .from("channel_messages")
                .select("content, user_id, attachments")
                .eq("id", messageId)
                .maybeSingle(),
              supabase
                .from("chat_channels")
                .select("name, type")
                .eq("id", channelId)
                .maybeSingle(),
            ]);

            const message = msgRes.data as { content?: string; user_id?: string; attachments?: string[] } | null;
            const channelData = chRes.data as { name?: string; type?: string } | null;
            if (!message) return;

            // Resolve sender name from channel_messages.user_id via team lookup so the toast shows who sent the message
            const senderName = await getSenderDisplayName(message.user_id ?? "", projectId);
            const channelName = channelData?.name || (channelData?.type === "dm" ? "Direct Message" : "Channel");
            const content = (message.content as string) || "";
            const hasAttachments = Array.isArray(message.attachments) && message.attachments.length > 0;

            let title: string;
            let description: string;

            if (type === "dm") {
              title = "New Direct Message";
              description = hasAttachments
                ? `${senderName} sent you an attachment`
                : `${senderName}: ${truncateMessage(content)}`;
            } else if (type === "thread_reply") {
              title = "New Reply";
              description = `${senderName} replied in #${channelName}`;
            } else if (type === "mention") {
              title = "New Mention";
              description = `${senderName} mentioned you in #${channelName}`;
            } else {
              title = "New Message";
              description = hasAttachments
                ? `${senderName} sent an attachment in #${channelName}`
                : `${senderName} in #${channelName}: ${truncateMessage(content)}`;
            }

            toast({ title, description });

            const inboxType = toInboxItemType(type);
            if (shouldPlayInboxSound(inboxType, preferencesRef.current)) {
              playChatSound(preferencesRef.current);
            }
          } catch {
            // Silently ignore
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, supabase, activeChatChannelId]);

  return null;
}
