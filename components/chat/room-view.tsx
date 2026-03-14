"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import { ChatChannelWithMembers, ChannelMessageWithUser } from "@/lib/types/chat.types";
import { RoomHeader } from "./room-header";
import { MessageList } from "./message-list";
import { MessageComposer } from "./message-composer";
import { ThreadPanel } from "./thread-panel";
import { TypingIndicator } from "./typing-indicator";
import { TaskCreatedConfirmation, type CreatedTaskData } from "./task-created-confirmation";
import { useTasks } from "@/hooks/use-tasks";
import { useToast } from "@/hooks/use-toast";
import { MessageCircle } from "lucide-react";
import {
  shouldPlayChatAudio,
  hasAnyChatSoundEnabled,
  playChatSound,
} from "@/lib/notifications/notification-helpers";
import { truncateMessage } from "@/lib/notifications/chat-notification-service";
import {
  isDocumentHidden,
  showChatBrowserNotification,
} from "@/lib/notifications/browser-notifications";
import type { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { useNotificationPreferences } from "@/hooks/use-notification-preferences";
import { useChannelPermissions } from "@/hooks/use-channel-permissions";
import type { ChannelPermissionKey } from "@/lib/permissions/chat-channel-permissions";
import {
  getMessagesCacheKey,
  getCachedMessages,
  setCachedMessages,
} from "@/lib/chat/cache";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string | null;
  is_owner?: boolean;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
  availability?: Record<string, { enabled: boolean; start: string; end: string }>;
}

interface RoomViewProps {
  channel: ChatChannelWithMembers | null;
  projectId: string;
  userId: string;
  isOwner: boolean;
  teamMembers: TeamMember[];
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
  onChannelUpdated?: () => void;
  can?: (permission: string) => boolean;
  /** Per-channel permission overrides for the current user (from project_members.permissions.channel_permissions). When set, chat actions (e.g. delete message) respect these. */
  channelPermissions?: Record<string, Record<string, boolean>> | null;
}

export function RoomView({
  channel,
  projectId,
  userId,
  isOwner,
  teamMembers,
  isOnline = () => false,
  getUserPresence = () => undefined,
  onChannelUpdated,
  can = () => true,
  channelPermissions = null,
}: RoomViewProps) {
  const [messages, setMessages] = useState<ChannelMessageWithUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [sendingCount, setSendingCount] = useState(0);
  const [threadMessage, setThreadMessage] = useState<ChannelMessageWithUser | null>(null);
  const [creatingTaskForMessageId, setCreatingTaskForMessageId] = useState<string | null>(null);
  const [confirmedTask, setConfirmedTask] = useState<CreatedTaskData | null>(null);
  const [typingUsers, setTypingUsers] = useState<Array<{ name: string; id: string }>>([]);
  const typingTimeoutRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const realtimeChannelRef = useRef<any>(null);
  const pendingOptimisticIdsRef = useRef<string[]>([]);
  const { data: preferences } = useNotificationPreferences(userId);
  const preferencesRef = useRef<NotificationPreferences | null>(null);
  preferencesRef.current = preferences ?? null;
  const { toast } = useToast();
  const router = useRouter();
  const supabase = createClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastReadAtRef = useRef<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMessagesInFlightRef = useRef(false);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [newMessageCount, setNewMessageCount] = useState(0);
  const { addTask, editTask } = useTasks(userId);

  const handleCreateTaskFromMessage = useCallback(async (msg: ChannelMessageWithUser) => {
    if (creatingTaskForMessageId) return; // prevent double-clicks
    setCreatingTaskForMessageId(msg.id);

    // Gather surrounding context (5 before + 5 after)
    const idx = messages.findIndex((m) => m.id === msg.id);
    const start = Math.max(0, idx === -1 ? 0 : idx - 5);
    const end = Math.min(messages.length, idx === -1 ? messages.length : idx + 6);
    const contextMessages = messages.slice(start, end);

    try {
      const response = await fetch("/api/parse-chat-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg.content,
          sender_id: msg.user_id,
          context: contextMessages.map((m) => ({
            content: m.content,
            user_name: m.user_name,
            created_at: m.created_at,
          })),
          team_members: teamMembers.map((m) => ({
            id: m.user_id,
            name: m.full_name || m.email?.split("@")[0],
          })),
        }),
      });

      const data = await response.json();
      if (data.error && !data.title) throw new Error(data.error);

      const title = data.title || msg.content.slice(0, 80) || "New task";
      const deadline = data.deadline || undefined;
      const assigneeId = data.assigned_to;
      const assigneeMember = assigneeId
        ? teamMembers.find((m) => m.user_id === assigneeId)
        : undefined;

      const assigneeInfo = assigneeMember
        ? {
          id: assigneeMember.user_id,
          name: assigneeMember.full_name || assigneeMember.email?.split("@")[0] || "User",
          avatar: assigneeMember.avatar_url,
        }
        : undefined;

      const taskId = addTask(title, deadline, assigneeInfo);

      setConfirmedTask({
        taskId,
        title,
        description: data.description || undefined,
        deadline,
        assigneeId: assigneeInfo?.id,
        assigneeName: assigneeInfo?.name,
        assigneeAvatar: assigneeInfo?.avatar,
      });
    } catch {
      toast({
        title: "Could not create task",
        description: "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setCreatingTaskForMessageId(null);
    }
  }, [creatingTaskForMessageId, messages, teamMembers, addTask, toast]);

  const globalCanForChannel = useCallback(
    (key: ChannelPermissionKey) => can(key),
    [can]
  );

  const memberChannelOverrides = channel && channelPermissions?.[channel.id] ? channelPermissions[channel.id] : null;

  const { channelCan } = useChannelPermissions({
    channelId: channel?.id ?? null,
    projectId,
    userId,
    isOwner,
    globalCan: globalCanForChannel,
    memberChannelOverrides: memberChannelOverrides ?? null,
  });

  const handleCardClick = useCallback(async (cardNumber: number) => {
    try {
      const { data: video, error } = await supabase
        .from("videos")
        .select("id, column_id")
        .eq("project_id", projectId)
        .eq("video_number", cardNumber)
        .maybeSingle();

      if (error || !video) {
        toast({
          title: "Card not found",
          description: `Could not find #video${cardNumber}`,
          variant: "destructive",
        });
        return;
      }

      router.push(`/board?video=${video.id}`);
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

  const loadMessages = useCallback(async (options?: { silent?: boolean }) => {
    if (!channel) return;
    if (loadMessagesInFlightRef.current) return;
    loadMessagesInFlightRef.current = true;
    if (!options?.silent) {
      setLoading(true);
    }
    try {
      const { data, error } = await supabase
        .from("channel_messages")
        .select("*")
        .eq("channel_id", channel.id)
        .eq("is_deleted", false)
        .is("parent_id", null)
        .order("created_at", { ascending: true });

      if (error) throw error;

      const enrichedMessages: ChannelMessageWithUser[] = (data || []).map(
        (msg) => {
          const member = teamMembers.find((tm) => tm.user_id === msg.user_id);
          return {
            ...msg,
            user_name:
              member?.full_name ||
              member?.email?.split("@")[0] ||
              "Unknown User",
            user_email: member?.email,
            user_role: member?.role ?? undefined,
            user_avatar_url: member?.avatar_url || undefined,
          };
        }
      );

      setMessages(enrichedMessages);

      const cacheKey = getMessagesCacheKey({
        projectId,
        channelId: channel.id,
      });
      setCachedMessages(cacheKey, enrichedMessages);

      // Mark as read - these may fail if tables don't exist yet, that's OK
      try {
        await supabase
          .from("channel_members")
          .update({ last_read_at: new Date().toISOString() })
          .eq("channel_id", channel.id)
          .eq("user_id", userId);
      } catch (e) {
        // channel_members table may not exist
      }

      try {
        await supabase
          .from("chat_inbox")
          .update({ read: true })
          .eq("channel_id", channel.id)
          .eq("user_id", userId)
          .eq("read", false);
      } catch (e) {
        // chat_inbox table may not exist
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
      loadMessagesInFlightRef.current = false;
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }, [channel, supabase, teamMembers, userId, toast]);

  // Re-enrich messages when teamMembers updates (fixes "Unknown User" race condition)
  useEffect(() => {
    if (teamMembers.length === 0 || messages.length === 0) return;
    const hasUnknown = messages.some((m) => m.user_name === "Unknown User");
    if (!hasUnknown) return;
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.user_name !== "Unknown User") return msg;
        const member = teamMembers.find((tm) => tm.user_id === msg.user_id);
        if (!member) return msg;
        return {
          ...msg,
          user_name:
            member.full_name ||
            member.email?.split("@")[0] ||
            "Unknown User",
          user_email: member.email,
          user_role: member.role ?? msg.user_role,
          user_avatar_url: member.avatar_url || undefined,
        };
      })
    );
  }, [teamMembers]);

  useEffect(() => {
    if (!channel) {
      setMessages([]);
      pendingOptimisticIdsRef.current = [];
      lastReadAtRef.current = null;
      setNewMessageCount(0);
      return;
    }

    // Capture lastReadAt once when switching channels
    const membership = channel.members?.find((m: any) => m.user_id === userId);
    lastReadAtRef.current = membership?.last_read_at || null;

    pendingOptimisticIdsRef.current = [];
    setNewMessageCount(0);

    const cacheKey = getMessagesCacheKey({
      projectId,
      channelId: channel.id,
    });
    const cached = getCachedMessages(cacheKey);
    if (cached) {
      setMessages(cached);
      setLoading(false);
      // Refresh in the background without showing a loading state
      loadMessages({ silent: true });
    } else {
      // No cache yet – perform a full load with loading state
      loadMessages();
    }
  }, [channel?.id, projectId, userId, loadMessages]);

  // Re-enrich messages when teamMembers updates (names/avatars can arrive late or change).
  // IMPORTANT: only depend on teamMembers to avoid setState -> effect -> setState loops.
  useEffect(() => {
    if (teamMembers.length === 0 || messages.length === 0) return;

    // Only consider messages for which we actually have a team member to enrich from.
    const hasEnrichable = messages.some((m) => {
      const member = teamMembers.find((tm) => tm.user_id === m.user_id);
      if (!member) return false;
      return m.user_name === "Unknown User" || !m.user_avatar_url;
    });
    if (!hasEnrichable) return;

    setMessages((prev) =>
      prev.map((msg) => {
        const member = teamMembers.find((tm) => tm.user_id === msg.user_id);
        if (!member) return msg;
        const nextAvatar = member.avatar_url || undefined;
        const nextName =
          member.full_name ||
          member.email?.split("@")[0] ||
          msg.user_name ||
          "Unknown User";

        // If nothing actually changes for this message, return it as-is to minimize churn.
        if (
          msg.user_name === nextName &&
          msg.user_email === member.email &&
          msg.user_role === member.role &&
          msg.user_avatar_url === nextAvatar
        ) {
          return msg;
        }

        return {
          ...msg,
          user_name: nextName,
          user_email: member.email ?? msg.user_email,
          user_role: member.role ?? msg.user_role,
          user_avatar_url: nextAvatar,
        };
      })
    );
  }, [teamMembers]);

  useEffect(() => {
    if (!channel) return;

    const handleIncomingMessage = (baseMessage: ChannelMessageWithUser) => {
      const newMessage = baseMessage;

      if (newMessage.parent_id) {
        // Thread reply: play sound when chat_audio_replies is on (no main-feed toast)
        if (newMessage.user_id !== userId) {
          const currentUserMembership = channel.members?.find((m: { user_id?: string }) => m.user_id === userId);
          const isStarredChannel = currentUserMembership?.is_starred === true;
          const messageContext = {
            isDirectMessage: channel.type === "dm",
            isMentioned: false,
            isReply: true,
            isStarredChannel,
            isOwnMessage: false,
          };
          const prefs = preferencesRef.current;
          if (
            prefs &&
            hasAnyChatSoundEnabled(prefs) &&
            shouldPlayChatAudio(messageContext, prefs)
          ) {
            playChatSound(prefs, { forChat: true });
          }
        }
        return;
      }

      const member = teamMembers.find(tm => tm.user_id === newMessage.user_id);
      const enrichedMessage: ChannelMessageWithUser = {
        ...newMessage,
        user_name:
          member?.full_name || member?.email?.split("@")[0] || "Unknown User",
        user_email: member?.email,
        user_role: member?.role || undefined,
        user_avatar_url: member?.avatar_url || undefined,
      };

      const isOwnMessage = newMessage.user_id === userId;
      setMessages((prev) => {
        // If we already have this message id, don't add a duplicate (handles both broadcast + postgres_changes).
        if (prev.some((m) => m.id === enrichedMessage.id)) {
          // For our own optimistic message, replace the temporary entry if still present.
          if (isOwnMessage) {
            return prev.map((m) => (m.id === enrichedMessage.id ? enrichedMessage : m));
          }
          return prev;
        }

        const toRemove = isOwnMessage ? pendingOptimisticIdsRef.current.shift() : undefined;
        if (toRemove) {
          return prev.filter((m) => m.id !== toRemove).concat(enrichedMessage);
        }
        return [...prev, enrichedMessage];
      });

      if (newMessage.user_id === userId) {
        // Own messages always scroll to bottom
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);
        setNewMessageCount(0);
      } else {
        const el = scrollContainerRef.current;
        const atBottom = el ? Math.abs(el.scrollTop) < 50 : true;
        if (atBottom) {
          setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
          }, 100);
        } else {
          setNewMessageCount(prev => prev + 1);
        }
      }

      if (newMessage.user_id !== userId) {
        const senderName = member?.full_name || member?.email?.split("@")[0] || "Someone";
        const channelName = channel.name || (channel.type === "dm" ? "Direct Message" : "Channel");
        const content = (newMessage.content as string) || "";
        const hasAttachments = Array.isArray(newMessage.attachments) && newMessage.attachments.length > 0;
        const title = channel.type === "dm" ? "New Direct Message" : "New Message";
        const description =
          channel.type === "dm"
            ? hasAttachments
              ? `${senderName} sent you an attachment`
              : `${senderName}: ${truncateMessage(content)}`
            : hasAttachments
              ? `${senderName} sent an attachment in #${channelName}`
              : `${senderName} in #${channelName}: ${truncateMessage(content)}`;
        const prefs = preferencesRef.current;
        const chatDesktopEnabled = prefs?.chat_desktop_enabled !== false;
        const showNative = chatDesktopEnabled && isDocumentHidden();
        if (showNative) {
          showChatBrowserNotification(title, description);
        } else {
          toast({ title, description });
        }
        const currentUserMembership = channel.members?.find((m: { user_id?: string }) => m.user_id === userId);
        const isStarredChannel = currentUserMembership?.is_starred === true;
        const messageContext = {
          isDirectMessage: channel.type === "dm",
          isMentioned: false,
          isReply: false,
          isStarredChannel,
          isOwnMessage: false,
        };
        if (
          prefs &&
          hasAnyChatSoundEnabled(prefs) &&
          shouldPlayChatAudio(messageContext, prefs)
        ) {
          playChatSound(prefs, { forChat: true });
        }
        void Promise.resolve(
          supabase
            .from("channel_members")
            .update({ last_read_at: new Date().toISOString() })
            .eq("channel_id", channel.id)
            .eq("user_id", userId)
        ).catch(() => { }); // Ignore if table doesn't exist
      }
    };

    // Consolidated realtime channel for messages and broadcast
    const unifiedChannel = supabase
      .channel(`chat_room_${channel.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "channel_messages",
          filter: `channel_id=eq.${channel.id}`,
        },
        (payload) => {
          handleIncomingMessage(payload.new as ChannelMessageWithUser);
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
          const updatedMessage = payload.new as ChannelMessageWithUser;
          if (updatedMessage.is_deleted) {
            setMessages((prev) => prev.filter((msg) => msg.id !== updatedMessage.id));
            return;
          }
          setMessages((prev) => prev.map(msg =>
            msg.id === updatedMessage.id
              ? { ...msg, ...updatedMessage }
              : msg
          ));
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
          const deletedMessage = payload.old as ChannelMessageWithUser;
          setMessages(prev => prev.filter(msg => msg.id !== deletedMessage.id));
        }
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("Message subscription issue - status:", status);
          toast({
            title: "Connection issue",
            description: "Chat may not update in real-time. Try refreshing.",
            variant: "destructive",
          });
        }
      });

    // Also subscribe to fast broadcast channel used by the backend for new messages.
    const broadcastChannel = supabase
      .channel(`channel:${channel.id}`)
      .on("broadcast", { event: "message" }, (payload: any) => {
        const p = payload?.payload;
        if (!p || !p.message_id) return;
        const base: ChannelMessageWithUser = {
          id: p.message_id,
          channel_id: p.channel_id ?? channel.id,
          user_id: p.user_id,
          content: p.content,
          parent_id: p.parent_id ?? null,
          is_edited: Boolean(p.is_edited),
          is_deleted: Boolean(p.is_deleted),
          created_at: p.created_at,
          updated_at: p.created_at,
          attachments: p.attachments,
        };
        handleIncomingMessage(base);
      })
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("Broadcast subscription issue - status:", status);
          toast({
            title: "Connection issue",
            description: "Chat may not update in real-time. Try refreshing.",
            variant: "destructive",
          });
        }
      });

    return () => {
      unifiedChannel.unsubscribe();
      broadcastChannel.unsubscribe();
    };
  }, [channel, supabase, teamMembers, userId]);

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
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("Typing subscription issue - status:", status);
        }
      });

    return () => {
      typingChannel.unsubscribe();
      realtimeChannelRef.current = null;
      typingTimeoutRef.current.forEach(timeout => clearTimeout(timeout));
      typingTimeoutRef.current.clear();
      setTypingUsers([]);
    };
  }, [channel, supabase, teamMembers, userId]);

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
    }).catch((err: any) => console.error('Error sending typing status:', err));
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
    }).catch((err: any) => console.error('Error sending typing stop:', err));
  }, [userId, currentUserName]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    // flex-col-reverse: scrollTop near 0 means at bottom
    const atBottom = Math.abs(el.scrollTop) < 50;
    setIsAtBottom(atBottom);
    if (atBottom) {
      setNewMessageCount(0);
    }
  }, []);

  const handleSendMessage = async (content: string) => {
    if (!channel || !content.trim()) return;

    stopTyping();

    const trimmed = content.trim();
    const tempId = `opt-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const currentUser = teamMembers.find((m) => m.user_id === userId);
    const optimisticMessage: ChannelMessageWithUser = {
      id: tempId,
      channel_id: channel.id,
      user_id: userId,
      content: trimmed,
      parent_id: null,
      is_edited: false,
      is_deleted: false,
      created_at: now,
      updated_at: now,
      user_name: currentUserName,
      user_email: currentUser?.email,
      user_role: currentUser?.role || undefined,
      user_avatar_url: currentUser?.avatar_url ?? undefined,
    };

    pendingOptimisticIdsRef.current.push(tempId);
    setMessages((prev) => [...prev, optimisticMessage]);
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);

    setSendingCount((c) => c + 1);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/chat/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: channel.id,
          content: trimmed,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || err.message || "Failed to send message");
      }
    } catch (error) {
      pendingOptimisticIdsRef.current = pendingOptimisticIdsRef.current.filter((id) => id !== tempId);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      const message = error instanceof Error ? error.message : "Failed to send message";
      console.error("Error sending message:", message);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSendingCount((c) => Math.max(0, c - 1));
    }
  };

  const handleEditMessage = async (messageId: string, content: string) => {
    const trimmed = content.trim();
    try {
      const { error } = await supabase
        .from("channel_messages")
        .update({
          content: trimmed,
          is_edited: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", messageId)
        .eq("user_id", userId);

      if (error) throw error;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
              ...m,
              content: trimmed,
              is_edited: true,
              updated_at: new Date().toISOString(),
            }
            : m
        )
      );
    } catch (error) {
      console.error("Error editing message:", error);
      toast({
        title: "Error",
        description: "Failed to edit message",
        variant: "destructive",
      });
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    const removedMessage = messages.find((m) => m.id === messageId);
    if (!removedMessage) return;

    // Optimistic update: remove message from UI immediately for instant feedback
    setMessages((prev) => prev.filter((m) => m.id !== messageId));

    const revert = () => {
      setMessages((prev) =>
        [...prev, removedMessage].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        )
      );
    };

    try {
      const { data, error } = await supabase
        .from("channel_messages")
        .update({
          is_deleted: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", messageId)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        revert();
        toast({
          title: "Error",
          description: "Message could not be deleted. You can only delete your own messages.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Message deleted",
        variant: "default",
      });
    } catch (error) {
      console.error("Error deleting message:", error);
      revert();
      toast({
        title: "Error",
        description: "Failed to delete message",
        variant: "destructive",
      });
    }
  };

  if (!channel) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white">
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
            getUserPresence={getUserPresence}
            onChannelUpdated={onChannelUpdated}
            projectId={projectId}
            globalCan={can}
          />
        </div>

        <div className="relative flex-1 min-h-0">
          <div ref={scrollContainerRef} className="h-full overflow-y-auto flex flex-col-reverse" onScroll={handleScroll}>
            <MessageList
              messages={messages}
              loading={loading}
              userId={userId}
              projectId={projectId}
              teamMembers={teamMembers.map((m) => ({
                ...m,
                role: m.role ?? undefined,
                full_name: m.full_name ?? undefined,
                avatar_url: m.avatar_url ?? undefined,
              }))}
              onEditMessage={handleEditMessage}
              onDeleteMessage={handleDeleteMessage}
              onReplyInThread={(message: ChannelMessageWithUser) => setThreadMessage(message)}
              onCreateTask={handleCreateTaskFromMessage}
              creatingTaskForMessageId={creatingTaskForMessageId}
              onCardClick={handleCardClick}
              messagesEndRef={messagesEndRef}
              isOnline={isOnline}
              getUserPresence={getUserPresence}
              channelCan={channelCan}
              channelName={channel.name ?? undefined}
              lastReadAt={lastReadAtRef.current}
            />
          </div>
          {newMessageCount > 0 && !isAtBottom && (
            <button
              onClick={() => {
                messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
                setNewMessageCount(0);
              }}
              className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 bg-blue-600 text-white text-sm font-medium px-4 py-2 rounded-full shadow-lg hover:bg-blue-700 transition-colors flex items-center gap-2 cursor-pointer"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
              </svg>
              {newMessageCount} new message{newMessageCount !== 1 ? 's' : ''}
            </button>
          )}
        </div>

        {typingUsers.length > 0 && (
          <div className="flex-shrink-0">
            <TypingIndicator users={typingUsers} />
          </div>
        )}

        <div className="flex-shrink-0">
          <MessageComposer
            onSendMessage={handleSendMessage}
            onTyping={handleTyping}
            sending={sendingCount > 0}
            channel={channel}
            teamMembers={teamMembers}
            projectId={projectId}
            userId={userId}
            channelCan={channelCan}
          />
        </div>
      </div>

      {threadMessage && (
        <ThreadPanel
          parentMessage={threadMessage}
          onClose={() => setThreadMessage(null)}
          userId={userId}
          projectId={projectId}
          teamMembers={teamMembers.map((m) => ({
            ...m,
            role: m.role || undefined,
            full_name: m.full_name || undefined,
          }))}
        />
      )}

      <TaskCreatedConfirmation
        open={!!confirmedTask}
        onOpenChange={(open) => { if (!open) setConfirmedTask(null); }}
        task={confirmedTask}
        teamMembers={teamMembers}
        onUpdate={editTask}
      />
    </div>
  );
}
