"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  ChannelCategory,
  ChatChannelWithMembers,
  ChannelMessageWithUser,
} from "@/lib/types/chat.types";
import { sortChatChannelsForSidebar } from "@/lib/chat/sort-channels-sidebar";
import {
  RoomSidebar,
  type ChannelSidebarReorderItem,
} from "./room-sidebar";
import { RoomView } from "./room-view";
import { CreateChannelModal } from "./create-channel-modal";
import { StartDMModal } from "./start-dm-modal";
import { InboxView } from "./inbox-view";
import { ChatSkeleton } from "./chat-skeleton";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import { usePresenceContext } from "@/contexts/presence-context";
import {
  getChannelsCacheKey,
  getCachedChannels,
  setCachedChannels,
} from "@/lib/chat/cache";
import { useActiveChatChannel } from "@/contexts/active-chat-channel-context";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { MessageSquare, Menu } from "lucide-react";
import { useSidebar } from "@/contexts/sidebar-context";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  is_owner?: boolean;
  full_name?: string;
}

interface ChatLayoutProps {
  projectId: string;
  userId: string;
  isOwner: boolean;
  teamMembers: TeamMember[];
  can?: (permission: string) => boolean;
  channelPermissions?: Record<string, Record<string, boolean>>;
  dmAccessMode?: "none" | "all" | "specific";
  dmAllowedMemberIds?: string[];
}

export function ChatLayout({
  projectId,
  userId,
  isOwner,
  teamMembers,
  can = () => true,
  channelPermissions,
  dmAccessMode = "all",
  dmAllowedMemberIds = [],
}: ChatLayoutProps) {
  const initialCache = useMemo(
    () => getCachedChannels(getChannelsCacheKey({ projectId, userId })),
    // Only on mount — don't re-read cache when deps change mid-session
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [channels, setChannels] = useState<ChatChannelWithMembers[]>(
    () => initialCache?.channels ?? [],
  );
  const [channelCategories, setChannelCategories] = useState<ChannelCategory[]>(
    () => initialCache?.categories ?? [],
  );
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(`chatChannel_${projectId}`) || null;
    }
    return null;
  });
  const [loading, setLoading] = useState(() => !initialCache);
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [startDMOpen, setStartDMOpen] = useState(false);
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [jumpToMessage, setJumpToMessage] = useState<{
    messageId: string;
    token: number;
  } | null>(null);
  const jumpTokenRef = useRef(0);

  const { isOnline, getUserPresence } = usePresenceContext();
  const { setActiveChatChannelId } = useActiveChatChannel();
  const [unreadInboxCount, setUnreadInboxCount] = useState(
    () => initialCache?.unreadInboxCount ?? 0,
  );
  const { toast } = useToast();
  const { setMobileOpen: setDashboardSidebarOpen } = useSidebar();
  const supabase = createClient();
  const selectedChannelIdRef = useRef(selectedChannelId);
  selectedChannelIdRef.current = selectedChannelId;
  const loadChannelsInFlightRef = useRef(false);
  const loadChannelsRefreshNeededRef = useRef(false);
  const loadChannelsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Dev-only perf instrumentation: measure time until the channel list is ready.
  const channelsPerfStartRef = useRef<number | null>(null);
  const channelsPerfLoggedRef = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    if (typeof performance === "undefined" || typeof performance.now !== "function") return;
    channelsPerfStartRef.current = performance.now();
    channelsPerfLoggedRef.current = false;
  }, [projectId, userId]);

  const loadChannels = useCallback(async () => {
    if (loadChannelsInFlightRef.current) {
      loadChannelsRefreshNeededRef.current = true;
      return;
    }
    loadChannelsInFlightRef.current = true;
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
            .order("position", { ascending: true })
        ).catch(() => ({ data: [] as ChannelCategory[], error: null })),
        Promise.resolve(
          supabase
            .from("chat_inbox")
            .select("channel_id, type")
            .eq("user_id", userId)
            .eq("project_id", projectId)
            .eq("read", false)
        ).catch(() => ({ data: [] as any[], error: null })),
      ]);

      const baseChannels = (channelsResult.data || []).map((c: any) => ({
        ...c,
        members: c.members ?? [],
      }));
      if (channelsResult.error) throw channelsResult.error;

      // Enrich channels with members from channel_members (if table exists).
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
          // channel_members table may not exist yet; fall back to channels without members
          channelsWithMembers = baseChannels;
        }
      }

      // Use inbox data from parallel query
      const inboxData: any[] = inboxResult.data || [];

      const unreadByChannel = new Map<string, number>();
      let totalUnread = 0;
      inboxData.forEach((item: { channel_id: string; type: string }) => {
        totalUnread++;
        const count = unreadByChannel.get(item.channel_id) || 0;
        unreadByChannel.set(item.channel_id, count + 1);
      });
      setUnreadInboxCount(totalUnread);

      // Filter channels to only show ones where the current user is a member
      // This prevents showing DMs between other users
      // Voice channels are visible to all project members (like Discord)
      const userChannels = (channelsWithMembers || []).filter((channel) => {
        return channel.type === "voice" || channel.members?.some((m: any) => m.user_id === userId);
      });

      const channelsWithUnread = userChannels.map((channel) => ({
        ...channel,
        unread_count: unreadByChannel.get(channel.id) || 0,
      }));

      const categories: ChannelCategory[] =
        !categoriesResult.error && Array.isArray(categoriesResult.data)
          ? (categoriesResult.data as ChannelCategory[])
          : [];

      const sortedChannels = sortChatChannelsForSidebar(
        channelsWithUnread,
        categories,
      );

      const cacheKey = getChannelsCacheKey({ projectId, userId });
      setCachedChannels(cacheKey, {
        channels: sortedChannels,
        categories,
        unreadInboxCount: totalUnread,
      });

      setChannelCategories(categories);
      setChannels(sortedChannels);

      if (!selectedChannelIdRef.current && sortedChannels.length > 0) {
        setSelectedChannelId(sortedChannels[0].id);
      }
    } catch (error) {
      console.error("Error loading channels:", error);
      toast({
        title: "Error",
        description: "Failed to load channels",
        variant: "destructive",
      });
    } finally {
      loadChannelsInFlightRef.current = false;
      setLoading(false);

      if (
        process.env.NODE_ENV === "development" &&
        !channelsPerfLoggedRef.current &&
        channelsPerfStartRef.current != null &&
        typeof performance !== "undefined"
      ) {
        const durationMs = performance.now() - channelsPerfStartRef.current;
        // eslint-disable-next-line no-console
        console.log("[Perf] Chat channels first ready:", `${Math.round(durationMs)}ms`);
        channelsPerfLoggedRef.current = true;
        channelsPerfStartRef.current = null;
      }

      if (loadChannelsRefreshNeededRef.current) {
        loadChannelsRefreshNeededRef.current = false;
        queueMicrotask(() => loadChannels());
      }
    }
  }, [projectId, userId, supabase, toast]);

  const applySidebarReorderOptimistic = useCallback(
    (items: ChannelSidebarReorderItem[]) => {
      if (items.length === 0) return;
      const byId = new Map(items.map((i) => [i.channel_id, i]));
      setChannels((prev) => {
        const updated = prev.map((ch) => {
          const u = byId.get(ch.id);
          if (!u) return ch;
          return {
            ...ch,
            category_id: u.category_id,
            sidebar_position: u.sidebar_position,
          };
        });
        return sortChatChannelsForSidebar(updated, channelCategories);
      });
      const cacheKey = getChannelsCacheKey({ projectId, userId });
      const cached = getCachedChannels(cacheKey);
      if (cached) {
        const nextChannels = sortChatChannelsForSidebar(
          cached.channels.map((ch) => {
            const u = byId.get(ch.id);
            if (!u) return ch;
            return {
              ...ch,
              category_id: u.category_id,
              sidebar_position: u.sidebar_position,
            };
          }),
          channelCategories.length > 0 ? channelCategories : cached.categories
        );
        setCachedChannels(cacheKey, {
          channels: nextChannels,
          categories:
            channelCategories.length > 0 ? channelCategories : cached.categories,
          unreadInboxCount: cached.unreadInboxCount,
        });
      }
    },
    [channelCategories, projectId, userId]
  );

  useEffect(() => {
    const cacheKey = getChannelsCacheKey({ projectId, userId });
    const cached = getCachedChannels(cacheKey);
    if (cached) {
      setChannels(cached.channels);
      setChannelCategories(cached.categories ?? []);
      setUnreadInboxCount(cached.unreadInboxCount);
      setLoading(false);
    }
    loadChannels();
  }, [loadChannels, projectId, userId]);

  useEffect(() => {
    if (selectedChannelId) {
      localStorage.setItem(`chatChannel_${projectId}`, selectedChannelId);
    }
  }, [selectedChannelId, projectId]);

  // Mark the active channel's inbox items as read.
  const markChannelRead = useCallback(
    async (channelId: string) => {
      if (!channelId || !projectId || !userId) return;
      try {
        const supabaseClient = createClient();
        const { data: items } = await supabaseClient
          .from("chat_inbox")
          .select("id")
          .eq("user_id", userId)
          .eq("project_id", projectId)
          .eq("channel_id", channelId)
          .eq("read", false);

        if (!items || items.length === 0) {
          // Even with no inbox rows, ensure the local unread badge is clear.
          setChannels((prev) =>
            prev.map((ch) =>
              ch.id === channelId && ch.unread_count
                ? { ...ch, unread_count: 0 }
                : ch
            )
          );
          return;
        }

        const itemIds = items.map((i: any) => i.id);

        // Optimistically clear the unread count for this channel
        setChannels((prev) =>
          prev.map((ch) =>
            ch.id === channelId ? { ...ch, unread_count: 0 } : ch
          )
        );

        await apiFetch(`/api/projects/${projectId}/chat/inbox/mark-read-bulk`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_ids: itemIds }),
        });
      } catch {
        // best-effort
      }
    },
    [projectId, userId]
  );

  // Mark inbox items as read when opening a channel
  useEffect(() => {
    if (!selectedChannelId) return;
    markChannelRead(selectedChannelId);
  }, [selectedChannelId, markChannelRead]);

  // Mark the active channel as read whenever the tab regains focus.
  // Without this, notifications received while the tab was hidden stay
  // marked unread until the user clicks around or refreshes.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (!selectedChannelId) return;
      markChannelRead(selectedChannelId);
    };
    const onFocus = () => {
      if (!selectedChannelId) return;
      markChannelRead(selectedChannelId);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
    };
  }, [selectedChannelId, markChannelRead]);

  useEffect(() => {
    setActiveChatChannelId(selectedChannelId);
    return () => setActiveChatChannelId(null);
  }, [selectedChannelId, setActiveChatChannelId]);

  useEffect(() => {
    const debouncedLoadChannels = () => {
      if (loadChannelsDebounceRef.current) clearTimeout(loadChannelsDebounceRef.current);
      loadChannelsDebounceRef.current = setTimeout(() => {
        loadChannelsDebounceRef.current = null;
        loadChannels();
      }, 600);
    };

    const channelSubscription = supabase
      .channel(`rocketchat_channels_${projectId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_channels",
          filter: `project_id=eq.${projectId}`,
        },
        debouncedLoadChannels
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_inbox",
          filter: `user_id=eq.${userId}`,
        },
        debouncedLoadChannels
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "channel_categories",
          filter: `project_id=eq.${projectId}`,
        },
        debouncedLoadChannels
      )
      .subscribe();

    return () => {
      if (loadChannelsDebounceRef.current) clearTimeout(loadChannelsDebounceRef.current);
      loadChannelsDebounceRef.current = null;
      channelSubscription.unsubscribe();
    };
  }, [projectId, userId, loadChannels, supabase]);

  const handleChannelSelect = (channelId: string, messageId?: string) => {
    // Voice channels are handled by the VoiceChannelProvider — don't
    // switch the text channel view when joining a voice channel.
    const ch = channels.find((c) => c.id === channelId);
    if (ch?.type === "voice") return;

    setSelectedChannelId(channelId);
    setActiveChatChannelId(channelId);
    setIsInboxOpen(false);
    if (messageId) {
      jumpTokenRef.current += 1;
      setJumpToMessage({ messageId, token: jumpTokenRef.current });
    } else {
      setJumpToMessage(null);
    }
  };

  const handleOpenInbox = () => {
    setIsInboxOpen(true);
    setSelectedChannelId(null);
    setActiveChatChannelId(null);
  };

  const handleInboxMessageOpen = (channelId: string, messageId: string) => {
    setSelectedChannelId(channelId);
    setActiveChatChannelId(channelId);
    setIsInboxOpen(false);
    jumpTokenRef.current += 1;
    setJumpToMessage({ messageId, token: jumpTokenRef.current });
  };

  const handleChannelCreated = () => {
    loadChannels();
  };

  const selectedChannel = channels.find(c => c.id === selectedChannelId) || null;

  const handleJumpHandled = useCallback(() => {
    setJumpToMessage(null);
  }, []);

  const handleMobileChannelSelect = (channelId: string, messageId?: string) => {
    handleChannelSelect(channelId, messageId);
    setMobileMenuOpen(false);
  };

  const handleMobileInboxOpen = () => {
    handleOpenInbox();
    setMobileMenuOpen(false);
  };

  const handleCreateDM = useCallback(async (targetUserId: string) => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/chat/dms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: targetUserId }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to start DM");
      }

      const data = await response.json();
      await loadChannels();
      setSelectedChannelId(data.channel.id);
      setIsInboxOpen(false);
    } catch (error: any) {
      console.error("Error creating DM:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to start conversation",
        variant: "destructive",
      });
    }
  }, [projectId, loadChannels, toast]);

  if (!projectId || !userId) {
    return (
      <div className="flex h-full min-h-0 w-full bg-white overflow-hidden items-center justify-center">
        <div className="text-center text-muted-foreground">
          <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>Loading chat...</p>
        </div>
      </div>
    );
  }

  // Prevent the "Welcome to Chat" empty-state flash by rendering a skeleton
  // until channels have been loaded (selectedChannel can be null briefly).
  if (loading) {
    return <ChatSkeleton />;
  }

  return (
    <div className="flex h-full min-h-0 w-full bg-white overflow-hidden">
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="p-0 w-72 border-r-0 [&>button:first-child]:hidden">
          <VisuallyHidden>
            <SheetTitle>Chat Navigation</SheetTitle>
          </VisuallyHidden>
        <RoomSidebar
          projectId={projectId}
          channels={channels}
          channelCategories={channelCategories}
          isOwner={isOwner}
          onChannelsRefresh={loadChannels}
          onSidebarReorderOptimistic={applySidebarReorderOptimistic}
          selectedChannelId={selectedChannelId}
          onChannelSelect={handleMobileChannelSelect}
          onCreateChannel={() => { setCreateChannelOpen(true); setMobileMenuOpen(false); }}
          onStartDM={() => { setStartDMOpen(true); setMobileMenuOpen(false); }}
          onCreateDM={handleCreateDM}
          onOpenInbox={handleMobileInboxOpen}
          userId={userId}
          teamMembers={teamMembers}
          loading={loading}
          unreadInboxCount={unreadInboxCount}
          isInboxOpen={isInboxOpen}
          isOnline={isOnline}
          getUserPresence={getUserPresence}
          can={can}
          channelPermissions={channelPermissions}
          dmAccessMode={dmAccessMode}
          dmAllowedMemberIds={dmAllowedMemberIds}
        />
        </SheetContent>
      </Sheet>

      <div className="hidden lg:block">
        <RoomSidebar
          projectId={projectId}
          channels={channels}
          channelCategories={channelCategories}
          isOwner={isOwner}
          onChannelsRefresh={loadChannels}
          onSidebarReorderOptimistic={applySidebarReorderOptimistic}
          selectedChannelId={selectedChannelId}
          onChannelSelect={handleChannelSelect}
          onCreateChannel={() => setCreateChannelOpen(true)}
          onStartDM={() => setStartDMOpen(true)}
          onCreateDM={handleCreateDM}
          onOpenInbox={handleOpenInbox}
          userId={userId}
          teamMembers={teamMembers}
          loading={loading}
          unreadInboxCount={unreadInboxCount}
          isInboxOpen={isInboxOpen}
          isOnline={isOnline}
          getUserPresence={getUserPresence}
          can={can}
          channelPermissions={channelPermissions}
          dmAccessMode={dmAccessMode}
          dmAllowedMemberIds={dmAllowedMemberIds}
        />
      </div>

      {isInboxOpen ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <InboxView
            projectId={projectId}
            userId={userId}
            teamMembers={teamMembers.map((m) => ({
              user_id: m.user_id,
              full_name: m.full_name || undefined,
              email: m.email,
            }))}
            onOpenMessage={handleInboxMessageOpen}
            onInboxRead={loadChannels}
          />
        </div>
      ) : (
        <RoomView
          channel={selectedChannel}
          projectId={projectId}
          userId={userId}
          isOwner={isOwner}
          teamMembers={teamMembers}
          isOnline={isOnline}
          getUserPresence={getUserPresence}
          onChannelUpdated={loadChannels}
          can={can}
          channelPermissions={channelPermissions}
          jumpToMessage={jumpToMessage}
          onJumpHandled={handleJumpHandled}
          onCreateDM={handleCreateDM}
          onCreateChannel={() => setCreateChannelOpen(true)}
          mobileMenuTrigger={
            <>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 -ml-1 text-gray-600 hover:text-gray-900"
                onClick={() => setDashboardSidebarOpen(true)}
                aria-label="Open dashboard menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-gray-600 hover:text-gray-900"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Channels"
              >
                <MessageSquare className="h-5 w-5" />
              </Button>
            </>
          }
        />
      )}

      <CreateChannelModal
        open={createChannelOpen}
        onOpenChange={setCreateChannelOpen}
        projectId={projectId}
        currentUserId={userId}
        teamMembers={teamMembers}
        onSuccess={handleChannelCreated}
      />

      <StartDMModal
        open={startDMOpen}
        onOpenChange={setStartDMOpen}
        projectId={projectId}
        currentUserId={userId}
        teamMembers={teamMembers}
        onSuccess={(channelId) => {
          handleChannelCreated();
          setSelectedChannelId(channelId);
          setActiveChatChannelId(channelId);
        }}
      />
    </div>
  );
}
