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
import { MessageCircle } from "lucide-react";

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
}

export function RoomView({
  channel,
  projectId,
  userId,
  isOwner,
  teamMembers,
  isOnline = () => false,
  onChannelUpdated,
}: RoomViewProps) {
  const [messages, setMessages] = useState<ChannelMessageWithUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [threadMessage, setThreadMessage] = useState<ChannelMessageWithUser | null>(null);
  const [typingUsers, setTypingUsers] = useState<Array<{ name: string; id: string }>>([]);
  const typingTimeoutRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const realtimeChannelRef = useRef<any>(null);
  const { toast } = useToast();
  const router = useRouter();
  const supabase = createClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const accessTokenRef = useRef<string | null>(null);
  const updateThreadMetadataRef = useRef<((parentMessageId: string, replyCount: number, replierName?: string) => void) | null>(null);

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

  const loadMessages = useCallback(async () => {
    if (!channel) return;

    setLoading(true);
    try {
      // Use cached token if available, otherwise fetch and cache. Never call API without a token.
      let accessToken = accessTokenRef.current;
      if (!accessToken) {
        const session = await supabase.auth.getSession();
        accessToken = session.data.session?.access_token || null;
        accessTokenRef.current = accessToken;
      }
      if (!accessToken) {
        setLoading(false);
        return; // Skip request when no session — avoids 401 from "No authorization token provided"
      }

      const rawBase =
        process.env.NEXT_PUBLIC_BACKEND_URL ||
        process.env.NEXT_PUBLIC_BASE_URL ||
        "http://localhost:5000";
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
      const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${channel.id}/messages`;

      const doFetch = (token: string) => {
        const headers: HeadersInit = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        };
        return fetch(apiUrl, { method: "GET", headers });
      };

      let response = await doFetch(accessToken);

      // On 401, refresh session and retry once (handles expired token or stale cache)
      if (response.status === 401) {
        accessTokenRef.current = null;
        const session = await supabase.auth.getSession();
        const newToken = session.data.session?.access_token || null;
        accessTokenRef.current = newToken;
        if (newToken) {
          response = await doFetch(newToken);
        }
      }

      if (!response.ok) {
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

      // Update last message ID and broadcast time for sync
      if (enrichedMessages.length > 0) {
        lastMessageIdRef.current = enrichedMessages[enrichedMessages.length - 1].id;
        lastBroadcastTimeRef.current = Date.now(); // Reset sync timer when messages load
      }

      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load messages";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [channel, projectId, supabase, teamMembers, userId, toast]);

  useEffect(() => {
    if (!channel) {
      setMessages([]);
      return;
    }

    loadMessages();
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

            const rawBase =
              process.env.NEXT_PUBLIC_BACKEND_URL ||
              process.env.NEXT_PUBLIC_BASE_URL ||
              "http://localhost:5000";
            const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
            const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${channel.id}/messages`;
            const doFetch = (token: string) =>
              fetch(apiUrl, {
                method: "GET",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              });

            let response = await doFetch(accessToken);
            if (response.status === 401) {
              accessTokenRef.current = null;
              const session = await supabase.auth.getSession();
              const newToken = session.data.session?.access_token || null;
              accessTokenRef.current = newToken;
              if (newToken) response = await doFetch(newToken);
            }

            if (response.ok) {
              const data = await response.json();
              const allMessages = data.messages || [];
              const lastMessageIndex = allMessages.findIndex((m: any) => m.id === lastMessageIdRef.current);

              if (lastMessageIndex >= 0 && lastMessageIndex < allMessages.length - 1) {
                const newMessages = allMessages.slice(lastMessageIndex + 1);
                const enrichedNewMessages = newMessages.map(enrichMessage);

                setMessages(prev => {
                  const existingIds = new Set(prev.map((m: ChannelMessageWithUser) => m.id));
                  const uniqueNew = enrichedNewMessages.filter((m: ChannelMessageWithUser) => !existingIds.has(m.id));
                  if (uniqueNew.length > 0) {
                    lastMessageIdRef.current = uniqueNew[uniqueNew.length - 1].id;
                    lastBroadcastTimeRef.current = Date.now();
                    return [...prev, ...uniqueNew];
                  }
                  return prev;
                });

                setTimeout(() => {
                  messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                }, 100);
              }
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

        const rawBase =
          process.env.NEXT_PUBLIC_BACKEND_URL ||
          process.env.NEXT_PUBLIC_BASE_URL ||
          "http://localhost:5000";
        const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
        const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${channel.id}/messages`;
        const doFetch = (token: string) =>
          fetch(apiUrl, {
            method: "GET",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          });

        let response = await doFetch(accessToken);
        if (response.status === 401) {
          accessTokenRef.current = null;
          const session = await supabase.auth.getSession();
          const newToken = session.data.session?.access_token || null;
          accessTokenRef.current = newToken;
          if (newToken) response = await doFetch(newToken);
        }

        if (response.ok) {
          const data = await response.json();
          const newMessages = data.messages || [];

          if (newMessages.length > 0) {
            const lastMessage = newMessages[newMessages.length - 1];
            if (lastMessage.id !== lastMessageIdRef.current) {
              setMessages(newMessages.map(enrichMessage));
              lastMessageIdRef.current = lastMessage.id;
              setTimeout(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
              }, 100);
            }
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

                setMessages(prev => {
                  if (prev.some(msg => msg.id === broadcastData.message_id)) {
                    return prev;
                  }

                  // Create message object from broadcast data
                  const newMessage: ChannelMessageWithUser = {
                    id: broadcastData.message_id,
                    channel_id: broadcastData.channel_id,
                    user_id: broadcastData.user_id,
                    content: broadcastData.content,
                    created_at: broadcastData.created_at,
                    updated_at: broadcastData.created_at,
                    is_deleted: broadcastData.is_deleted || false,
                    is_edited: broadcastData.is_edited || false,
                    parent_id: broadcastData.parent_id || null,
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
                  return [...prev, enrichedMessage];
                });

                // Show toast only for new messages from other users (outside setState to avoid React error)
                if (shouldShowNewMessageToastRef.current) {
                  toast({
                    title: "New Message",
                    description: "New Message arrived. Check your inbox!",
                  });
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

                setMessages(prev => {
                  if (prev.some(msg => msg.id === newMessage.id)) {
                    return prev;
                  }
                  const enrichedMessage = enrichMessage(newMessage);
                  lastMessageIdRef.current = enrichedMessage.id;
                  return [...prev, enrichedMessage];
                });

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

    stopTyping();

    const tempId = `temp-${Date.now()}`;
    const optimisticMessage: ChannelMessageWithUser = enrichMessage({
      id: tempId,
      channel_id: channel.id,
      user_id: userId,
      content: content.trim(),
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

    // Don't block UI - send in background, user can continue typing
    setSending(true);
    try {
      // Get access token (cached or fresh) - this is the key optimization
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
          content: content.trim(),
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
              content: content.trim(),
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
      // Prevent error from propagating and causing page reload
    } finally {
      setSending(false);
    }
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
    <div className="flex-1 min-h-0 flex bg-white overflow-hidden">
      <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
        <div className="flex-shrink-0">
          <RoomHeader
            channel={channel}
            userId={userId}
            isOwner={isOwner}
            teamMembers={teamMembers}
            isOnline={isOnline}
            onChannelUpdated={onChannelUpdated}
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col-reverse">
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
          onReplySent={(parentMessageId, replyCount) => {
            // Update thread metadata optimistically when reply is sent
            // First try to get the update function from MessageList
            const updateFn = (handleThreadReplySent as any).updateThreadMetadata;
            if (updateFn) {
              const replier = teamMembers.find(tm => tm.user_id === userId);
              const replierName = replier?.full_name || replier?.email?.split('@')[0];
              updateFn(parentMessageId, replyCount, replierName);
            } else if (updateThreadMetadataRef.current) {
              // Fallback to ref if available
              const replier = teamMembers.find(tm => tm.user_id === userId);
              const replierName = replier?.full_name || replier?.email?.split('@')[0];
              updateThreadMetadataRef.current(parentMessageId, replyCount, replierName);
            }
          }}
        />
      )}
    </div>
  );
}
