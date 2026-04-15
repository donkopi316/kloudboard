"use client";

import { createClient } from "@/lib/supabase/client";
import type { ChannelCategory, ChatChannelWithMembers } from "@/lib/types/chat.types";
import {
  getChannelsCacheKey,
  getCachedChannels,
  setCachedChannels,
  getMessagesCacheKey,
  getCachedMessages,
  setCachedMessages,
} from "@/lib/chat/cache";
import { apiFetch } from "@/lib/api-client";
import { sortChatChannelsForSidebar } from "@/lib/chat/sort-channels-sidebar";

/**
 * Prefetch chat channels and seed the in-memory cache.
 * ChatLayout will find cached data on mount and skip its own loading.
 */
export async function prefetchChatChannels(
  projectId: string,
  userId: string,
): Promise<void> {
  const cacheKey = getChannelsCacheKey({ projectId, userId });

  // Already cached — skip
  if (getCachedChannels(cacheKey)) return;

  const supabase = createClient();

  try {
    const [channelsResult, categoriesResult, inboxResult] = await Promise.all([
      supabase
        .from("chat_channels")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: true }),
      Promise.resolve(
        supabase
          .from("channel_categories")
          .select("*")
          .eq("project_id", projectId)
          .order("position", { ascending: true }),
      ).catch(() => ({ data: [] as ChannelCategory[], error: null })),
      Promise.resolve(
        supabase
          .from("chat_inbox")
          .select("channel_id, type")
          .eq("user_id", userId)
          .eq("project_id", projectId)
          .eq("read", false),
      ).catch(() => ({ data: [] as any[], error: null })),
    ]);

    if (channelsResult.error) return;

    const baseChannels = (channelsResult.data || []).map((c: any) => ({
      ...c,
      members: c.members ?? [],
    }));

    // Enrich with channel_members
    let channelsWithMembers = baseChannels;
    const channelIds = baseChannels.map((c: any) => c.id).filter(Boolean);
    if (channelIds.length > 0) {
      try {
        const membersResult = await supabase
          .from("channel_members")
          .select("id, channel_id, user_id, last_read_at, joined_at, is_starred")
          .in("channel_id", channelIds);

        if (!membersResult.error && membersResult.data) {
          const membersByChannel = new Map<string, any[]>();
          (membersResult.data as any[]).forEach((m: any) => {
            const list = membersByChannel.get(m.channel_id) || [];
            list.push(m);
            membersByChannel.set(m.channel_id, list);
          });
          channelsWithMembers = baseChannels.map((channel: any) => ({
            ...channel,
            members: membersByChannel.get(channel.id) || [],
          }));
        }
      } catch {
        channelsWithMembers = baseChannels;
      }
    }

    // Unread counts
    const inboxData: any[] = inboxResult.data || [];
    const unreadByChannel = new Map<string, number>();
    let totalUnread = 0;
    inboxData.forEach((item: { channel_id: string }) => {
      totalUnread++;
      unreadByChannel.set(item.channel_id, (unreadByChannel.get(item.channel_id) || 0) + 1);
    });

    // Filter to user's channels only (voice channels visible to all project members)
    const userChannels = channelsWithMembers.filter(
      (channel: any) =>
        channel.type === "voice" ||
        channel.members?.some((m: any) => m.user_id === userId),
    );

    const channelsWithUnread = userChannels.map((channel: any) => ({
      ...channel,
      unread_count: unreadByChannel.get(channel.id) || 0,
    }));

    const categories: ChannelCategory[] =
      !categoriesResult.error && Array.isArray(categoriesResult.data)
        ? (categoriesResult.data as ChannelCategory[])
        : [];

    const sortedChannels = sortChatChannelsForSidebar(channelsWithUnread, categories);

    setCachedChannels(cacheKey, {
      channels: sortedChannels,
      categories,
      unreadInboxCount: totalUnread,
    });
    // Also prefetch messages for the last-active channel
    void prefetchChatMessages(projectId, sortedChannels);
  } catch {
    // Silently fail — chat will load normally
  }
}

/**
 * Prefetch messages for the last-active channel (from localStorage).
 * RoomView checks getCachedMessages on channel switch and skips its loading skeleton.
 */
async function prefetchChatMessages(
  projectId: string,
  channels: ChatChannelWithMembers[],
): Promise<void> {
  if (typeof window === "undefined") return;

  const lastChannelId = localStorage.getItem(`chatChannel_${projectId}`);
  if (!lastChannelId) return;

  // Only prefetch if the channel exists in the user's channel list
  if (!channels.some((c) => c.id === lastChannelId)) return;

  const cacheKey = getMessagesCacheKey({ projectId, channelId: lastChannelId });
  if (getCachedMessages(cacheKey)) return;

  try {
    const res = await apiFetch(
      `/api/projects/${projectId}/chat/channels/${lastChannelId}/messages?limit=100`,
    );
    if (!res.ok) return;

    const body = await res.json().catch(() => null);
    const rawMessages =
      (body && (body.messages || body.data || body.results || body.items)) || [];

    const scopedMessages = (rawMessages as any[]).filter(
      (msg) => msg && msg.channel_id === lastChannelId,
    );

    if (scopedMessages.length > 0) {
      setCachedMessages(cacheKey, scopedMessages);
    }
  } catch {
    // Silently fail
  }
}
