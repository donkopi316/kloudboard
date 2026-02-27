"use client";

import { useState, useEffect, useCallback, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { Inbox, MessageSquare, AtSign, MessageCircle, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";

interface InboxItem {
  id: string;
  type: 'dm' | 'mention' | 'thread_reply' | 'review' | 'message';
  message_id: string;
  channel_id: string;
  channel_name: string;
  content: string;
  sender_name: string;
  sender_email: string;
  created_at: string;
  is_read: boolean;
  parent_message_content?: string;
}

interface TeamMember {
  user_id: string;
  full_name?: string;
  email?: string;
}

interface InboxViewProps {
  projectId: string;
  teamMembers?: TeamMember[];
  onOpenMessage?: (channelId: string, messageId: string) => void;
  onInboxRead?: () => void;
}

/** Backend returns { items } with shape: id, message_id, channel_id, type, read, created_at, channel: {name}, message: {content, user_id} */
function transformBackendItems(
  items: any[],
  teamMembers: TeamMember[] = []
): InboxItem[] {
  const memberMap = new Map(teamMembers.map((m) => [m.user_id, m]));
  return (items || []).map((r) => {
    const channel = r.channel || {};
    const message = r.message || {};
    const member = memberMap.get(message.user_id);
    return {
      id: r.id,
      type: r.type || "message",
      message_id: r.message_id,
      channel_id: r.channel_id,
      channel_name: channel.name || "Channel",
      content: message.content || "",
      sender_name: member?.full_name || member?.email?.split("@")[0] || "Unknown User",
      sender_email: member?.email || "",
      created_at: r.created_at,
      is_read: !!r.read,
      parent_message_content: r.parent_message_content,
    };
  });
}

const REALTIME_DEBOUNCE_MS = 800;

export function InboxView({ projectId, teamMembers = [], onOpenMessage, onInboxRead }: InboxViewProps) {
  const [unreadItems, setUnreadItems] = useState<InboxItem[]>([]);
  const [allItems, setAllItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"unread" | "all">("unread");
  const supabase = createClient();
  const previousUnreadCount = useRef<number | null>(null);

  const teamMembersRef = useRef(teamMembers);
  teamMembersRef.current = teamMembers;

  const fetchInbox = useCallback(async (_playSound = false) => {
    const members = teamMembersRef.current;
    try {
      // Fetch unread and all inbox items in parallel to minimize time spent on the initial load.
      const [unreadRes, allRes] = await Promise.all([
        apiFetch(`/api/projects/${projectId}/chat/inbox?status=unread`),
        apiFetch(`/api/projects/${projectId}/chat/inbox?status=all`),
      ]);

      if (unreadRes.ok) {
        const unreadData = await unreadRes.json();
        const rawUnread = unreadData.items ?? unreadData.inbox ?? [];
        const newUnreadItems = transformBackendItems(rawUnread, members);

        previousUnreadCount.current = newUnreadItems.length;
        setUnreadItems(newUnreadItems);
      }

      if (allRes.ok) {
        const allData = await allRes.json();
        const rawAll = allData.items ?? allData.inbox ?? [];
        setAllItems(transformBackendItems(rawAll, members));
      }
    } catch (error) {
      console.error("Error fetching inbox:", error);
    }
  }, [projectId]);

  // Fast-path helper: load only unread items (used for initial "Catch-up" open so UI appears sooner).
  const fetchUnreadOnly = useCallback(async () => {
    const members = teamMembersRef.current;
    try {
      const unreadRes = await apiFetch(`/api/projects/${projectId}/chat/inbox?status=unread`);
      if (unreadRes.ok) {
        const unreadData = await unreadRes.json();
        const rawUnread = unreadData.items ?? unreadData.inbox ?? [];
        const newUnreadItems = transformBackendItems(rawUnread, members);

        previousUnreadCount.current = newUnreadItems.length;
        setUnreadItems(newUnreadItems);
      }
    } catch (error) {
      console.error("Error fetching unread inbox:", error);
    }
  }, [projectId]);

  const fetchInboxRef = useRef(fetchInbox);
  fetchInboxRef.current = fetchInbox;
  const onInboxReadRef = useRef(onInboxRead);
  onInboxReadRef.current = onInboxRead;

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      // For initial load, fetch unread first so we can render "No unread notifications" quickly.
      await fetchUnreadOnly();
      // Kick off full inbox refresh (unread + all) in the background, but don't block the spinner on it.
      fetchInboxRef.current(false).catch(() => { /* logged inside fetchInbox */ });
      if (!cancelled) setLoading(false);
    };
    run();
    return () => { cancelled = true; };
  }, [projectId, fetchUnreadOnly]);

  useEffect(() => {
    let lastFetchAt = 0;
    const channel = supabase
      .channel(`inbox_realtime_${projectId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_inbox",
        },
        () => {
          const now = Date.now();
          if (now - lastFetchAt < REALTIME_DEBOUNCE_MS) return;
          lastFetchAt = now;
          fetchInboxRef.current(true);
          onInboxReadRef.current?.();
        }
      )
      .subscribe((status) => {
        console.log('📬 Inbox realtime subscription status:', status);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId, supabase]);

  const handleMarkAllAsRead = async () => {
    if (unreadItems.length === 0) return;

    const itemIds = unreadItems.map(item => item.id);
    // Optimistic update so UI clears immediately even if the API fails (e.g. 500 when chat_inbox is missing).
    setUnreadItems([]);
    setAllItems(prev =>
      prev.map(item =>
        itemIds.includes(item.id) ? { ...item, is_read: true } : item
      )
    );
    if (onInboxRead) onInboxRead();

    try {
      const res = await apiFetch(`/api/projects/${projectId}/chat/inbox/mark-read-bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_ids: itemIds }),
      });
      if (!res.ok) {
        console.warn("Mark read bulk returned", res.status, "- inbox state already updated locally.");
      }
    } catch (error) {
      console.warn("Mark read bulk request failed - inbox state already updated locally.", error);
    }
  };

  const handleItemClick = async (item: InboxItem) => {
    if (!item.is_read) {
      setUnreadItems(prev => prev.filter(i => i.id !== item.id));
      setAllItems(prev =>
        prev.map(i => i.id === item.id ? { ...i, is_read: true } : i)
      );
      if (onInboxRead) onInboxRead();
    }

    try {
      const res = await apiFetch(`/api/projects/${projectId}/chat/inbox/mark-read-bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_ids: [item.id] }),
      });
      if (!res.ok) {
        console.warn("Mark read bulk returned", res.status);
      }
    } catch (error) {
      console.warn("Mark read bulk request failed.", error);
    }

    if (onOpenMessage) {
      onOpenMessage(item.channel_id, item.message_id);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'dm':
        return <MessageSquare className="h-4 w-4" />;
      case 'mention':
        return <AtSign className="h-4 w-4" />;
      case 'thread_reply':
        return <MessageCircle className="h-4 w-4" />;
      case 'review':
        return <span className="text-sm">🔍</span>;
      default:
        return <Inbox className="h-4 w-4" />;
    }
  };

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'dm':
        return 'Direct Message';
      case 'mention':
        return 'Mention';
      case 'thread_reply':
        return 'Thread Reply';
      case 'review':
        return 'New Review';
      default:
        return 'Notification';
    }
  };

  const renderItem = (item: InboxItem) => {
    const initials = (item.sender_name || "?")
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .substring(0, 2) || "?";

    return (
      <div
        key={item.id}
        onClick={() => handleItemClick(item)}
        className={cn(
          "p-4 cursor-pointer hover:bg-accent/50 transition-colors",
          !item.is_read && "bg-blue-50/50"
        )}
      >
        <div className="flex gap-3">
          <Avatar className="h-10 w-10 flex-shrink-0">
            <AvatarFallback className="bg-primary/10 text-primary text-sm">
              {initials}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2 mb-1">
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm truncate">
                  {item.sender_name}
                </span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  {getIcon(item.type)}
                  {getTypeLabel(item.type)}
                </span>
              </div>
              <span className="text-xs text-muted-foreground flex-shrink-0">
                {format(new Date(item.created_at), "MMM d, h:mm a")}
              </span>
            </div>

            <div className="text-sm text-muted-foreground mb-1">
              in #{item.channel_name}
            </div>

            {item.parent_message_content && (
              <div className="text-xs text-muted-foreground mb-2 p-2 bg-muted/30 rounded">
                Replying to: {item.parent_message_content.substring(0, 100)}
                {item.parent_message_content.length > 100 && '...'}
              </div>
            )}

            <p className="text-sm text-foreground line-clamp-2">
              {item.content}
            </p>

            {!item.is_read && (
              <div className="mt-2">
                <span className="inline-block px-2 py-0.5 text-xs font-medium bg-blue-600 text-white rounded">
                  New
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <Inbox className="h-12 w-12 text-muted-foreground mx-auto mb-2 opacity-50" />
          <p className="text-sm text-muted-foreground">Loading inbox...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">
      <div className="px-6 py-4 flex-shrink-0">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Catch-up</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Direct messages, mentions, replies, and reviews
            </p>
          </div>
          {unreadItems.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleMarkAllAsRead}
              className="text-xs gap-1 h-8 px-2"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark read
            </Button>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "unread" | "all")} className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <div className="px-6 flex-shrink-0 mb-4">
          <div className="inline-flex items-center gap-1 bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setActiveTab("unread")}
              className={`flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-md text-[12px] font-medium transition-all ${activeTab === "unread"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
                }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              Unread
              {unreadItems.length > 0 && (
                <span className={`ml-1 px-1.5 py-0.5 text-[10px] rounded-full font-medium ${activeTab === "unread"
                  ? "bg-primary text-primary-foreground"
                  : "bg-gray-300 text-gray-600"
                  }`}>
                  {unreadItems.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab("all")}
              className={`flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-md text-[12px] font-medium transition-all ${activeTab === "all"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
                }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              All
            </button>
          </div>
        </div>
        <TabsList className="hidden">
          <TabsTrigger value="unread">Unread</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>

        <TabsContent value="unread" className="flex-1 overflow-y-auto m-0 px-6">
          {unreadItems.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <Inbox className="h-12 w-12 text-muted-foreground mx-auto mb-2 opacity-50" />
                <p className="text-sm font-medium text-foreground">No unread notifications</p>
                <p className="text-xs text-muted-foreground mt-1">
                  You're all caught up!
                </p>
              </div>
            </div>
          ) : (
            <div>
              {unreadItems.map(renderItem)}
            </div>
          )}
        </TabsContent>

        <TabsContent value="all" className="flex-1 overflow-y-auto m-0 px-6">
          {allItems.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <Inbox className="h-12 w-12 text-muted-foreground mx-auto mb-2 opacity-50" />
                <p className="text-sm font-medium text-foreground">No notifications yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  When you receive messages, mentions, or replies, they'll appear here
                </p>
              </div>
            </div>
          ) : (
            <div>
              {allItems.map(renderItem)}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
