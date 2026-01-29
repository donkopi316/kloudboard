"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { ChatChannelWithMembers, ChannelMessageWithUser } from "@/lib/types/chat.types";
import { RoomSidebar } from "./room-sidebar";
import { RoomView } from "./room-view";
import { CreateChannelModal } from "./create-channel-modal";
import { StartDMModal } from "./start-dm-modal";
import { InboxView } from "./inbox-view";
import { useToast } from "@/hooks/use-toast";
import { usePresenceContext } from "@/app/dashboard/layout";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { Menu, MessageSquare } from "lucide-react";
import { showChatToast, detectMention } from "@/lib/notifications/chat-notification-service";
import { playChatSound } from "@/lib/notifications/notification-helpers";
import { NotificationPreferences } from "@/lib/types/notification-preferences.types";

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
}

export function ChatLayout({
  projectId,
  userId,
  isOwner,
  teamMembers,
}: ChatLayoutProps) {
  const [channels, setChannels] = useState<ChatChannelWithMembers[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(`chatChannel_${projectId}`) || null;
    }
    return null;
  });
  const [loading, setLoading] = useState(true);
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [startDMOpen, setStartDMOpen] = useState(false);
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { isOnline } = usePresenceContext();
  const { can } = useProjectPermissions(projectId);
  const canCreateChannel = can("chat_create_channels");
  const [unreadInboxCount, setUnreadInboxCount] = useState(0);
  const [unreadThreadsCount, setUnreadThreadsCount] = useState(0);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences | null>(null);
  const { toast } = useToast();
  const supabase = createClient();
  const loadingRef = useRef(false);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const unreadRefreshTimerRef = useRef<NodeJS.Timeout | null>(null);
  const notificationPreferencesRef = useRef<NotificationPreferences | null>(null);
  const previousUnreadCountRef = useRef<number | null>(null);
  const selectedChannelIdRef = useRef<string | null>(selectedChannelId);

  // Keep refs in sync with state
  useEffect(() => {
    notificationPreferencesRef.current = notificationPreferences;
  }, [notificationPreferences]);
  useEffect(() => {
    selectedChannelIdRef.current = selectedChannelId;
  }, [selectedChannelId]);

  const loadChannels = useCallback(async () => {
    if (loadingRef.current) {
      console.log('[loadChannels] Already loading, skipping...');
      return;
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;

      const rawBase =
        process.env.NEXT_PUBLIC_BACKEND_URL ||
        process.env.NEXT_PUBLIC_BASE_URL ||
        "http://localhost:5000";
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
      const apiUrl = `${base}/api/projects/${projectId}/chat/channels`;

      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }

      loadingRef.current = true;

      const inboxUrl = `${base}/api/projects/${projectId}/chat/inbox?status=unread&minimal=1`;
      const [channelsResponse, inboxResponse] = await Promise.all([
        fetch(apiUrl, { headers }),
        fetch(inboxUrl, { headers }),
      ]);

      if (!channelsResponse.ok) {
        const errorText = await channelsResponse.text().catch(() => "");
        console.error('[loadChannels] Backend error:', channelsResponse.status, errorText);
        throw new Error(`Failed to load channels: ${channelsResponse.status} ${channelsResponse.statusText}`);
      }

      const result = await channelsResponse.json();
      const channelsData = result.channels || [];

      let inboxItems: { channel_id: string; type: string }[] = [];
      if (inboxResponse.ok) {
        try {
          const inboxResult = await inboxResponse.json();
          inboxItems = inboxResult.items ?? inboxResult.inbox ?? [];
        } catch {
          inboxItems = [];
        }
      }

      const channelIds = (channelsData as { id: string }[]).map((c) => c.id);
      const favoriteSet = new Set<string>();
      if (typeof window !== 'undefined') {
        try {
          const FAVORITES_KEY = `favorite_channels_${projectId}_${userId}`;
          const raw = window.localStorage.getItem(FAVORITES_KEY);
          const parsed = raw ? JSON.parse(raw) : [];
          const ids: string[] = Array.isArray(parsed) ? parsed : [];
          ids.forEach((id) => favoriteSet.add(id));
        } catch {
          // Ignore localStorage errors
        }
      }
      const starredByChannel = new Map<string, boolean>();
      if (channelIds.length > 0 && userId) {
        try {
          const { data: starredData } = await supabase
            .from("channel_members")
            .select("channel_id, is_starred")
            .eq("user_id", userId)
            .in("channel_id", channelIds);
          (starredData || []).forEach((row: { channel_id: string; is_starred?: boolean }) => {
            starredByChannel.set(row.channel_id, !!row.is_starred);
          });
        } catch {
          // is_starred column may not exist in some environments
        }
      }

      const unreadByChannel = new Map<string, number>();
      let totalUnread = 0;
      let threadsUnread = 0;
      inboxItems.forEach((item: { channel_id: string; type: string }) => {
        totalUnread++;
        if (item.type === "thread_reply") threadsUnread++;
        const count = unreadByChannel.get(item.channel_id) || 0;
        unreadByChannel.set(item.channel_id, count + 1);
      });
      console.log("Unread messages:", totalUnread, "(exact count)");
      if (previousUnreadCountRef.current != null && totalUnread > previousUnreadCountRef.current) {
        playChatSound(notificationPreferencesRef.current);
      }
      previousUnreadCountRef.current = totalUnread;
      setUnreadInboxCount(totalUnread);
      setUnreadThreadsCount(threadsUnread);

      const channelsWithUnread = channelsData.map((channel: any) => {
        const members = (channel.members || []).map((m: any) =>
          m.user_id === userId && starredByChannel.has(channel.id)
            ? { ...m, is_starred: starredByChannel.get(channel.id) }
            : m
        );
        return {
          ...channel,
          members,
          unread_count: unreadByChannel.get(channel.id) || 0,
        };
      });

      setChannels((prev) =>
        channelsWithUnread.map((ch: any) => {
          const prevCh = prev.find((p) => p.id === ch.id);
          const prevStarred =
            prevCh?.members?.find((m: any) => m.user_id === userId)?.is_starred === true;
          const newStarred =
            (ch.members || []).find((m: any) => m.user_id === userId)?.is_starred === true;
          const isStarred = newStarred || prevStarred || favoriteSet.has(ch.id);
          const members = (ch.members || []).map((m: any) =>
            m.user_id === userId ? { ...m, is_starred: isStarred } : m
          );
          const hasCurrentUser = members.some((m: any) => m.user_id === userId);
          const finalMembers = hasCurrentUser
            ? members
            : [...members, { user_id: userId, is_starred: isStarred }];
          return { ...ch, members: finalMembers };
        })
      );

      if (!selectedChannelId && channelsWithUnread.length > 0) {
        setSelectedChannelId(channelsWithUnread[0].id);
      }
    } catch (error) {
      console.error("Error loading channels:", error);
      toast({
        title: "Error",
        description: "Failed to load channels",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  }, [projectId, userId, selectedChannelId, supabase, toast]);

  const debouncedLoadChannels = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      loadChannels();
    }, 500); // 500ms debounce
  }, [loadChannels]);

  const refreshUnreadOnly = useCallback(async () => {
    if (!userId || !projectId) return;
    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;
      const rawBase =
        process.env.NEXT_PUBLIC_BACKEND_URL ||
        process.env.NEXT_PUBLIC_BASE_URL ||
        "http://localhost:5000";
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
      const inboxUrl = `${base}/api/projects/${projectId}/chat/inbox?status=unread&minimal=1`;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

      const res = await fetch(inboxUrl, { headers });
      let inboxItems: { channel_id: string; type: string }[] = [];
      if (res.ok) {
        try {
          const data = await res.json();
          inboxItems = data.items ?? data.inbox ?? [];
        } catch {
          inboxItems = [];
        }
      }

      const unreadByChannel = new Map<string, number>();
      let totalUnread = 0;
      let threadsUnread = 0;
      inboxItems.forEach((item: { channel_id: string; type: string }) => {
        totalUnread++;
        if (item.type === "thread_reply") threadsUnread++;
        const count = unreadByChannel.get(item.channel_id) || 0;
        unreadByChannel.set(item.channel_id, count + 1);
      });

      console.log("Unread messages:", totalUnread, "(exact count)");
      if (previousUnreadCountRef.current != null && totalUnread > previousUnreadCountRef.current) {
        playChatSound(notificationPreferencesRef.current);
      }
      previousUnreadCountRef.current = totalUnread;
      setUnreadInboxCount(totalUnread);
      setUnreadThreadsCount(threadsUnread);
      setChannels((prev) =>
        prev.map((ch) => ({
          ...ch,
          unread_count: unreadByChannel.get(ch.id) ?? 0,
        }))
      );
    } catch (e) {
      // Non-critical; silently ignore
    }
  }, [projectId, userId, supabase]);

  const debouncedRefreshUnread = useCallback(() => {
    if (unreadRefreshTimerRef.current) clearTimeout(unreadRefreshTimerRef.current);
    unreadRefreshTimerRef.current = setTimeout(() => {
      unreadRefreshTimerRef.current = null;
      refreshUnreadOnly();
    }, 0);
  }, [refreshUnreadOnly]);

  const handleChannelStarred = useCallback((channelId: string, isStarred: boolean) => {
    setChannels((prev) =>
      prev.map((ch) => {
        if (ch.id !== channelId) return ch;
        const members = ch.members || [];
        const hasCurrentUser = members.some((m: any) => m.user_id === userId);
        const newMembers = hasCurrentUser
          ? members.map((m: any) =>
            m.user_id === userId ? { ...m, is_starred: isStarred } : m
          )
          : [...members, { user_id: userId, is_starred: isStarred }];
        return { ...ch, members: newMembers };
      })
    );
  }, [userId]);

  // Load notification preferences
  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const { data, error } = await supabase
          .from("notification_preferences")
          .select("*")
          .eq("user_id", userId)
          .single();

        if (!error && data) {
          setNotificationPreferences(data as NotificationPreferences);
        }
      } catch (error) {
        console.error("Error loading notification preferences:", error);
      }
    };
    loadPreferences();
  }, [userId, supabase]);

  useEffect(() => {
    loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    if (selectedChannelId) {
      localStorage.setItem(`chatChannel_${projectId}`, selectedChannelId);
    }
  }, [selectedChannelId, projectId]);

  useEffect(() => {
    const channelSubscription = supabase
      .channel(`rocketchat_channels_${projectId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_channels",
          filter: `project_id=eq.${projectId}`,
        },
        async (payload) => {
          console.log('[Chat] New channel created:', payload);
          const newChannel = payload.new as any;

          // Check if current user is a member of this channel
          try {
            const { data: memberData } = await supabase
              .from("channel_members")
              .select("id")
              .eq("channel_id", newChannel.id)
              .eq("user_id", userId)
              .single();

            // Only show toast if user is a member and didn't create the channel
            if (memberData && newChannel.created_by !== userId) {
              toast({
                title: "New Channel",
                description: `You've been added to #${newChannel.name || 'Untitled Channel'}`,
                priority: 'medium' as const,
              });
            }
          } catch (error) {
            // Silently handle - user might not be a member
          }

          debouncedLoadChannels();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "chat_channels",
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          console.log('[Chat] Channel updated, reloading channels...');
          debouncedLoadChannels();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "chat_channels",
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          console.log('[Chat] Channel deleted, reloading channels...');
          debouncedLoadChannels();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "channel_members",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          console.log('[Chat] Channel member change detected:', payload);
          debouncedLoadChannels();
        }
      )
      .subscribe();

    return () => {
      channelSubscription.unsubscribe();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [projectId, userId, debouncedLoadChannels, supabase, toast]);

  useEffect(() => {
    if (!projectId || !userId) return;

    const inboxChannel = supabase
      .channel(`chat_inbox_unread_${projectId}_${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_inbox",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as { project_id?: string; read?: boolean };
          if (row.project_id === projectId && !row.read) debouncedRefreshUnread();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "chat_inbox",
          filter: `user_id=eq.${userId}`,
        },
        () => debouncedRefreshUnread()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(inboxChannel);
      if (unreadRefreshTimerRef.current) {
        clearTimeout(unreadRefreshTimerRef.current);
        unreadRefreshTimerRef.current = null;
      }
    };
  }, [projectId, userId, supabase, debouncedRefreshUnread]);

  const handleChannelSelect = useCallback(
    async (channelId: string) => {
      console.log('[ChatLayout] Selecting channel:', channelId);
      setSelectedChannelId(channelId);
      setIsInboxOpen(false);

      // Clear channel badge immediately (optimistic) so it disappears as soon as user opens the channel
      setChannels((prev) =>
        prev.map((ch) => (ch.id === channelId ? { ...ch, unread_count: 0 } : ch))
      );

      // Mark chat_inbox for this channel as read so DB and other tabs stay in sync
      try {
        const session = await supabase.auth.getSession();
        const accessToken = session.data.session?.access_token;
        if (accessToken) {
          await fetch(`/api/projects/${projectId}/chat/inbox/mark-channel-read`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
            body: JSON.stringify({ channel_id: channelId }),
          });
        }
      } catch {
        // Non-critical; optimistic UI already applied
      }
      // Refresh unread counts immediately so totals and Catch-up stay correct
      refreshUnreadOnly();
    },
    [projectId, supabase, refreshUnreadOnly]
  );

  const handleStartDMWithMember = useCallback(async (targetUserId: string) => {
    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }
      const response = await fetch(`/api/projects/${projectId}/chat/dms`, {
        method: "POST",
        headers,
        body: JSON.stringify({ user_id: targetUserId }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || err.message || "Failed to start DM");
      }
      const data = await response.json();
      const channelId = data?.channel?.id;
      if (channelId) {
        setSelectedChannelId(channelId);
        setIsInboxOpen(false);
        loadChannels();
      }
    } catch (error: unknown) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to start direct message",
        variant: "destructive",
      });
    }
  }, [projectId, supabase, loadChannels, toast]);

  const handleOpenInbox = () => {
    setIsInboxOpen(true);
    setSelectedChannelId(null);
  };

  const handleInboxMessageOpen = (channelId: string, messageId: string) => {
    setSelectedChannelId(channelId);
    setIsInboxOpen(false);
  };

  const handleChannelCreated = () => {
    loadChannels();
  };

  const selectedChannel = channels.find(c => c.id === selectedChannelId) || null;

  // useEffect(() => {
  //   if (selectedChannelId) {
  //     console.log('[ChatLayout] Selected channel state:', {
  //       selectedChannelId,
  //       found: !!selectedChannel,
  //       channelName: selectedChannel?.name,
  //       totalChannels: channels.length,
  //     });
  //   }
  // }, [selectedChannelId, selectedChannel, channels]);

  const handleMobileChannelSelect = (channelId: string) => {
    handleChannelSelect(channelId);
    setMobileMenuOpen(false);
  };

  const handleMobileInboxOpen = () => {
    handleOpenInbox();
    setMobileMenuOpen(false);
  };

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

  return (
    <div className="flex h-full min-h-0 w-full bg-white overflow-hidden">
      <div className="md:hidden absolute top-3 left-16 z-50">
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 bg-white shadow-sm gap-1.5 px-3">
              <MessageSquare className="h-4 w-4" />
              <span className="text-sm">Channels</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 w-72">
            <VisuallyHidden>
              <SheetTitle>Chat Navigation</SheetTitle>
            </VisuallyHidden>
            <RoomSidebar
              channels={channels}
              selectedChannelId={selectedChannelId}
              onChannelSelect={handleMobileChannelSelect}
              onCreateChannel={() => { setCreateChannelOpen(true); setMobileMenuOpen(false); }}
              onStartDMWithMember={(userId) => { handleStartDMWithMember(userId); setMobileMenuOpen(false); }}
              onOpenInbox={handleMobileInboxOpen}
              userId={userId}
              teamMembers={teamMembers}
              loading={loading}
              unreadInboxCount={unreadInboxCount}
              isInboxOpen={isInboxOpen}
              isOnline={isOnline}
              canCreateChannel={canCreateChannel}
            />
          </SheetContent>
        </Sheet>
      </div>

      <div className="hidden md:block">
        <RoomSidebar
          channels={channels}
          selectedChannelId={selectedChannelId}
          onChannelSelect={handleChannelSelect}
          onCreateChannel={() => setCreateChannelOpen(true)}
          onStartDMWithMember={handleStartDMWithMember}
          onOpenInbox={handleOpenInbox}
          userId={userId}
          teamMembers={teamMembers}
          loading={loading}
          unreadInboxCount={unreadInboxCount}
          isInboxOpen={isInboxOpen}
          isOnline={isOnline}
          canCreateChannel={canCreateChannel}
        />
      </div>

      {isInboxOpen ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <InboxView
            projectId={projectId}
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
          onChannelUpdated={() => {
            loadingRef.current = false;
            loadChannels();
          }}
          onChannelStarred={handleChannelStarred}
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
        }}
      />
    </div>
  );
}
