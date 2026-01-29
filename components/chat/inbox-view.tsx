"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Inbox, MessageSquare, AtSign, MessageCircle, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { playChatSound, shouldPlayInboxSound } from "@/lib/notifications/notification-helpers";
import { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { useToast } from "@/hooks/use-toast";

interface InboxItem {
  id: string;
  type: 'dm' | 'mention' | 'thread_reply' | 'review';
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

function mapInboxItem(row: any): InboxItem {
  const message = row.message ?? {};
  const channel = row.channel ?? {};
  return {
    id: row.id,
    type: (row.type || 'dm') as InboxItem['type'],
    message_id: row.message_id ?? message.id ?? '',
    channel_id: row.channel_id ?? '',
    channel_name: channel.name ?? 'Channel',
    content: message.content ?? row.content ?? '',
    sender_name: message.user_name ?? row.sender_name ?? 'Unknown',
    sender_email: message.user_email ?? row.sender_email ?? '',
    created_at: row.created_at ?? message.created_at ?? new Date().toISOString(),
    is_read: row.read ?? false,
    parent_message_content: message.parent_message_content ?? row.parent_message_content,
  };
}

interface InboxViewProps {
  projectId: string;
  onOpenMessage?: (channelId: string, messageId: string) => void;
  onInboxRead?: () => void;
}

export function InboxView({ projectId, onOpenMessage, onInboxRead }: InboxViewProps) {
  const [unreadItems, setUnreadItems] = useState<InboxItem[]>([]);
  const [allItems, setAllItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"unread" | "all">("unread");
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences | null>(null);
  const supabase = createClient();
  const previousUnreadCount = useRef<number | null>(null);
  const unreadItemsRef = useRef<InboxItem[]>([]);
  const { toast } = useToast();

  // Keep ref in sync with state
  useEffect(() => {
    unreadItemsRef.current = unreadItems;
  }, [unreadItems]);

  // Use flat select only — nested relations (message:channel_messages, etc.) cause 400 from PostgREST
  const fetchInboxFromSupabase = useCallback(
    async (userId: string, status: "unread" | "all"): Promise<any[]> => {
      let q = supabase
        .from("chat_inbox")
        .select("id, message_id, channel_id, type, read, created_at, user_id, project_id")
        .eq("user_id", userId)
        .eq("project_id", projectId)
        .order("created_at", { ascending: false });
      if (status === "unread") {
        q = q.eq("read", false);
      }
      const { data, error } = await q;
      if (error) return [];
      const rows = data ?? [];
      if (rows.length === 0) return [];
      try {
        const channelIds = [...new Set(rows.map((r: any) => r.channel_id).filter(Boolean))];
        const messageIds = [...new Set(rows.map((r: any) => r.message_id).filter(Boolean))];
        const [channelRes, messageRes] = await Promise.all([
          channelIds.length ? supabase.from("chat_channels").select("id, name").in("id", channelIds) : { data: [] },
          messageIds.length ? supabase.from("channel_messages").select("id, content, user_id, created_at").in("id", messageIds) : { data: [] },
        ]);
        const channelMap = new Map((channelRes.data ?? []).map((c: { id: string; name: string }) => [c.id, c]));
        const messageMap = new Map((messageRes.data ?? []).map((m: { id: string; content: string | null }) => [m.id, m]));
        return rows.map((r: any) => ({
          ...r,
          channel: channelMap.get(r.channel_id) ?? { id: r.channel_id, name: "Channel" },
          message: messageMap.get(r.message_id) ?? { id: r.message_id, content: "", user_id: "", created_at: r.created_at },
        }));
      } catch {
        return rows.map((r: any) => ({
          ...r,
          channel: { id: r.channel_id, name: "Channel" },
          message: { id: r.message_id, content: "", user_id: "", created_at: r.created_at },
        }));
      }
    },
    [projectId, supabase]
  );

  const fetchInbox = useCallback(async (playSound = false) => {
    if (!supabase) return;
    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;
      const userId = session.data.session?.user?.id;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }

      // Use Supabase as primary source for unread so Catch-up always matches sidebar badge (same chat_inbox)
      let rawUnread: any[] = [];
      if (userId) {
        rawUnread = await fetchInboxFromSupabase(userId, "unread");
      }
      if (rawUnread.length === 0) {
        const unreadRes = await fetch(`/api/projects/${projectId}/chat/inbox?status=unread`, { headers });
        if (unreadRes.ok) {
          try {
            const unreadData = await unreadRes.json();
            rawUnread = unreadData.items ?? unreadData.inbox ?? [];
          } catch {
            rawUnread = [];
          }
        }
      }
      const newUnreadItems = (rawUnread || []).map((x: any) => mapInboxItem(x));
      if (playSound && previousUnreadCount.current !== null && newUnreadItems.length > previousUnreadCount.current) {
        playChatSound(null);
      }
      previousUnreadCount.current = newUnreadItems.length;
      setUnreadItems(newUnreadItems);

      const allRes = await fetch(`/api/projects/${projectId}/chat/inbox?status=all`, { headers });
      let rawAll: any[] = [];
      if (allRes.ok) {
        try {
          const allData = await allRes.json();
          rawAll = allData.items ?? allData.inbox ?? [];
        } catch {
          rawAll = [];
        }
      }
      if (rawAll.length === 0 && userId) {
        rawAll = await fetchInboxFromSupabase(userId, "all");
      }
      setAllItems((rawAll || []).map((x: any) => mapInboxItem(x)));
    } catch (error) {
      console.error("Error fetching inbox:", error);
    }
  }, [projectId, supabase, fetchInboxFromSupabase]);

  // Load notification preferences
  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const session = await supabase.auth.getSession();
        const userId = session.data.session?.user?.id;
        if (!userId) return;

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
  }, [supabase]);

  useEffect(() => {
    const initialFetch = async () => {
      setLoading(true);
      try {
        if (supabase) {
          const session = await supabase.auth.getSession();
          if (!session.data.session?.access_token) {
            await new Promise((r) => setTimeout(r, 400));
          }
        }
        await fetchInbox(false);
      } finally {
        setLoading(false);
      }
    };
    initialFetch();
  }, [fetchInbox, supabase]);

  useEffect(() => {
    const channel = supabase
      .channel(`inbox_realtime_${projectId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_inbox",
        },
        async (payload) => {
          const newItem = payload.new as any;
          
          // Get current user to check if this item is for them
          const session = await supabase.auth.getSession();
          const userId = session.data.session?.user?.id;
          
          // Only process items for current user and current project
          if (userId && newItem.user_id === userId && newItem.project_id === projectId && !newItem.read) {
            const itemType = newItem.type as "dm" | "mention" | "thread_reply" | "starred_channel" | "message";
            
            // Play sound for catch-up notification based on preferences
            if (shouldPlayInboxSound(itemType, notificationPreferences)) {
              console.log("🔊 Playing catch-up notification sound for new inbox item type:", itemType);
              playChatSound(notificationPreferences);
            }

            // Show toast for mentions and DMs
            if (newItem.type === 'mention' || newItem.type === 'dm') {
              try {
                // Fetch item details to show meaningful toast
                const { data } = await supabase
                  .from("chat_inbox")
                  .select("id, type, message_id, channel_id")
                  .eq("id", newItem.id)
                  .single();

                if (data) {
                  const typeName = newItem.type === 'mention' ? 'mention' : 'direct message';
                  const currentCount = unreadItemsRef.current.length + 1;

                  toast({
                    title: newItem.type === 'mention' ? 'New Mention' : 'New Direct Message',
                    description: `You have ${currentCount} unread ${typeName}${currentCount > 1 ? 's' : ''}`,
                    priority: 'high' as const,
                  });
                }
              } catch (error) {
                // Silently handle - toast is optional
                console.error('Error fetching inbox item for toast:', error);
              }
            }
          }

          fetchInbox(true);
          if (onInboxRead) onInboxRead();
        }
      )
      .subscribe((status) => {
        console.log('Inbox realtime subscription status:', status);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId, supabase, fetchInbox, onInboxRead, toast, notificationPreferences]);

  const handleMarkAllAsRead = async () => {
    if (unreadItems.length === 0) return;

    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

      const itemIds = unreadItems.map(item => item.id);
      await fetch(`/api/projects/${projectId}/chat/inbox/mark-read-bulk`, {
        method: "POST",
        headers,
        body: JSON.stringify({ item_ids: itemIds }),
      });

      setUnreadItems([]);
      setAllItems(prev =>
        prev.map(item =>
          itemIds.includes(item.id) ? { ...item, is_read: true } : item
        )
      );

      if (onInboxRead) {
        onInboxRead();
      }
    } catch (error) {
      console.error("Error marking all as read:", error);
    }
  };

  const handleItemClick = async (item: InboxItem) => {
    // Optimistic update and navigate immediately so UX is smooth even if mark-read fails
    if (!item.is_read) {
      setUnreadItems(prev => prev.filter(i => i.id !== item.id));
      setAllItems(prev =>
        prev.map(i => i.id === item.id ? { ...i, is_read: true } : i)
      );
      if (onInboxRead) onInboxRead();
    }
    if (onOpenMessage) {
      onOpenMessage(item.channel_id, item.message_id);
    }

    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

      await fetch(`/api/projects/${projectId}/chat/inbox/mark-read-bulk`, {
        method: "POST",
        headers,
        body: JSON.stringify({ item_ids: [item.id] }),
      });
    } catch {
      // Ignore — already navigated; mark-read is best-effort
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
    const initials = item.sender_name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);

    return (
      <div
        key={item.id}
        onClick={() => handleItemClick(item)}
        className={cn(
          "p-4 border-b border-[#e2e5e9] cursor-pointer hover:bg-accent/50 transition-colors",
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
              <div className="text-xs text-muted-foreground mb-2 p-2 bg-muted/30 rounded border-l-2 border-primary/30">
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
    <div className="flex flex-col h-full bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-[#e2e5e9] flex-shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Catch-up</h2>
            <p className="text-sm text-muted-foreground">
              Direct messages, mentions, replies, and reviews
            </p>
          </div>
          {unreadItems.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleMarkAllAsRead}
              className="text-xs gap-1.5 h-8"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "unread" | "all")} className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <TabsList className="w-full justify-start rounded-none border-b border-[#e2e5e9] px-4 flex-shrink-0">
          <TabsTrigger value="unread" className="relative">
            Unread
            {unreadItems.length > 0 && (
              <span className="ml-2 px-1.5 py-0.5 text-xs rounded bg-blue-600 text-white">
                {unreadItems.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>

        <TabsContent value="unread" className="flex-1 overflow-y-auto m-0">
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
            <div className="divide-y divide-[#e2e5e9]">
              {unreadItems.map(renderItem)}
            </div>
          )}
        </TabsContent>

        <TabsContent value="all" className="flex-1 overflow-y-auto m-0">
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
            <div className="divide-y divide-[#e2e5e9]">
              {allItems.map(renderItem)}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
