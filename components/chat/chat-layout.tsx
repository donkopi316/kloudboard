"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { ChatChannelWithMembers, ChannelMessageWithUser } from "@/lib/types/chat.types";
import { RoomSidebar } from "./room-sidebar";
import { RoomView } from "./room-view";
import { CreateChannelModal } from "./create-channel-modal";
import { StartDMModal } from "./start-dm-modal";
import { InboxView } from "./inbox-view";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import { usePresenceContext } from "@/app/(dashboard)/layout";
import { useActiveChatChannel } from "@/contexts/active-chat-channel-context";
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
  can?: (permission: string) => boolean;
  dmAccessMode?: "none" | "all" | "specific";
  dmAllowedMemberIds?: string[];
}

export function ChatLayout({
  projectId,
  userId,
  isOwner,
  teamMembers,
  can = () => true,
  dmAccessMode = "all",
  dmAllowedMemberIds = [],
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

  const { isOnline, getUserPresence } = usePresenceContext();
  const { setActiveChatChannelId } = useActiveChatChannel();
  const [unreadInboxCount, setUnreadInboxCount] = useState(0);
  const { toast } = useToast();
  const supabase = createClient();

  const loadChannels = useCallback(async () => {
    try {
      // Try with members join first
      let data: any[] | null = null;
      let fetchError: any = null;

      try {
        const result = await supabase
          .from("chat_channels")
          .select(`
            *,
            members:channel_members(
              id,
              user_id,
              last_read_at,
              joined_at,
              is_starred
            )
          `)
          .eq("project_id", projectId)
          .order("created_at", { ascending: true });

        data = result.data;
        fetchError = result.error;
      } catch (e) {
        fetchError = e;
      }

      // If join fails (table doesn't exist), try without members
      if (fetchError) {
        const errMsg = fetchError?.message || "";
        if (errMsg.includes("does not exist") || errMsg.includes("406") || fetchError?.code === "42P01") {
          const result = await supabase
            .from("chat_channels")
            .select("*")
            .eq("project_id", projectId)
            .order("created_at", { ascending: true });
          data = (result.data || []).map((c: any) => ({ ...c, members: [] }));
          fetchError = result.error;
        }
      }

      if (fetchError) throw fetchError;

      // Try to get inbox data, but it's OK if table doesn't exist
      let inboxData: any[] = [];
      try {
        const inboxResult = await supabase
          .from("chat_inbox")
          .select("channel_id, type")
          .eq("user_id", userId)
          .eq("project_id", projectId)
          .eq("read", false);
        inboxData = inboxResult.data || [];
      } catch (e) {
        // chat_inbox table may not exist
      }

      const unreadByChannel = new Map<string, number>();
      let totalUnread = 0;
      inboxData.forEach((item: { channel_id: string; type: string }) => {
        totalUnread++;
        if (item.type !== 'dm') {
          const count = unreadByChannel.get(item.channel_id) || 0;
          unreadByChannel.set(item.channel_id, count + 1);
        }
      });
      setUnreadInboxCount(totalUnread);

      const channelsWithUnread = (data || []).map((channel) => ({
        ...channel,
        members: channel.members,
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
    }
  }, [projectId, userId, selectedChannelId, supabase, toast]);

  useEffect(() => {
    loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    if (selectedChannelId) {
      localStorage.setItem(`chatChannel_${projectId}`, selectedChannelId);
    }
  }, [selectedChannelId, projectId]);

  useEffect(() => {
    setActiveChatChannelId(selectedChannelId);
    return () => setActiveChatChannelId(null);
  }, [selectedChannelId, setActiveChatChannelId]);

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
          loadChannels();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_inbox",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          loadChannels();
        }
      )
      .subscribe();

    return () => {
      channelSubscription.unsubscribe();
    };
  }, [projectId, userId, loadChannels, supabase]);

  const handleChannelSelect = (channelId: string) => {
    setSelectedChannelId(channelId);
    setActiveChatChannelId(channelId);
    setIsInboxOpen(false);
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
  };

  const handleChannelCreated = () => {
    loadChannels();
  };

  const selectedChannel = channels.find(c => c.id === selectedChannelId) || null;

  const handleMobileChannelSelect = (channelId: string) => {
    handleChannelSelect(channelId);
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

  return (
    <div className="flex h-full min-h-0 w-full bg-white overflow-hidden">
      <div className="lg:hidden absolute top-3 left-3 z-40">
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
              projectId={projectId}
              channels={channels}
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
              dmAccessMode={dmAccessMode}
              dmAllowedMemberIds={dmAllowedMemberIds}
            />
          </SheetContent>
        </Sheet>
      </div>

      <div className="hidden lg:block">
        <RoomSidebar
          projectId={projectId}
          channels={channels}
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
          dmAccessMode={dmAccessMode}
          dmAllowedMemberIds={dmAllowedMemberIds}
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
          getUserPresence={getUserPresence}
          onChannelUpdated={loadChannels}
          can={can}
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
