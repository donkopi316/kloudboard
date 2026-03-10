"use client";

import { useState, useEffect, useCallback, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { Inbox, MessageSquare, CheckCheck, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import {
  getInboxCacheKey,
  getCachedInbox,
  setCachedInbox,
  type InboxItem,
} from "@/lib/chat/cache";

interface TeamMember {
  user_id: string;
  full_name?: string;
  email?: string;
}

interface InboxViewProps {
  projectId: string;
  userId: string;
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

export function InboxView({ projectId, userId, teamMembers = [], onOpenMessage, onInboxRead }: InboxViewProps) {
  const [unreadItems, setUnreadItems] = useState<InboxItem[]>([]);
  const [allItems, setAllItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"unread" | "all">("unread");
  const supabase = createClient();
  const previousUnreadCount = useRef<number | null>(null);

  const teamMembersRef = useRef(teamMembers);
  teamMembersRef.current = teamMembers;

  const cacheKey = getInboxCacheKey(projectId, userId);

  const fetchInbox = useCallback(async (_playSound = false) => {
    const members = teamMembersRef.current;
    try {
      // Single API call - fetch all items and filter client-side
      const res = await apiFetch(`/api/projects/${projectId}/chat/inbox?status=all`);

      if (res.ok) {
        const data = await res.json();
        const rawAll = data.items ?? data.inbox ?? [];
        const transformedAll = transformBackendItems(rawAll, members);
        const transformedUnread = transformedAll.filter(item => !item.is_read);

        previousUnreadCount.current = transformedUnread.length;
        setUnreadItems(transformedUnread);
        setAllItems(transformedAll);

        // Update cache
        setCachedInbox(cacheKey, {
          unreadItems: transformedUnread,
          allItems: transformedAll,
        });
      }
    } catch (error) {
      console.error("Error fetching inbox:", error);
    }
  }, [projectId, cacheKey]);

  const fetchInboxRef = useRef(fetchInbox);
  fetchInboxRef.current = fetchInbox;
  const onInboxReadRef = useRef(onInboxRead);
  onInboxReadRef.current = onInboxRead;

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      // Check cache first for instant render
      const cached = getCachedInbox(cacheKey);
      if (cached) {
        setUnreadItems(cached.unreadItems);
        setAllItems(cached.allItems);
        previousUnreadCount.current = cached.unreadItems.length;
        setLoading(false);
        // Fetch fresh data in background
        fetchInboxRef.current(false).catch(() => { /* logged inside fetchInbox */ });
        return;
      }

      // No cache - fetch and show spinner
      setLoading(true);
      await fetchInboxRef.current(false);
      if (!cancelled) setLoading(false);
    };
    run();
    return () => { cancelled = true; };
  }, [projectId, cacheKey]);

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
    const newAllItems = allItems.map(item =>
      itemIds.includes(item.id) ? { ...item, is_read: true } : item
    );
    setUnreadItems([]);
    setAllItems(newAllItems);
    // Update cache with optimistic state
    setCachedInbox(cacheKey, { unreadItems: [], allItems: newAllItems });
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
      const newUnreadItems = unreadItems.filter(i => i.id !== item.id);
      const newAllItems = allItems.map(i => i.id === item.id ? { ...i, is_read: true } : i);
      setUnreadItems(newUnreadItems);
      setAllItems(newAllItems);
      // Update cache with optimistic state
      setCachedInbox(cacheKey, { unreadItems: newUnreadItems, allItems: newAllItems });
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
  };

  const handleItemClick = async (item: InboxItem) => {
    await markItemAsRead(item);
    if (onOpenMessage) {
      onOpenMessage(item.channel_id, item.message_id);
    }
  };

  const handleMarkOneAsRead = async (e: React.MouseEvent, item: InboxItem) => {
    e.stopPropagation();
    await markItemAsRead(item);
  };

  const renderItem = (item: InboxItem) => {
    return (
      <div
        key={item.id}
        onClick={() => handleItemClick(item)}
        className={cn(
          "group flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-gray-100 transition-colors rounded-md",
          !item.is_read && "bg-blue-50/40"
        )}
      >
        {!item.is_read ? (
          <span className="w-1.5 h-1.5 rounded-full bg-blue-600 flex-shrink-0" />
        ) : (
          <span className="w-1.5 flex-shrink-0" />
        )}

        <div className="flex-1 min-w-0">
          <span className="text-[13px] text-gray-900">
            <span className="font-semibold">{item.sender_name}</span>
            <span className="text-gray-400 mx-1.5">in</span>
            <span className="font-medium text-gray-600">#{item.channel_name}</span>
          </span>
          <p className="text-[13px] text-gray-500 truncate leading-snug">
            {item.content}
          </p>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <span className="text-[11px] text-gray-400 tabular-nums">
            {format(new Date(item.created_at), "h:mm a")}
          </span>
          {!item.is_read && (
            <button
              onClick={(e) => handleMarkOneAsRead(e, item)}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-gray-200"
              title="Mark as read"
            >
              <Check className="h-3.5 w-3.5 text-gray-400" />
            </button>
          )}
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
            <div className="space-y-0.5">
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
            <div className="space-y-0.5">
              {allItems.map(renderItem)}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
