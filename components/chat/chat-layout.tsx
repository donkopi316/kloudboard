"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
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
  const [unreadInboxCount, setUnreadInboxCount] = useState(0);
  const { toast } = useToast();
  const supabase = createClient();
  const loadingRef = useRef(false);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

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

      const response = await fetch(apiUrl, { headers });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        console.error('[loadChannels] Backend error:', response.status, errorText);
        throw new Error(`Failed to fetch channels: ${response.status} ${response.statusText}`);
      }

      const result = await response.json();
      const channelsData = result.channels || [];

      const { data: inboxData } = await supabase
        .from("chat_inbox")
        .select("channel_id, type")
        .eq("user_id", userId)
        .eq("project_id", projectId)
        .eq("read", false);

      const unreadByChannel = new Map<string, number>();
      let totalUnread = 0;
      (inboxData || []).forEach((item: { channel_id: string; type: string }) => {
        totalUnread++;
        if (item.type !== 'dm') {
          const count = unreadByChannel.get(item.channel_id) || 0;
          unreadByChannel.set(item.channel_id, count + 1);
        }
      });
      setUnreadInboxCount(totalUnread);

      const channelsWithUnread = channelsData.map((channel: any) => ({
        ...channel,
        members: channel.members || [],
        unread_count: unreadByChannel.get(channel.id) || 0,
      }));

      setChannels(channelsWithUnread);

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
          event: "*",
          schema: "public",
          table: "chat_channels",
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          console.log('[Chat] Channel change detected, reloading channels...');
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
      // Removed chat_inbox listener - it was causing page reloads on every message
      // Channel list updates are handled by broadcast events and channel/member changes only
      .subscribe();

    return () => {
      channelSubscription.unsubscribe();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [projectId, userId, debouncedLoadChannels, supabase]);

  const handleChannelSelect = (channelId: string) => {
    console.log('[ChatLayout] Selecting channel:', channelId);
    setSelectedChannelId(channelId);
    setIsInboxOpen(false);
  };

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
          onChannelUpdated={loadChannels}
        />
      )}

      <CreateChannelModal
        open={createChannelOpen}
        onOpenChange={setCreateChannelOpen}
        projectId={projectId}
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
