"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ChatChannelWithMembers, ChannelMessageWithUser } from "@/lib/types/chat.types";
import { RoomHeader } from "./room-header";
import { MessageList } from "./message-list";
import { MessageComposer } from "./message-composer";
import { ThreadPanel } from "./thread-panel";
import { TypingIndicator } from "./typing-indicator";
import { useToast } from "@/hooks/use-toast";
import { getChatBackendBase } from "@/lib/chat-api";
import { MessageCircle } from "lucide-react";
import { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { showChatToast, detectMention } from "@/lib/notifications/chat-notification-service";
import { playChatSound } from "@/lib/notifications/notification-helpers";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  is_owner?: boolean;
  full_name?: string;
  avatar_url?: string | null;
}

interface RoomViewProps {
  channel: ChatChannelWithMembers | null;
  projectId: string;
  userId: string;
  isOwner: boolean;
  teamMembers: TeamMember[];
  isOnline?: (userId: string) => boolean;
  onChannelUpdated?: () => void;
  onChannelStarred?: (channelId: string, isStarred: boolean) => void;
}

// Simple in-memory cache so switching back to a channel is instant.
// Keyed by channel id, stored for the lifetime of this module (tab).
const channelMessagesCache = new Map<
  string,
  { messages: ChannelMessageWithUser[]; hasMoreOlder: boolean }
>();

function countUnreadableCharacters(str: string): number {
  let n = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c <= 0x1f && c !== 0x09 && c !== 0x0a && c !== 0x0d) n++;
    else if (c === 0x7f) n++;
    else if (c >= 0x80 && c <= 0x9f) n++;
  }
  return n;
}

export function RoomView({
  channel,
  projectId,
  userId,
  isOwner,
  teamMembers,
  isOnline = () => false,
  onChannelUpdated,
  onChannelStarred,
}: RoomViewProps) {
  const [messages, setMessages] = useState<ChannelMessageWithUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [sending, setSending] = useState(false);
  const [threadMessage, setThreadMessage] = useState<ChannelMessageWithUser | null>(null);
  const [typingUsers, setTypingUsers] = useState<Array<{ name: string; id: string }>>([]);
  const typingTimeoutRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const realtimeChannelRef = useRef<any>(null);
  const { toast } = useToast();
  const router = useRouter();
  const supabase = createClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadOlderSentinelRef = useRef<HTMLDivElement | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const updateThreadMetadataRef = useRef<((parentMessageId: string, replyCount: number, replierName?: string, replyId?: string) => void) | null>(null);

  // Get the update function from MessageList
  const handleThreadReplySent = useCallback((parentMessageId: string, replyCount: number, replierName?: string) => {
    // This is called by MessageList to expose its update function
    const updateFn = (handleThreadReplySent as any).updateThreadMetadata;
    if (updateFn) {
      updateThreadMetadataRef.current = updateFn;
    }
  }, []);
  const subscriptionStatusRef = useRef<'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR' | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);
  const lastBroadcastTimeRef = useRef<number>(Date.now());
  const syncIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const shouldShowNewMessageToastRef = useRef(false);
  const didAddNewInSyncRef = useRef(false);
  const notificationPreferencesRef = useRef<NotificationPreferences | null>(null);

  // Stable getter so ThreadPanel effect doesn't re-run after submit (avoids full thread reload)
  const getAccessTokenForThread = useCallback(async () => {
    if (accessTokenRef.current) return accessTokenRef.current;
    const session = await supabase.auth.getSession();
    accessTokenRef.current = session.data.session?.access_token || null;
    return accessTokenRef.current;
  }, [supabase]);

  const handleThreadReplySentCallback = useCallback((parentMessageId: string, replyCount: number, replyId?: string) => {
    const replier = teamMembers.find(tm => tm.user_id === userId);
    const replierName = replier?.full_name || replier?.email?.split('@')[0];
    const updateFn = (handleThreadReplySent as any).updateThreadMetadata;
    if (updateFn) {
      updateFn(parentMessageId, replyCount, replierName, replyId);
    } else if (updateThreadMetadataRef.current) {
      updateThreadMetadataRef.current(parentMessageId, replyCount, replierName, replyId);
    }
  }, [teamMembers, userId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("notification_preferences")
          .select("*")
          .single();
        if (!cancelled && !error && data) {
          notificationPreferencesRef.current = data as NotificationPreferences;
        }
      } catch {
        // Keep ref null; toasts will show (default to enabled)
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const handleCardClick = useCallback(async (cardNumber: number) => {
    try {
      const { data: video, error } = await supabase
        .from("videos")
        .select("id, column_id")
        .eq("project_id", projectId)
        .eq("video_number", cardNumber)
        .single();

      if (error || !video) {
        toast({
          title: "Card not found",
          description: `Could not find #video${cardNumber}`,
          variant: "destructive",
        });
        return;
      }

      router.push(`/dashboard/board?video=${video.id}`);
    } catch (error) {
      console.error("Error finding card:", error);
      toast({
        title: "Error",
        description: "Failed to open card",
        variant: "destructive",
      });
    }
  }, [projectId, supabase, router, toast]);

  const currentUserName = teamMembers.find(m => m.user_id === userId)?.full_name
    || teamMembers.find(m => m.user_id === userId)?.email?.split('@')[0]
    || 'Someone';

  // Helper: Enrich message with user data
  const enrichMessage = useCallback((msg: any): ChannelMessageWithUser => {
    const member = teamMembers.find(tm => tm.user_id === msg.user_id);
    return {
      ...msg,
      user_name: member?.full_name || member?.email?.split('@')[0] || "Unknown User",
      user_email: member?.email,
      user_role: member?.role,
    };
  }, [teamMembers]);

  // Helper: Update last_read_at for channel
  const updateLastReadAt = useCallback((channelId: string) => {
    Promise.resolve(
      supabase
        .from("channel_members")
        .update({ last_read_at: new Date().toISOString() })
        .eq("channel_id", channelId)
        .eq("user_id", userId)
    ).catch(() => {
      // Silently fail - non-critical
    });
  }, [supabase, userId]);

  // Helper: Check if sound should play for a message
  const shouldPlaySoundForMessage = useCallback((
    message: { user_id: string; content: string; parent_id?: string | null },
    channel: ChatChannelWithMembers | null
  ): boolean => {
    const prefs = notificationPreferencesRef.current;
    
    // Don't play sound for own messages
    if (message.user_id === userId) {
      return false;
    }

    // Default to playing sound if preferences not loaded yet
    if (!prefs) {
      console.log('🔊 No preferences loaded, defaulting to play sound');
      return true;
    }

    // If audio is explicitly disabled, don't play
    if (prefs.audio_enabled === false) {
      console.log('🔇 Audio disabled in preferences');
      return false;
    }

    // If "all messages" is enabled, play for all messages
    if (prefs.chat_audio_all_messages === true) {
      console.log('🔊 Playing sound: all messages enabled');
      return true;
    }

    // Check individual conditions
    const isDM = channel?.type === 'dm';
    const isMention = detectMention(message.content || '', userId, teamMembers);
    const isReply = !!message.parent_id;
    
    // Check if channel is starred
    const currentUserMember = channel?.members?.find(m => m.user_id === userId);
    const isStarredChannel = currentUserMember?.is_starred === true;

    // Check if any condition matches
    if (isDM && prefs.chat_audio_direct_messages === true) {
      console.log('🔊 Playing sound: direct message');
      return true;
    }
    if (isMention && prefs.chat_audio_mentions === true) {
      console.log('🔊 Playing sound: mention');
      return true;
    }
    if (isReply && prefs.chat_audio_replies === true) {
      console.log('🔊 Playing sound: reply');
      return true;
    }
    if (isStarredChannel && prefs.chat_audio_starred_channels === true) {
      console.log('🔊 Playing sound: starred channel');
      return true;
    }

    console.log('🔇 Sound conditions not met for message');
    return false;
  }, [userId, teamMembers]);

  // Initialize token cache on mount
  useEffect(() => {
    const initToken = async () => {
      if (!accessTokenRef.current) {
        try {
          const session = await supabase.auth.getSession();
          accessTokenRef.current = session.data.session?.access_token || null;
        } catch {
          // Silently handle token initialization errors
        }
      }
    };
    initToken();
  }, [supabase]);

  const MESSAGE_PAGE_SIZE = 50;

  const loadMessages = useCallback(async (signal?: AbortSignal, hasInitialData = false) => {
    if (!channel) return;

    if (!hasInitialData) {
      setLoading(true);
    }
    setHasMoreOlder(true);
    try {
      let accessToken = accessTokenRef.current;
      if (!accessToken) {
        const session = await supabase.auth.getSession();
        accessToken = session.data.session?.access_token || null;
        accessTokenRef.current = accessToken;
      }
      if (!accessToken) {
        setLoading(false);
        return;
      }

      const base = getChatBackendBase();
      const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${channel.id}/messages?limit=${MESSAGE_PAGE_SIZE}`;

      const doFetch = (token: string) => {
        const headers: HeadersInit = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        };
        return fetch(apiUrl, {
          method: "GET",
          headers,
          cache: "no-store",
          ...(signal && { signal }),
        });
      };

      let response = await doFetch(accessToken);

      // Retry on 401 (auth expired) or 404 (intermittent backend error)
      if (response.status === 401 || response.status === 404) {
        accessTokenRef.current = null;
        const session = await supabase.auth.getSession();
        const newToken = session.data.session?.access_token || null;
        accessTokenRef.current = newToken;
        if (newToken) {
          response = await doFetch(newToken);
        }
      }

      if (!response.ok) {
        // 404: channel or endpoint missing — show empty state without error toast
        if (response.status === 404) {
          setMessages([]);
          setHasMoreOlder(false);
          channelMessagesCache.set(channel.id, { messages: [], hasMoreOlder: false });
          return;
        }
        let errorMessage = "Failed to load messages";
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
        } catch {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      const messages = data.messages || [];
      const enrichedMessages = messages.map(enrichMessage);

      setMessages(enrichedMessages);
      setHasMoreOlder(!!data.hasMore);

      // Update cache for this channel so revisits are instant.
      channelMessagesCache.set(channel.id, {
        messages: enrichedMessages,
        hasMoreOlder: !!data.hasMore,
      });

      if (enrichedMessages.length > 0) {
        lastMessageIdRef.current = enrichedMessages[enrichedMessages.length - 1].id;
        lastBroadcastTimeRef.current = Date.now();
      }

      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      const message = error instanceof Error ? error.message : "Failed to load messages";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      if (!hasInitialData) {
        setLoading(false);
      }
    }
  }, [channel, projectId, supabase, teamMembers, userId, toast, enrichMessage]);

  const loadOlderMessages = useCallback(async () => {
    if (!channel || messages.length === 0 || loadingOlder || !hasMoreOlder) return;

    let accessToken = accessTokenRef.current;
    if (!accessToken) {
      const session = await supabase.auth.getSession();
      accessToken = session.data.session?.access_token || null;
      accessTokenRef.current = accessToken;
    }
    if (!accessToken) return;

    const oldestId = messages[0].id;
    setLoadingOlder(true);
    const scrollEl = scrollContainerRef.current;
    const prevScrollHeight = scrollEl?.scrollHeight ?? 0;
    const prevScrollTop = scrollEl?.scrollTop ?? 0;

    try {
      const base = getChatBackendBase();
      const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${channel.id}/messages?limit=${MESSAGE_PAGE_SIZE}&before_id=${encodeURIComponent(oldestId)}`;

      const headers: HeadersInit = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      };
      let response = await fetch(apiUrl, { method: "GET", headers, cache: "no-store" });

      // Retry on 401 (auth expired) or 404 (intermittent backend error)
      if (response.status === 401 || response.status === 404) {
        accessTokenRef.current = null;
        const session = await supabase.auth.getSession();
        const newToken = session.data.session?.access_token || null;
        accessTokenRef.current = newToken;
        if (newToken) {
          headers["Authorization"] = `Bearer ${newToken}`;
          response = await fetch(apiUrl, { method: "GET", headers, cache: "no-store" });
        }
      }

      if (!response.ok) return;

      const data = await response.json();
      const older = (data.messages || []).map(enrichMessage);
      setHasMoreOlder(!!data.hasMore);
      setMessages((prev) => {
        // Avoid duplicates when pagination overlaps or realtime/polling already added some
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = older.filter((m: any) => !existingIds.has(m.id));
        if (uniqueOlder.length === 0) return prev;
        return [...uniqueOlder, ...prev];
      });

      requestAnimationFrame(() => {
        if (scrollEl) {
          const newScrollHeight = scrollEl.scrollHeight;
          scrollEl.scrollTop = newScrollHeight - prevScrollHeight + prevScrollTop;
        }
      });
    } finally {
      setLoadingOlder(false);
    }
  }, [channel, projectId, messages, loadingOlder, hasMoreOlder, supabase, teamMembers, enrichMessage]);

  useEffect(() => {
    if (!channel) {
      setMessages([]);
      setHasMoreOlder(true);
      return;
    }

    // Hydrate from cache immediately so switching channels feels instant.
    const cached = channelMessagesCache.get(channel.id);
    if (cached) {
      setMessages(cached.messages);
      setHasMoreOlder(cached.hasMoreOlder);
    }

    const ac = new AbortController();
    // If we have cached data, avoid showing the global loading skeleton.
    loadMessages(ac.signal, !!cached);
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel?.id]);

  // Sync messages when tab becomes visible (catches missed broadcasts)
  useEffect(() => {
    if (!channel) return;

    let lastVisibilitySync = 0;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && channel) {
        const now = Date.now();
        if (now - lastVisibilitySync > 2000) {
          lastVisibilitySync = now;
          setTimeout(() => loadMessages(), 500);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel?.id]);

  // Periodic sync to catch missed messages
  useEffect(() => {
    if (!channel) return;

    syncIntervalRef.current = setInterval(() => {
      const timeSinceLastBroadcast = Date.now() - lastBroadcastTimeRef.current;

      // If we haven't received a broadcast in 8 seconds, check for new messages
      if (timeSinceLastBroadcast > 8000) {
        const loadNewMessages = async () => {
          if (!channel || !lastMessageIdRef.current) {
            loadMessages();
            return;
          }

          try {
            let accessToken = accessTokenRef.current;
            if (!accessToken) {
              const session = await supabase.auth.getSession();
              accessToken = session.data.session?.access_token || null;
              accessTokenRef.current = accessToken;
            }
            if (!accessToken) return;

            const base = getChatBackendBase();
            const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${channel.id}/messages?limit=${MESSAGE_PAGE_SIZE}`;
            const doFetch = (token: string) =>
              fetch(apiUrl, {
                method: "GET",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                cache: "no-store",
              });

            let response = await doFetch(accessToken);
            // Retry on 401 (auth expired) or 404 (intermittent backend error)
            if (response.status === 401 || response.status === 404) {
              accessTokenRef.current = null;
              const session = await supabase.auth.getSession();
              const newToken = session.data.session?.access_token || null;
              accessTokenRef.current = newToken;
              if (newToken) response = await doFetch(newToken);
            }

            if (response.ok) {
              const data = await response.json();
              const pageMessages = data.messages || [];
              const enrichedPage = pageMessages.map((m: any) => enrichMessage(m));
              didAddNewInSyncRef.current = false;

              setMessages(prev => {
                const existingIds = new Set(prev.map((m: ChannelMessageWithUser) => m.id));
                const uniqueNew = enrichedPage.filter((m: ChannelMessageWithUser) => !existingIds.has(m.id));
                if (uniqueNew.length > 0) {
                  didAddNewInSyncRef.current = true;
                  lastMessageIdRef.current = uniqueNew[uniqueNew.length - 1].id;
                  lastBroadcastTimeRef.current = Date.now();
                  
                  // Play sound for new messages from other users (only for the most recent one to avoid multiple sounds)
                  const newestMessage = uniqueNew[uniqueNew.length - 1];
                  if (newestMessage.user_id !== userId && !newestMessage.parent_id) {
                    const messageToCheck = {
                      user_id: newestMessage.user_id,
                      content: newestMessage.content || '',
                      parent_id: newestMessage.parent_id || null,
                    };
                    if (shouldPlaySoundForMessage(messageToCheck, channel)) {
                      console.log('🔊 Triggering sound playback for sync message:', newestMessage.id);
                      playChatSound(notificationPreferencesRef.current);
                    }
                  }
                  
                  return [...prev, ...uniqueNew].sort(
                    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
                  );
                }
                return prev;
              });

              setTimeout(() => {
                if (didAddNewInSyncRef.current) {
                  messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                }
              }, 100);
            }
          } catch (error) {
            // Silently handle - will retry on next interval
          }
        };

        loadNewMessages();
      }
    }, 8000); // Check every 8 seconds

    return () => {
      if (syncIntervalRef.current) {
        clearInterval(syncIntervalRef.current);
        syncIntervalRef.current = null;
      }
    };
  }, [channel, projectId, supabase, teamMembers, loadMessages]);

  // Fallback polling mechanism if real-time fails
  const startPolling = useCallback(() => {
    if (pollingIntervalRef.current) return; // Already polling

    console.log('[Chat] Starting fallback polling for channel', channel?.id);
    pollingIntervalRef.current = setInterval(async () => {
      if (!channel || subscriptionStatusRef.current === 'SUBSCRIBED') {
        if (pollingIntervalRef.current) {
          clearInterval(pollingIntervalRef.current);
          pollingIntervalRef.current = null;
        }
        return;
      }

      try {
        let accessToken = accessTokenRef.current;
        if (!accessToken) {
          const session = await supabase.auth.getSession();
          accessToken = session.data.session?.access_token || null;
          accessTokenRef.current = accessToken;
        }
        if (!accessToken) return;

        const base = getChatBackendBase();
        const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${channel.id}/messages?limit=${MESSAGE_PAGE_SIZE}`;
        const doFetch = (token: string) =>
          fetch(apiUrl, {
            method: "GET",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            cache: "no-store",
          });

        let response = await doFetch(accessToken);
        // Retry on 401 (auth expired) or 404 (intermittent backend error)
        if (response.status === 401 || response.status === 404) {
          accessTokenRef.current = null;
          const session = await supabase.auth.getSession();
          const newToken = session.data.session?.access_token || null;
          accessTokenRef.current = newToken;
          if (newToken) response = await doFetch(newToken);
        }

        if (response.ok) {
          const data = await response.json();
          const pageMessages = data.messages || [];
          const enrichedPage = pageMessages.map((m: any) => enrichMessage(m));
          const lastMessage = enrichedPage[enrichedPage.length - 1];
          if (lastMessage && lastMessage.id !== lastMessageIdRef.current) {
            setMessages(prev => {
              const existingIds = new Set(prev.map((m: ChannelMessageWithUser) => m.id));
              const uniqueNew = enrichedPage.filter((m: ChannelMessageWithUser) => !existingIds.has(m.id));
              if (uniqueNew.length > 0) {
                lastMessageIdRef.current = uniqueNew[uniqueNew.length - 1].id;
                
                // Play sound for new messages from other users (only for the most recent one)
                const newestMessage = uniqueNew[uniqueNew.length - 1];
                if (newestMessage.user_id !== userId && !newestMessage.parent_id) {
                  const messageToCheck = {
                    user_id: newestMessage.user_id,
                    content: newestMessage.content || '',
                    parent_id: newestMessage.parent_id || null,
                  };
                  if (shouldPlaySoundForMessage(messageToCheck, channel)) {
                    console.log('🔊 Triggering sound playback for polling message:', newestMessage.id);
                    playChatSound(notificationPreferencesRef.current);
                  }
                }
                
                return [...prev, ...uniqueNew].sort(
                  (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
                );
              }
              return prev;
            });
            setTimeout(() => {
              messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
            }, 100);
          }
        }
      } catch {
        // Silently handle polling errors
      }
    }, 2000); // Poll every 2 seconds
  }, [channel, projectId, supabase, teamMembers]);

  const stopPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
      console.log('[Chat] Stopped fallback polling');
    }
  }, []);

  useEffect(() => {
    if (!channel || !hasMoreOlder || loadingOlder) return;
    const el = scrollContainerRef.current;
    const sentinel = loadOlderSentinelRef.current;
    if (!el || !sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || loadingOlder || !hasMoreOlder) return;
        loadOlderMessages();
      },
      { root: el, rootMargin: "200px 0px 0px 0px", threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [channel, hasMoreOlder, loadingOlder, loadOlderMessages]);

  useEffect(() => {
    if (!channel) return;

    let messageSubscription: any = null;
    let subscriptionTimeout: NodeJS.Timeout | null = null;

    const setupSubscription = async () => {
      try {
        await supabase.auth.getSession();

        subscriptionTimeout = setTimeout(() => {
          if (subscriptionStatusRef.current !== 'SUBSCRIBED') {
            startPolling();
          }
        }, 5000);

        messageSubscription = supabase
          .channel(`channel:${channel.id}`, {
            config: {
              broadcast: { self: true }, // Allow receiving our own broadcasts
              presence: { key: userId },
            },
          })
          .on(
            "broadcast",
            { event: "message" },
            (payload) => {
              try {
                const broadcastData = payload.payload;

                if (broadcastData.channel_id !== channel.id) {
                  return;
                }

                // Reset toast flag
                shouldShowNewMessageToastRef.current = false;

                let messageAdded = false;

                setMessages(prev => {
                  if (prev.some(msg => msg.id === broadcastData.message_id)) {
                    return prev;
                  }

                  // Create message object from broadcast data (include attachments for file-upload messages)
                  const newMessage: ChannelMessageWithUser = {
                    id: broadcastData.message_id,
                    channel_id: broadcastData.channel_id,
                    user_id: broadcastData.user_id,
                    content: broadcastData.content ?? "",
                    created_at: broadcastData.created_at,
                    updated_at: broadcastData.created_at,
                    is_deleted: broadcastData.is_deleted || false,
                    is_edited: broadcastData.is_edited || false,
                    parent_id: broadcastData.parent_id || null,
                    ...(Array.isArray(broadcastData.attachments) && broadcastData.attachments.length > 0
                      ? { attachments: broadcastData.attachments }
                      : {}),
                  };

                  if (newMessage.parent_id) {
                    return prev; // Skip thread replies in main view
                  }

                  // Only show toast for messages from other users (recipients, not sender)
                  if (broadcastData.user_id !== userId) {
                    shouldShowNewMessageToastRef.current = true;
                  }

                  const enrichedMessage = enrichMessage(newMessage);
                  lastMessageIdRef.current = enrichedMessage.id;
                  lastBroadcastTimeRef.current = Date.now();
                  
                  messageAdded = true;
                  return [...prev, enrichedMessage];
                });

                // Show context-aware toast for new messages from other users
                if (shouldShowNewMessageToastRef.current) {
                  const sender = teamMembers.find(m => m.user_id === broadcastData.user_id);
                  const senderName = sender?.full_name || sender?.email?.split('@')[0] || 'Someone';
                  const isMention = detectMention(
                    broadcastData.content || '',
                    userId,
                    teamMembers
                  );
                  const isDM = channel.type === 'dm';
                  const hasAttachments = Array.isArray(broadcastData.attachments) && broadcastData.attachments.length > 0;

                  showChatToast({
                    messageId: broadcastData.message_id,
                    channelId: channel.id,
                    channelName: channel.name || 'Direct Message',
                    senderId: broadcastData.user_id,
                    senderName,
                    content: broadcastData.content || '',
                    type: isDM ? 'dm' : isMention ? 'mention' : 'message',
                    hasAttachments,
                    currentUserId: userId,
                    activeChannelId: channel.id,
                    preferences: notificationPreferencesRef.current,
                  });
                }

                // Play sound for new messages from other users (based on preferences)
                // Only play for main messages (not thread replies) from other users
                if (messageAdded && broadcastData.user_id !== userId && !broadcastData.parent_id) {
                  const messageToCheck = {
                    user_id: broadcastData.user_id,
                    content: broadcastData.content || '',
                    parent_id: broadcastData.parent_id || null,
                  };
                  if (shouldPlaySoundForMessage(messageToCheck, channel)) {
                    console.log('🔊 Triggering sound playback for message:', broadcastData.message_id);
                    playChatSound(notificationPreferencesRef.current);
                  }
                }

                setTimeout(() => {
                  messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                }, 100);

                if (broadcastData.user_id !== userId) {
                  updateLastReadAt(channel.id);
                }
              } catch (error) {
                // Silently handle - message will sync via periodic check
              }
            }
          )
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "channel_messages",
              filter: `channel_id=eq.${channel.id}`,
            },
            (payload) => {
              try {
                const newMessage = payload.new as ChannelMessageWithUser;

                if (newMessage.parent_id) {
                  return;
                }

                let messageAdded = false;

                setMessages(prev => {
                  if (prev.some(msg => msg.id === newMessage.id)) {
                    return prev;
                  }
                  const enrichedMessage = enrichMessage(newMessage);
                  lastMessageIdRef.current = enrichedMessage.id;
                  messageAdded = true;
                  return [...prev, enrichedMessage];
                });

                // Play sound for new messages from other users (based on preferences)
                if (messageAdded && newMessage.user_id !== userId && !newMessage.parent_id) {
                  const messageToCheck = {
                    user_id: newMessage.user_id,
                    content: newMessage.content || '',
                    parent_id: newMessage.parent_id || null,
                  };
                  if (shouldPlaySoundForMessage(messageToCheck, channel)) {
                    console.log('🔊 Triggering sound playback for postgres message:', newMessage.id);
                    playChatSound(notificationPreferencesRef.current);
                  }
                }

                setTimeout(() => {
                  messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                }, 100);

                if (newMessage.user_id !== userId) {
                  updateLastReadAt(channel.id);
                }
              } catch (error) {
                // Silently handle - message will sync via periodic check
              }
            }
          )
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "channel_messages",
              filter: `channel_id=eq.${channel.id}`,
            },
            (payload) => {
              try {
                const updatedMessage = payload.new as ChannelMessageWithUser;

                setMessages(prev => prev.map(msg =>
                  msg.id === updatedMessage.id
                    ? { ...msg, ...updatedMessage }
                    : msg
                ));
              } catch (error) {
                // Silently handle update errors
              }
            }
          )
          .on(
            "postgres_changes",
            {
              event: "DELETE",
              schema: "public",
              table: "channel_messages",
              filter: `channel_id=eq.${channel.id}`,
            },
            (payload) => {
              try {
                const deletedMessage = payload.old as ChannelMessageWithUser;
                setMessages(prev => prev.filter(msg => msg.id !== deletedMessage.id));
              } catch (error) {
                // Silently handle delete errors
              }
            }
          )
          .on(
            "broadcast",
            { event: "message_updated" },
            (payload) => {
              try {
                const { message_id, channel_id, content, is_edited, updated_at } = payload.payload as {
                  message_id: string;
                  channel_id: string;
                  content?: string;
                  is_edited?: boolean;
                  updated_at?: string;
                };
                if (channel_id !== channel.id) return;

                setMessages(prev =>
                  prev.map(msg =>
                    msg.id === message_id
                      ? {
                        ...msg,
                        ...(content !== undefined && { content }),
                        ...(is_edited !== undefined && { is_edited }),
                        ...(updated_at !== undefined && { updated_at }),
                      }
                      : msg
                  ));
              } catch {
                // Silently handle
              }
            }
          )
          .on(
            "broadcast",
            { event: "message_deleted" },
            (payload) => {
              try {
                const { message_id, channel_id } = payload.payload as {
                  message_id: string;
                  channel_id: string;
                };
                if (channel_id !== channel.id) return;
                setMessages(prev => prev.filter(msg => msg.id !== message_id));
                setThreadMessage(prev => (prev?.id === message_id ? null : prev));
              } catch {
                // Silently handle
              }
            }
          )
          .on(
            "broadcast",
            { event: "reaction_added" },
            (payload) => {
              try {
                const { message_id, channel_id, user_id, emoji } = payload.payload as {
                  message_id: string;
                  channel_id: string;
                  user_id: string;
                  emoji: string;
                };
                if (channel_id !== channel.id) return;

                // Dispatch immediately so the receiver's UI updates without delay
                window.dispatchEvent(
                  new CustomEvent('reaction-updated', {
                    detail: { messageId: message_id, action: 'added', emoji, userId: user_id },
                  })
                );
              } catch {
                // Silently handle
              }
            }
          )
          .on(
            "broadcast",
            { event: "reaction_removed" },
            (payload) => {
              try {
                const { message_id, channel_id, user_id, emoji } = payload.payload as {
                  message_id: string;
                  channel_id: string;
                  user_id: string;
                  emoji: string;
                };
                if (channel_id !== channel.id) return;

                // Trigger a refresh of reactions for this message
                const event = new CustomEvent('reaction-updated', {
                  detail: { messageId: message_id, action: 'removed', emoji, userId: user_id }
                });
                window.dispatchEvent(event);
              } catch {
                // Silently handle
              }
            }
          )
          .on(
            "broadcast",
            { event: "thread_reply_added" },
            (payload) => {
              try {
                const { parent_message_id, channel_id, reply_id, user_id, created_at } = payload.payload as {
                  parent_message_id: string;
                  channel_id: string;
                  reply_id: string;
                  user_id: string;
                  created_at: string;
                };
                if (channel_id !== channel.id) return;

                // Dispatch immediately so receiver sees reply count update without delay (replier name resolved in message-list from teamMembers)
                window.dispatchEvent(
                  new CustomEvent('thread-reply-updated', {
                    detail: {
                      parentMessageId: parent_message_id,
                      replyId: reply_id,
                      userId: user_id,
                      createdAt: created_at,
                    },
                  })
                );
              } catch {
                // Silently handle
              }
            }
          )
          .subscribe((status, err) => {
            subscriptionStatusRef.current = status as any;

            if (status === 'SUBSCRIBED') {
              if (subscriptionTimeout) clearTimeout(subscriptionTimeout);
              stopPolling();
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              if (subscriptionTimeout) clearTimeout(subscriptionTimeout);
              startPolling();
              if (status !== 'CLOSED') {
                toast({
                  title: "Updates via polling",
                  description: "Real-time isn't available right now. New messages will still appear every few seconds.",
                });
              }
            }
          });
      } catch (error) {
        startPolling();
      }
    };

    setupSubscription();

    return () => {
      if (subscriptionTimeout) clearTimeout(subscriptionTimeout);
      if (messageSubscription) {
        messageSubscription.unsubscribe();
      }
      stopPolling();
      subscriptionStatusRef.current = null;
    };
  }, [channel, supabase, userId, toast, startPolling, stopPolling]);

  useEffect(() => {
    if (!channel) return;

    const typingChannel = supabase.channel(`typing_${channel.id}`);
    realtimeChannelRef.current = typingChannel;

    typingChannel
      .on('broadcast', { event: 'typing' }, (payload: any) => {
        const { user_id, user_name, is_typing } = payload.payload;

        if (user_id === userId) return;

        if (is_typing) {
          setTypingUsers(prev => {
            if (prev.some(u => u.id === user_id)) return prev;
            return [...prev, { id: user_id, name: user_name }];
          });

          const existingTimeout = typingTimeoutRef.current.get(user_id);
          if (existingTimeout) clearTimeout(existingTimeout);

          const timeout = setTimeout(() => {
            setTypingUsers(prev => prev.filter(u => u.id !== user_id));
            typingTimeoutRef.current.delete(user_id);
          }, 3000);

          typingTimeoutRef.current.set(user_id, timeout);
        } else {
          setTypingUsers(prev => prev.filter(u => u.id !== user_id));
          const timeout = typingTimeoutRef.current.get(user_id);
          if (timeout) {
            clearTimeout(timeout);
            typingTimeoutRef.current.delete(user_id);
          }
        }
      })
      .subscribe();

    return () => {
      typingChannel.unsubscribe();
      realtimeChannelRef.current = null;
      typingTimeoutRef.current.forEach(timeout => clearTimeout(timeout));
      typingTimeoutRef.current.clear();
      setTypingUsers([]);
    };
  }, [channel, supabase, userId]);

  const handleTyping = useCallback(() => {
    if (!channel || !realtimeChannelRef.current) return;

    realtimeChannelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        user_id: userId,
        user_name: currentUserName,
        is_typing: true,
      }
    }).catch(() => {
      // Silently handle typing errors
    });
  }, [channel, userId, currentUserName]);

  const stopTyping = useCallback(() => {
    if (!realtimeChannelRef.current) return;

    realtimeChannelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        user_id: userId,
        user_name: currentUserName,
        is_typing: false,
      }
    }).catch(() => {
      // Silently handle typing errors
    });
  }, [userId, currentUserName]);

  const handleSendMessage = async (content: string) => {
    if (!channel || !content.trim()) return;

    const trimmed = content.trim();
    const unreadableCount = countUnreadableCharacters(trimmed);
    console.log("Unreadable characters:", unreadableCount);

    stopTyping();

    const tempId = `temp-${Date.now()}`;
    const optimisticMessage: ChannelMessageWithUser = enrichMessage({
      id: tempId,
      channel_id: channel.id,
      user_id: userId,
      content: trimmed,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_deleted: false,
      is_edited: false,
      parent_id: null,
    });

    setMessages(prev => [...prev, optimisticMessage]);
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);

    // Don't block UI: allow continuous sending; optimistic message is already shown; request runs in background
    (async () => {
      try {
      let accessToken = accessTokenRef.current;
      if (!accessToken) {
        const session = await supabase.auth.getSession();
        accessToken = session.data.session?.access_token || null;
        accessTokenRef.current = accessToken;
      }

      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }

      const rawBase = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000";
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
      const messagesUrl = `${base}/api/projects/${projectId}/chat/messages`;

      const response = await fetch(messagesUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          channelId: channel.id,
          content: trimmed,
        }),
        redirect: "manual",
      });

      // If unauthorized, refresh token and retry once
      if (response.status === 401 && accessToken) {
        accessTokenRef.current = null; // Clear cached token
        const session = await supabase.auth.getSession();
        const newToken = session.data.session?.access_token;
        accessTokenRef.current = newToken || null;

        if (newToken) {
          headers["Authorization"] = `Bearer ${newToken}`;
          const retryResponse = await fetch(messagesUrl, {
            method: "POST",
            headers,
            body: JSON.stringify({
              channelId: channel.id,
              content: trimmed,
            }),
            redirect: "manual",
          });

          if (!retryResponse.ok) {
            // Remove optimistic message on error
            setMessages(prev => prev.filter(msg => msg.id !== tempId));
            let errorMessage = "Failed to send message";
            try {
              const error = await retryResponse.json();
              errorMessage = error.error || error.message || errorMessage;
            } catch {
              errorMessage = `HTTP ${retryResponse.status}: ${retryResponse.statusText}`;
            }
            throw new Error(errorMessage);
          }

          const result = await retryResponse.json();
          const createdMessage = result.data;

          if (createdMessage) {
            setMessages(prev => {
              const filtered = prev.filter(msg => msg.id !== tempId);
              return [...filtered, enrichMessage(createdMessage)];
            });

            lastMessageIdRef.current = createdMessage.id;
            setTimeout(() => {
              messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
            }, 100);
          }
          return;
        }
      }

      if (!response.ok) {
        // Remove optimistic message on error
        setMessages(prev => prev.filter(msg => msg.id !== tempId));
        let errorMessage = "Failed to send message";
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
        } catch {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const result = await response.json();
      const createdMessage = result.data;

      if (createdMessage) {
        setMessages(prev => {
          const filtered = prev.filter(msg => msg.id !== tempId);
          return [...filtered, enrichMessage(createdMessage)];
        });

        lastMessageIdRef.current = createdMessage.id;
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);
      }
      } catch (error) {
      // Remove optimistic message on error
      setMessages(prev => prev.filter(msg => msg.id !== tempId));
      const message = error instanceof Error ? error.message : "Failed to send message";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    }
    })();
  };

  const handleEditMessage = async (messageId: string, content: string) => {
    const trimmed = content.trim();
    const previous = messages.find((m) => m.id === messageId);

    // Optimistic update: show edited content immediately so there's no 2–3 second delay
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, content: trimmed, is_edited: true } : m))
    );

    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;

      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }

      const rawBase = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000";
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
      const url = `${base}/api/projects/${projectId}/chat/messages/${messageId}`;

      const response = await fetch(url, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          content: trimmed,
        }),
      });

      if (!response.ok) {
        let errorMessage = "Failed to edit message";
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
        } catch {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to edit message";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
      // Revert to previous content on failure
      if (previous) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...previous } : m))
        );
      }
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    // Optimistic update: remove from UI immediately so there's no 2–3 second delay
    const removed = messages.find((m) => m.id === messageId);
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    if (threadMessage?.id === messageId) setThreadMessage(null);

    try {
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;

      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }

      const rawBase = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000";
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
      const url = `${base}/api/projects/${projectId}/chat/messages/${messageId}`;

      const response = await fetch(url, {
        method: "DELETE",
        headers,
      });

      if (!response.ok) {
        let errorMessage = "Failed to delete message";
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
        } catch {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        // Restore message on failure
        if (removed) {
          setMessages((prev) => [...prev, removed].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));
        }
        throw new Error(errorMessage);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete message";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
      // Restore message on network/other error
      if (removed) {
        setMessages((prev) => [...prev, removed].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));
      }
    }
  };

  if (!channel) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-50">
        <div className="text-center text-muted-foreground max-w-md px-6">
          <div className="h-24 w-24 bg-muted/30 rounded-full flex items-center justify-center mx-auto mb-6 ring-1 ring-border/50">
            <MessageCircle className="h-10 w-10 opacity-50" />
          </div>
          <h3 className="text-2xl font-semibold mb-3 tracking-tight text-foreground">Welcome to Chat</h3>
          <p className="text-[#7c8595] leading-relaxed">
            Select a channel from the sidebar to start chatting with your team, or create a new channel to start a conversation.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex bg-[#ffffff] overflow-hidden">
      <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
        <div className="flex-shrink-0">
          <RoomHeader
            channel={channel}
            userId={userId}
            isOwner={isOwner}
            teamMembers={teamMembers}
            isOnline={isOnline}
            onChannelUpdated={onChannelUpdated}
            onChannelStarred={onChannelStarred}
          />
        </div>

        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-y-auto flex flex-col-reverse"
        >
          {hasMoreOlder && (
            <div
              ref={loadOlderSentinelRef}
              className="px-6 py-3 flex justify-center min-h-[40px]"
            >
              {loadingOlder ? (
                <span className="text-xs text-muted-foreground">Loading older messages…</span>
              ) : (
                <button
                  type="button"
                  className="text-xs text-[#5b6b85] hover:text-[#155dfc] underline-offset-2 hover:underline transition-colors"
                  onClick={() => loadOlderMessages()}
                >
                  Load older messages
                </button>
              )}
            </div>
          )}
          <MessageList
            messages={messages}
            loading={loading}
            userId={userId}
            projectId={projectId}
            teamMembers={teamMembers}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            onReplyInThread={(message: ChannelMessageWithUser) => setThreadMessage(message)}
            onCardClick={handleCardClick}
            messagesEndRef={messagesEndRef}
            onThreadReplySent={handleThreadReplySent}
            scrollContainerRef={scrollContainerRef}
          />
        </div>

        {typingUsers.length > 0 && (
          <div className="flex-shrink-0 border-t border-[#e2e5e9]">
            <TypingIndicator users={typingUsers} />
          </div>
        )}

        <div className="flex-shrink-0">
          <MessageComposer
            onSendMessage={handleSendMessage}
            onTyping={handleTyping}
            onFilesUploaded={(messages) => {
              if (messages.length === 0 || !channel?.id) return;
              const forThisChannel = messages.filter((m) => (m.channel_id ?? channel.id) === channel.id);
              if (forThisChannel.length === 0) return;
              const enriched = forThisChannel.map((m) => {
                const out = enrichMessage(m);
                return { ...out, attachments: out.attachments ?? m.attachments ?? [] };
              });
              setMessages((prev) => {
                const byId = new Map(prev.map((m) => [m.id, m]));
                enriched.forEach((m) => byId.set(m.id, m));
                return Array.from(byId.values()).sort(
                  (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
                );
              });
              const lastId = enriched[enriched.length - 1]?.id;
              if (lastId) lastMessageIdRef.current = lastId;
              setTimeout(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
              }, 100);
            }}
            sending={sending}
            channel={channel}
            teamMembers={teamMembers}
            projectId={projectId}
            userId={userId}
          />
        </div>
      </div>

      {threadMessage && (
        <ThreadPanel
          parentMessage={threadMessage}
          onClose={() => setThreadMessage(null)}
          userId={userId}
          projectId={projectId}
          teamMembers={teamMembers}
          getAccessToken={getAccessTokenForThread}
          onReplySent={handleThreadReplySentCallback}
        />
      )}
    </div>
  );
}
