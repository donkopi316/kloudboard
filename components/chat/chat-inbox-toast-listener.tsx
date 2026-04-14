"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { truncateMessage } from "@/lib/notifications/chat-notification-service";
import {
  shouldPlayInboxSound,
  hasAnyChatSoundEnabled,
  playChatSound,
} from "@/lib/notifications/notification-helpers";
import {
  isDocumentHidden,
  showChatBrowserNotification,
} from "@/lib/notifications/browser-notifications";
import { useActiveChatChannel } from "@/contexts/active-chat-channel-context";
import type { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { useNotificationPreferences } from "@/hooks/use-notification-preferences";
import { usePathname } from "next/navigation";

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
      const teamRes = await apiFetch(`/api/projects/${projectId}/team`);
      if (!teamRes.ok) throw new Error("Team fetch failed");
      const data = (await teamRes.json()) as {
        members?: Array<{ user_id: string; full_name?: string | null; email?: string | null }>;
      };
      const members = data?.members ?? [];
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
  const activeChatChannelIdRef = useRef<string | null>(null);
  activeChatChannelIdRef.current = activeChatChannelId;
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const preferencesRef = useRef<NotificationPreferences | null>(null);
  const { data: preferences } = useNotificationPreferences(user?.id ?? null);
  preferencesRef.current = preferences ?? null;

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

          // Skip when the user is currently viewing this channel
          if (channelId === activeChatChannelIdRef.current) return;

          // When the user is on the chat page, suppress sounds and in-app toasts
          // — they can already see the channel list updating
          const isOnChatPage = pathnameRef.current === "/chat";

          const inboxType = toInboxItemType(type);
          const cachedPrefs = preferencesRef.current;
          if (
            !isOnChatPage &&
            hasAnyChatSoundEnabled(cachedPrefs) &&
            shouldPlayInboxSound(inboxType, cachedPrefs)
          ) {
            playChatSound(cachedPrefs, { forChat: true });
          }

          const chatDesktopEnabled = cachedPrefs?.chat_desktop_enabled !== false;
          const showNative = chatDesktopEnabled && isDocumentHidden();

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

            if (!message) {
              const fallbackTitle = type === "dm" ? "New Direct Message" : "New Message";
              const fallbackDesc =
                type === "dm"
                  ? "You have a new direct message"
                  : "You have a new message in another channel";
              if (showNative) {
                showChatBrowserNotification(fallbackTitle, fallbackDesc);
              } else if (!isOnChatPage) {
                toast({ title: fallbackTitle, description: fallbackDesc });
              }
              return;
            }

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

            if (showNative) {
              showChatBrowserNotification(title, description);
            } else if (!isOnChatPage) {
              toast({ title, description });
            }
          } catch {
            const fallbackTitle = type === "dm" ? "New Direct Message" : "New Message";
            const fallbackDesc =
              type === "dm"
                ? "You have a new direct message"
                : "You have a new message in another channel";
            if (showNative) {
              showChatBrowserNotification(fallbackTitle, fallbackDesc);
            } else if (!isOnChatPage) {
              toast({ title: fallbackTitle, description: fallbackDesc });
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, supabase]);

  return null;
}
