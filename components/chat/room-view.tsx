"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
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
import { MessageSquare, Plus } from "lucide-react";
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
import { useAuth } from "@/contexts/auth-context";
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
  /** When set (e.g. search or inbox open), scroll to this message and highlight after load. */
  jumpToMessage?: { messageId: string; token: number } | null;
  onJumpHandled?: () => void;
  onCreateDM?: (userId: string) => void;
  onCreateChannel?: () => void;
  mobileMenuTrigger?: React.ReactNode;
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
  jumpToMessage = null,
  onJumpHandled,
  onCreateDM,
  onCreateChannel,
  mobileMenuTrigger,
}: RoomViewProps) {
  const [messages, setMessages] = useState<ChannelMessageWithUser[]>([]);
  const [initialLoading, setInitialLoading] = useState(false);
  const [highlightMessageId, setHighlightMessageId] = useState<string | null>(null);
  const [channelFetchNonce, setChannelFetchNonce] = useState(0);
  const [sendingCount, setSendingCount] = useState(0);
  const [threadMessage, setThreadMessage] = useState<ChannelMessageWithUser | null>(null);
  const [latestThreadReply, setLatestThreadReply] = useState<{ parentId: string; replierName?: string; repliedAt: string } | null>(null);
  const [creatingTaskForMessageId, setCreatingTaskForMessageId] = useState<string | null>(null);
  const [confirmedTask, setConfirmedTask] = useState<CreatedTaskData | null>(null);
  const [typingUsers, setTypingUsers] = useState<Array<{ name: string; id: string }>>([]);
  const typingTimeoutRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const realtimeChannelRef = useRef<any>(null);
  const channelRef = useRef(channel);
  channelRef.current = channel;
  const pendingOptimisticIdsRef = useRef<string[]>([]);
  const { data: preferences } = useNotificationPreferences(userId);
  const preferencesRef = useRef<NotificationPreferences | null>(null);
  preferencesRef.current = preferences ?? null;
  const { toast } = useToast();
  const { user: authUser } = useAuth();
  const router = useRouter();
  const supabase = createClient();

  /**
   * Resolve sender display info for a message. Order:
   *   1. Project team member lookup by user_id
   *   2. Fallback to current auth user when the message is from self
   *      (covers the "Unknown User" race when the team API row hasn't loaded
   *      or the public.users row was never synced for the current viewer)
   */
  const resolveSender = useCallback(
    (msgUserId: string) => {
      const member = teamMembersRef.current.find((tm) => tm.user_id === msgUserId);
      if (member) {
        return {
          user_name:
            member.full_name || member.email?.split("@")[0] || null,
          user_email: member.email,
          user_role: member.role ?? undefined,
          user_avatar_url: member.avatar_url || undefined,
        };
      }
      if (msgUserId && authUser && msgUserId === authUser.id) {
        const meta = (authUser.user_metadata || {}) as Record<string, any>;
        return {
          user_name:
            meta.full_name ||
            meta.name ||
            authUser.email?.split("@")[0] ||
            null,
          user_email: authUser.email ?? undefined,
          user_role: undefined,
          user_avatar_url: meta.avatar_url || undefined,
        };
      }
      return {
        user_name: null,
        user_email: undefined,
        user_role: undefined,
        user_avatar_url: undefined,
      };
    },
    [authUser],
  );
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastReadAtRef = useRef<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMessagesInFlightRef = useRef(false);
  const loadingChannelIdRef = useRef<string | null>(null);
  const messagesRef = useRef<ChannelMessageWithUser[]>([]);
  const teamMembersRef = useRef(teamMembers);
  teamMembersRef.current = teamMembers;
  const jumpToMessageRef = useRef(jumpToMessage);
  jumpToMessageRef.current = jumpToMessage;
  const processedJumpTokenRef = useRef<number | null>(null);
  /** Must survive jump effect cleanup when `jumpToMessage` is cleared (otherwise the fade timer is never fired). */
  const jumpHighlightClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastChannelIdForJumpHighlightRef = useRef<string | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [newMessageCount, setNewMessageCount] = useState(0);
  const { addTask, editTask } = useTasks(userId);
  const hasLoadedOnceRef = useRef<Map<string, boolean>>(new Map());
  const lastTypingBroadcastRef = useRef<number>(0);

  // Dev-only perf instrumentation: measure time until first visible message load finishes.
  const messagesPerfStartRef = useRef<number | null>(null);
  const messagesPerfLoggedRef = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    messagesPerfStartRef.current = null;
    messagesPerfLoggedRef.current = false;
  }, [channel?.id]);

  // Stable, per-client ordering: assign a local_order ONCE per logical message.
  const localOrderMapRef = useRef<Map<string, number>>(new Map());
  const nextLocalOrderRef = useRef(0);

  const getOrAssignLocalOrder = useCallback((key: string): number => {
    const map = localOrderMapRef.current;
    const existing = map.get(key);
    if (existing != null) return existing;
    const value = ++nextLocalOrderRef.current;
    map.set(key, value);
    return value;
  }, []);

  /**
   * Prime the local_order counter from a list of messages that already have
   * persisted local_order values (e.g. restored from cache). Without this,
   * `nextLocalOrderRef` resets to 0 on every mount and the next user-sent
   * message collides with cached values, causing new messages to interleave
   * with old ones in the feed.
   */
  const primeLocalOrderFromMessages = useCallback(
    (list: ChannelMessageWithUser[]) => {
      const map = localOrderMapRef.current;
      let max = nextLocalOrderRef.current;
      for (const m of list) {
        const lo = (m as any).local_order as number | undefined;
        if (typeof lo !== "number" || !isFinite(lo)) continue;
        const key = m.client_id || m.id;
        if (key) map.set(key, lo);
        if (lo > max) max = lo;
      }
      nextLocalOrderRef.current = max;
    },
    [],
  );

  messagesRef.current = messages;

  useEffect(() => {
    if (!jumpToMessage) {
      processedJumpTokenRef.current = null;
    }
  }, [jumpToMessage]);

  const sortMessages = useCallback(
    (list: ChannelMessageWithUser[]) =>
      [...list].sort((a, b) => {
        // 1) Primary: client-side insertion order on this device.
        const aLocal = (a as any).local_order as number | undefined;
        const bLocal = (b as any).local_order as number | undefined;
        if (typeof aLocal === "number" && typeof bLocal === "number" && aLocal !== bLocal) {
          return aLocal - bLocal;
        }

        // 2) Secondary: backend sort_index for consistency across clients.
        const aSort = (a as any).sort_index as number | undefined;
        const bSort = (b as any).sort_index as number | undefined;
        if (typeof aSort === "number" && typeof bSort === "number" && aSort !== bSort) {
          return aSort - bSort;
        }

        // 3) Fallback: created_at timestamp.
        const aTime = new Date(a.created_at).getTime();
        const bTime = new Date(b.created_at).getTime();
        return aTime - bTime;
      }),
    [],
  );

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
    isDM: channel?.type === 'dm',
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

  // Resolve through the same fallback chain as resolveSender so optimistic
  // sends never show "Unknown User" / "Someone" while team data is still loading.
  const currentUserName = useMemo(() => {
    const sender = resolveSender(userId);
    return sender.user_name || 'Someone';
  }, [resolveSender, userId]);

  const debugLogMessagesOrder = useCallback(
    (label: string, list: ChannelMessageWithUser[]) => {
      if (process.env.NODE_ENV === "production") {
        return;
      }
      try {
        // Only log for the active channel to keep noise down.
        const payload = list.map((m) => ({
          id: m.id,
          client_id: m.client_id,
          local_order: (m as any).local_order,
          sort_index: (m as any).sort_index,
          created_at: m.created_at,
          content: typeof m.content === "string" ? m.content : "",
        }));
        // eslint-disable-next-line no-console
        console.log("[chat-debug] messages", label, payload);
      } catch {
        // Never let logging break chat.
      }
    },
    [],
  );

  const mergeServerSnapshot = useCallback(
    (
      snapshotMessages: ChannelMessageWithUser[],
      prev: ChannelMessageWithUser[],
    ): ChannelMessageWithUser[] => {
      const ch = channelRef.current;
      if (!ch) return prev;
      const channelId = ch.id;

      const prevById = new Map<string, ChannelMessageWithUser>();
      const prevByClientId = new Map<string, ChannelMessageWithUser>();
      prev.forEach((m) => {
        if (m.id) prevById.set(m.id, m);
        if (m.client_id) prevByClientId.set(m.client_id, m);
      });

      const merged: ChannelMessageWithUser[] = [];

      for (const msg of snapshotMessages) {
        const snapshot = msg as any;
        const key: string = snapshot.client_id || snapshot.id;
        const existing =
          (snapshot.client_id && prevByClientId.get(snapshot.client_id)) ||
          (snapshot.id && prevById.get(snapshot.id)) ||
          null;

        const localOrder =
          (existing as any)?.local_order ?? getOrAssignLocalOrder(key);

        merged.push({
          ...(existing ?? msg),
          ...msg,
          local_order: localOrder,
        } as ChannelMessageWithUser);
      }

      const preservedOptimistic = prev.filter((m) => {
        if (m.channel_id !== channelId) return false;
        const byId = m.id && snapshotMessages.some((s) => s.id === m.id);
        const byClientId =
          m.client_id &&
          snapshotMessages.some(
            (s: any) =>
              s.client_id === m.client_id || s.id === `opt-${m.client_id}`,
          );
        return !byId && !byClientId;
      });

      const mergedWithOptimistic = sortMessages([...merged, ...preservedOptimistic]);

      const cacheKey = getMessagesCacheKey({
        projectId,
        channelId,
      });
      setCachedMessages(cacheKey, mergedWithOptimistic);

      if (process.env.NODE_ENV === "development") {
        try {
          // eslint-disable-next-line no-console
          console.log("[chat-debug] mergeSnapshot", {
            prevCount: prev.length,
            snapshotCount: snapshotMessages.length,
            preservedOptimisticCount: preservedOptimistic.length,
            mergedCount: mergedWithOptimistic.length,
          });
          debugLogMessagesOrder("loadMessages:merged", mergedWithOptimistic);
        } catch {
          /* ignore */
        }
      }

      return mergedWithOptimistic;
    },
    [channel?.id, projectId, getOrAssignLocalOrder, sortMessages, debugLogMessagesOrder],
  );

  const loadMessages = useCallback(async (options?: {
    silent?: boolean;
    skipScrollToBottom?: boolean;
  }) => {
    if (!channel) return;
    if (loadMessagesInFlightRef.current) return;
    loadMessagesInFlightRef.current = true;
    const channelId = channel.id;
    const hasLoadedOnce = hasLoadedOnceRef.current.get(channelId) === true;
    const silent = options?.silent === true || hasLoadedOnce;

    if (!silent) {
      if (process.env.NODE_ENV === "development" && typeof performance !== "undefined") {
        messagesPerfStartRef.current = performance.now();
      }
      setInitialLoading(true);
    }
    try {
      // Always load messages through the backend API so that
      // channel scoping and permissions are enforced server-side.
      const res = await apiFetch(
        `/api/projects/${projectId}/chat/channels/${channelId}/messages?limit=100`
      );

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        const message =
          (errBody && (errBody.error || errBody.message)) ||
          `Failed to load messages (status ${res.status})`;
        throw new Error(message);
      }

      const body = await res.json().catch(() => null);
      const rawMessages =
        (body && (body.messages || body.data || body.results || body.items)) ||
        [];

      // Extra safety: only keep messages that actually belong to this channel.
      const scopedMessages =
        (rawMessages as any[]).filter(
          (msg) => msg && msg.channel_id === channelId
        ) || [];

      const snapshotMessages: ChannelMessageWithUser[] = scopedMessages.map(
        (msg) => {
          const sender = resolveSender(msg.user_id);
          const messageWithUser: ChannelMessageWithUser = {
            ...msg,
            ...sender,
            user_name: sender.user_name || "Unknown User",
          };
          return messageWithUser;
        },
      );

      if (loadingChannelIdRef.current !== channelId) {
        return;
      }

      setMessages((prev) => mergeServerSnapshot(snapshotMessages, prev));

      if (!silent && !options?.skipScrollToBottom) {
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      const message =
        error instanceof Error ? error.message : "Failed to load messages";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      loadMessagesInFlightRef.current = false;
      const isStale = loadingChannelIdRef.current !== channelId;
      if (!isStale) {
        setChannelFetchNonce((n) => n + 1);
      }
      if (!silent && !isStale) {
        setInitialLoading(false);
        hasLoadedOnceRef.current.set(channelId, true);

        if (
          process.env.NODE_ENV === "development" &&
          messagesPerfStartRef.current != null &&
          typeof performance !== "undefined"
        ) {
          const durationMs = performance.now() - messagesPerfStartRef.current;
          // eslint-disable-next-line no-console
          console.log("[Perf] Chat messages first load ready:", `${Math.round(durationMs)}ms`);
          messagesPerfLoggedRef.current = true;
          messagesPerfStartRef.current = null;
        }
      }
    }
  }, [channel?.id, projectId, userId, toast, mergeServerSnapshot, resolveSender]);

  const mergeMessagesAroundAnchor = useCallback(
    async (anchorMessageId: string): Promise<boolean> => {
      if (!channel) return false;
      const channelId = channel.id;
      const res = await apiFetch(
        `/api/projects/${projectId}/chat/channels/${channelId}/messages?limit=100&anchor_message_id=${encodeURIComponent(anchorMessageId)}`
      );
      if (!res.ok) return false;
      const body = await res.json().catch(() => null);
      const rawMessages =
        (body && (body.messages || body.data || body.results || body.items)) || [];
      const scoped = (rawMessages as any[]).filter(
        (msg) => msg && msg.channel_id === channelId
      );
      if (scoped.length === 0) return false;
      const snapshotMessages: ChannelMessageWithUser[] = scoped.map((msg) => {
        const sender = resolveSender(msg.user_id);
        return {
          ...msg,
          ...sender,
          user_name: sender.user_name || "Unknown User",
        };
      });
      setMessages((prev) => mergeServerSnapshot(snapshotMessages, prev));
      return true;
    },
    [channel, projectId, mergeServerSnapshot, resolveSender],
  );

  useEffect(() => {
    if (!channel || !jumpToMessage) return;
    const { messageId, token } = jumpToMessage;

    if (processedJumpTokenRef.current === token) return;

    if (jumpHighlightClearTimerRef.current) {
      clearTimeout(jumpHighlightClearTimerRef.current);
      jumpHighlightClearTimerRef.current = null;
    }

    // Show highlight as soon as the user clicks a result (row picks it up when in DOM).
    setHighlightMessageId(messageId);

    let cancelled = false;

    const scheduleHighlightFadeOut = (holdMs: number) => {
      if (jumpHighlightClearTimerRef.current) {
        clearTimeout(jumpHighlightClearTimerRef.current);
        jumpHighlightClearTimerRef.current = null;
      }
      // After hold, remove classes so CSS transition on the row fades background/ring smoothly.
      jumpHighlightClearTimerRef.current = setTimeout(() => {
        jumpHighlightClearTimerRef.current = null;
        setHighlightMessageId(null);
      }, holdMs);
    };

    // Failsafe if async jump never finishes; reset to a shorter hold once scroll completes.
    scheduleHighlightFadeOut(4500);

    const run = async () => {
      while (loadMessagesInFlightRef.current && !cancelled) {
        await new Promise((r) => setTimeout(r, 24));
      }
      if (cancelled) return;

      const hasMessage = messagesRef.current.some(
        (m) => m.id === messageId && m.channel_id === channel.id,
      );
      if (!hasMessage) {
        const ok = await mergeMessagesAroundAnchor(messageId);
        if (cancelled) return;
        if (!ok) {
          if (jumpHighlightClearTimerRef.current) {
            clearTimeout(jumpHighlightClearTimerRef.current);
            jumpHighlightClearTimerRef.current = null;
          }
          setHighlightMessageId(null);
          toast({
            title: "Message not found",
            description: "Could not load that message in this channel.",
            variant: "destructive",
          });
          processedJumpTokenRef.current = token;
          onJumpHandled?.();
          return;
        }
        await new Promise((r) => requestAnimationFrame(r));
      }
      if (cancelled) return;

      const el = document.getElementById(`msg-${messageId}`);
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
      } else {
        toast({
          title: "Message not found",
          description: "That message is not visible in the list.",
          variant: "destructive",
        });
      }
      setHighlightMessageId(messageId);
      scheduleHighlightFadeOut(1400);
      processedJumpTokenRef.current = token;
      onJumpHandled?.();
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [
    channel?.id,
    channelFetchNonce,
    jumpToMessage,
    mergeMessagesAroundAnchor,
    onJumpHandled,
    toast,
  ]);

  // Re-enrich messages when teamMembers updates (fixes "Unknown User" race condition)
  useEffect(() => {
    if (messages.length === 0) return;
    const hasUnknown = messages.some((m) => m.user_name === "Unknown User");
    if (!hasUnknown) return;
    setMessages((prev) =>
      sortMessages(
        prev.map((msg) => {
          if (msg.user_name !== "Unknown User") return msg;
          const sender = resolveSender(msg.user_id);
          if (!sender.user_name) return msg;
          return {
            ...msg,
            user_name: sender.user_name,
            user_email: sender.user_email,
            user_role: sender.user_role ?? msg.user_role,
            user_avatar_url: sender.user_avatar_url,
          };
        }),
      ),
    );
  }, [teamMembers, authUser]);

  useEffect(() => {
    if (!channel) {
      lastChannelIdForJumpHighlightRef.current = null;
      if (jumpHighlightClearTimerRef.current) {
        clearTimeout(jumpHighlightClearTimerRef.current);
        jumpHighlightClearTimerRef.current = null;
      }
      setHighlightMessageId(null);
      setMessages([]);
      pendingOptimisticIdsRef.current = [];
      lastReadAtRef.current = null;
      setNewMessageCount(0);
      return;
    }

    if (lastChannelIdForJumpHighlightRef.current !== channel.id) {
      lastChannelIdForJumpHighlightRef.current = channel.id;
      if (jumpHighlightClearTimerRef.current) {
        clearTimeout(jumpHighlightClearTimerRef.current);
        jumpHighlightClearTimerRef.current = null;
      }
      setHighlightMessageId(null);
    }

    // Track which channel we are loading so stale responses from a previous
    // channel's in-flight request are safely discarded inside loadMessages.
    loadingChannelIdRef.current = channel.id;

    // Reset local-order state on channel switch — counters are per-channel.
    localOrderMapRef.current = new Map();
    nextLocalOrderRef.current = 0;

    pendingOptimisticIdsRef.current = [];

    // Capture lastReadAt once when switching channels
    const membership = channel.members?.find((m: any) => m.user_id === userId);
    lastReadAtRef.current = membership?.last_read_at || null;

    setNewMessageCount(0);

    // Allow the new load to proceed even if the previous channel's request is
    // still in flight. The stale-response guard (loadingChannelIdRef) ensures
    // the old response won't corrupt state.
    loadMessagesInFlightRef.current = false;

    // Fast-path: restore cached messages so the UI doesn't feel empty while
    // we fetch a fresh snapshot. We mark cached entries and ensure the merge
    // logic does not preserve them when they fall outside the fresh snapshot.
    const cacheKey = getMessagesCacheKey({
      projectId,
      channelId: channel.id,
    });
    const cachedMessages = getCachedMessages(cacheKey);
    const skipScrollToBottom = !!jumpToMessageRef.current?.messageId;
    if (cachedMessages && cachedMessages.length > 0) {
      // Replace messages directly with cache — no blank flash between clear and restore.
      // Re-enrich with team member data to avoid "Unknown User" flash when cache
      // was seeded by prefetch (which stores raw API responses without user info).
      const restored = cachedMessages.map((m) => {
        const msg = m as any;
        const member = teamMembersRef.current.find((tm) => tm.user_id === msg.user_id);
        return {
          ...msg,
          user_name: member?.full_name || member?.email?.split("@")[0] || msg.user_name || "Unknown User",
          user_email: member?.email || msg.user_email,
          user_role: member?.role ?? msg.user_role,
          user_avatar_url: member?.avatar_url || msg.user_avatar_url,
          __fromCache: true,
        };
      }) as ChannelMessageWithUser[];
      // Prime the local_order counter from cached values so the next
      // user-sent message doesn't collide with a cached local_order and
      // get sorted in between old messages.
      primeLocalOrderFromMessages(restored);
      setMessages(restored);
      hasLoadedOnceRef.current.set(channel.id, true);
      loadMessages({ silent: true, skipScrollToBottom });
      return;
    }

    // Cache miss (expired or first visit): clear previous channel's messages
    // and show the loading skeleton.
    setMessages([]);
    hasLoadedOnceRef.current.delete(channel.id);
    setInitialLoading(true);
    loadMessages({ skipScrollToBottom });
  }, [channel?.id, projectId, userId, loadMessages, primeLocalOrderFromMessages]);

  // Re-enrich messages when teamMembers updates (names/avatars can arrive late or change).
  // IMPORTANT: only depend on teamMembers to avoid setState -> effect -> setState loops.
  useEffect(() => {
    if (messages.length === 0) return;

    const hasEnrichable = messages.some((m) => {
      const sender = resolveSender(m.user_id);
      if (!sender.user_name) return false;
      return m.user_name === "Unknown User" || !m.user_avatar_url;
    });
    if (!hasEnrichable) return;

    setMessages((prev) =>
      sortMessages(
        prev.map((msg) => {
          const sender = resolveSender(msg.user_id);
          if (!sender.user_name) return msg;
          const nextAvatar = sender.user_avatar_url;
          const nextName = sender.user_name;

          if (
            msg.user_name === nextName &&
            msg.user_email === sender.user_email &&
            msg.user_role === sender.user_role &&
            msg.user_avatar_url === nextAvatar
          ) {
            return msg;
          }

          return {
            ...msg,
            user_name: nextName,
            user_email: sender.user_email ?? msg.user_email,
            user_role: sender.user_role ?? msg.user_role,
            user_avatar_url: nextAvatar,
          };
        }),
      ),
    );
  }, [teamMembers, authUser]);

  useEffect(() => {
    if (!channel) return;

    const handleIncomingMessage = (baseMessage: ChannelMessageWithUser) => {
      const newMessage = baseMessage;

      // Defensive: ignore any realtime messages that are not for the
      // currently active channel, even if they slip through filters.
      if (newMessage.channel_id && newMessage.channel_id !== channel.id) {
        return;
      }

      if (newMessage.parent_id) {
        // Update thread indicator on parent message in real-time
        const sender = resolveSender(newMessage.user_id);
        setLatestThreadReply({
          parentId: newMessage.parent_id,
          replierName: sender.user_name || undefined,
          repliedAt: newMessage.created_at,
        });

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
          // Note: helpers handle null prefs (brand-new users) by defaulting to ON.
          // Only play sound when the user isn't actively looking at this channel.
          if (
            isDocumentHidden() &&
            hasAnyChatSoundEnabled(prefs) &&
            shouldPlayChatAudio(messageContext, prefs)
          ) {
            playChatSound(prefs, { forChat: true });
          }
        }
        return;
      }

      const sender = resolveSender(newMessage.user_id);
      const enrichedMessage: ChannelMessageWithUser = {
        ...newMessage,
        ...sender,
        user_name: sender.user_name || "Unknown User",
      };

      const isOwnMessage = newMessage.user_id === userId;
      setMessages((prev) => {
        debugLogMessagesOrder("incoming:before", prev as ChannelMessageWithUser[]);
        // If we already have this message id, don't add a duplicate (handles both broadcast + postgres_changes).
        if (prev.some((m) => m.id === enrichedMessage.id)) {
          // For our own optimistic message, merge in place but preserve local_order
          // and voice fields that the realtime payload may not include.
          if (isOwnMessage) {
            return sortMessages(
              prev.map((m) => {
                if (m.id !== enrichedMessage.id) return m;
                const localOrder = (m as any).local_order;
                return {
                  ...m,
                  ...enrichedMessage,
                  // Preserve voice fields if realtime payload doesn't include them
                  type: enrichedMessage.type || m.type,
                  voice_metadata: enrichedMessage.voice_metadata || m.voice_metadata,
                  local_order: localOrder,
                } as ChannelMessageWithUser;
              }),
            );
          }
          return prev;
        }

        // For our own messages arriving via realtime before the POST response,
        // prefer matching by client_id to reconcile with the optimistic entry.
        if (isOwnMessage && enrichedMessage.client_id) {
          const idx = prev.findIndex(
            (m) =>
              m.client_id === enrichedMessage.client_id ||
              m.id === `opt-${enrichedMessage.client_id}` ||
              m.id === `opt-att-${enrichedMessage.client_id}`,
          );
          if (idx >= 0) {
            pendingOptimisticIdsRef.current = pendingOptimisticIdsRef.current.filter(
              (id) => id !== prev[idx].id,
            );
            const updated = [...prev];
            const existing = updated[idx] as any;
            const key = enrichedMessage.client_id;
            const localOrder =
              existing.local_order ?? getOrAssignLocalOrder(key);
            updated[idx] = {
              ...existing,
              ...enrichedMessage,
              // Preserve voice fields if realtime payload doesn't include them
              type: enrichedMessage.type || existing.type,
              voice_metadata: enrichedMessage.voice_metadata || existing.voice_metadata,
              local_order: localOrder,
            } as ChannelMessageWithUser;
            return sortMessages(updated);
          }
        }

        // Fallback for own messages without client_id (e.g. attachment uploads
        // before backend deploys client_id support): match any pending optimistic
        // message with the same content to prevent duplicates.
        if (isOwnMessage && !enrichedMessage.client_id) {
          const pendingIds = pendingOptimisticIdsRef.current;
          const idx = prev.findIndex(
            (m) =>
              pendingIds.includes(m.id) &&
              m.content === enrichedMessage.content,
          );
          if (idx >= 0) {
            pendingOptimisticIdsRef.current = pendingOptimisticIdsRef.current.filter(
              (id) => id !== prev[idx].id,
            );
            const updated = [...prev];
            const existing = updated[idx] as any;
            const localOrder = existing.local_order ?? getOrAssignLocalOrder(enrichedMessage.id);
            updated[idx] = {
              ...existing,
              ...enrichedMessage,
              type: enrichedMessage.type || existing.type,
              voice_metadata: enrichedMessage.voice_metadata || existing.voice_metadata,
              local_order: localOrder,
            } as ChannelMessageWithUser;
            return sortMessages(updated);
          }
        }

        const key = enrichedMessage.client_id ?? enrichedMessage.id;
        const enrichedWithOrder = {
          ...enrichedMessage,
          local_order: getOrAssignLocalOrder(key),
        } as ChannelMessageWithUser;
        const next = sortMessages([...prev, enrichedWithOrder]);
        debugLogMessagesOrder("incoming:after", next);
        return next;
      });

      if (newMessage.user_id === userId) {
        // Own message: always scroll to bottom
        setNewMessageCount(0);
        queueMicrotask(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
        });
      } else if (isAtBottomRef.current) {
        // Other user's message: only auto-scroll if already at bottom
        setNewMessageCount(0);
        queueMicrotask(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
        });
      } else {
        // Not at bottom: show "N new messages" badge instead of scrolling
        setNewMessageCount((prev) => prev + 1);
      }

      if (newMessage.user_id !== userId) {
        const senderName = sender.user_name || "Someone";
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
        // The user is actively viewing this exact channel — the message just
        // landed in their feed, so an in-app toast would be redundant noise.
        // Only fire a browser notification when the tab is actually hidden.
        if (chatDesktopEnabled && isDocumentHidden()) {
          showChatBrowserNotification(title, description);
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
        // Note: helpers handle null prefs (brand-new users) by defaulting to ON.
        // Only play sound when the user isn't actively looking at this channel.
        // If the tab is visible they can already see the message land in the
        // feed — a sound on top of that is just noise.
        if (
          isDocumentHidden() &&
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
          setMessages((prev) =>
            sortMessages(
              prev.map((msg) =>
                msg.id === updatedMessage.id
                  ? { ...msg, ...updatedMessage, type: updatedMessage.type || msg.type, voice_metadata: updatedMessage.voice_metadata || msg.voice_metadata }
                  : msg,
              ),
            ),
          );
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
          setMessages((prev) =>
            prev.filter((msg) => msg.id !== deletedMessage.id),
          );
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

    return () => {
      unifiedChannel.unsubscribe();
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
    if (Date.now() - lastTypingBroadcastRef.current < 2000) return;
    lastTypingBroadcastRef.current = Date.now();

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

  const isAtBottomRef = useRef(true);
  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    // flex-col-reverse: scrollTop near 0 means at bottom
    const atBottom = Math.abs(el.scrollTop) < 50;
    if (atBottom !== isAtBottomRef.current) {
      isAtBottomRef.current = atBottom;
      setIsAtBottom(atBottom);
      if (atBottom) {
        setNewMessageCount(0);
      }
    }
  }, []);

  const handleSendMessage = async (content: string) => {
    if (!channel || !content.trim()) return;

    stopTyping();

    const trimmed = content.trim();
    const clientId = crypto.randomUUID();
    const tempId = `opt-${clientId}`;
    const now = new Date().toISOString();
    const currentUser = resolveSender(userId);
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
      user_email: currentUser.user_email,
      user_role: currentUser.user_role,
      user_avatar_url: currentUser.user_avatar_url,
      client_id: clientId,
    };
    (optimisticMessage as any).local_order = getOrAssignLocalOrder(clientId);

    pendingOptimisticIdsRef.current.push(tempId);
    setMessages((prev) => {
      debugLogMessagesOrder("send:before", prev as ChannelMessageWithUser[]);
      const next = sortMessages([...prev, optimisticMessage]);
      debugLogMessagesOrder("send:after", next);
      return next;
    });
    if (isAtBottom) {
      queueMicrotask(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
      });
    }

    setSendingCount((c) => c + 1);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/chat/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: channel.id,
          content: trimmed,
          client_id: clientId,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || err.message || "Failed to send message");
      }

      // Prefer the POST response as the primary source of truth for our own
      // messages. This lets us match the confirmed message to the correct
      // optimistic entry by its temporary id instead of relying on realtime
      // delivery order.
      try {
        const body = await res.json().catch(() => null);
        const created =
          (body &&
            (body.data ??
              body.message ??
              body.result ??
              (body.id && body.content ? body : null))) ??
          null;
        if (created && created.id) {
          const key = (created as any).client_id ?? created.id;
          const localOrder = getOrAssignLocalOrder(key);
          const enriched: ChannelMessageWithUser = {
            ...optimisticMessage,
            ...created,
            id: created.id,
            channel_id: created.channel_id ?? channel.id,
            user_id: created.user_id ?? userId,
            content: created.content ?? trimmed,
            created_at: created.created_at ?? now,
            updated_at: created.updated_at ?? created.created_at ?? now,
            user_name: currentUserName,
            user_email: currentUser.user_email,
            user_role: currentUser.user_role,
            user_avatar_url: currentUser.user_avatar_url,
            local_order: localOrder,
          };

          pendingOptimisticIdsRef.current = pendingOptimisticIdsRef.current.filter(
            (id) => id !== tempId,
          );

          setMessages((prev) => {
            debugLogMessagesOrder("post-success:before", prev as ChannelMessageWithUser[]);
            // If we already have a message with this real id, merge in place but preserve local_order.
            if (prev.some((m) => m.id === enriched.id)) {
              return sortMessages(
                prev.map((m) => {
                  if (m.id !== enriched.id) return m;
                  const localOrder = (m as any).local_order;
                  return {
                    ...m,
                    ...enriched,
                    local_order: localOrder,
                  } as ChannelMessageWithUser;
                }),
              );
            }

            // Prefer to reconcile by client_id first.
            if (enriched.client_id) {
              const idx = prev.findIndex((m) => m.client_id === enriched.client_id || m.id === tempId);
              if (idx >= 0) {
                const updated = [...prev];
                const existing = updated[idx] as any;
                const localOrder = existing.local_order;
                updated[idx] = {
                  ...existing,
                  ...enriched,
                  local_order: localOrder,
                } as ChannelMessageWithUser;
                return sortMessages(updated);
              }
            }

            // Fallback: replace any temp message with tempId, or append, copying local_order from the temp message.
            const replaced = prev.map((m) => {
              if (m.id !== tempId) return m;
              const localOrder = (m as any).local_order;
              return {
                ...m,
                ...enriched,
                local_order: localOrder,
              } as ChannelMessageWithUser;
            });
            const hasReplaced = replaced.some((m) => m.id === enriched.id);
            const base = hasReplaced ? replaced : [...replaced, enriched];
            const next = sortMessages(base);
            debugLogMessagesOrder("post-success:after", next);
            return next;
          });
        }
      } catch {
        // If parsing fails, we still rely on realtime to reconcile.
      }
    } catch (error) {
      // If sending fails for any reason, KEEP the optimistic message visible so
      // the user never sees it disappear. Backend may still persist it, and
      // realtime or a later reload can reconcile. We only surface the error.
      pendingOptimisticIdsRef.current =
        pendingOptimisticIdsRef.current.filter((id) => id !== tempId);
      const message =
        error instanceof Error ? error.message : "Failed to send message";
      console.error("Error sending message:", message);
      toast({
        title: "Send error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSendingCount((c) => Math.max(0, c - 1));
    }
  };

  const handleSendGif = async (gif: {
    url: string;
    width?: number;
    height?: number;
    previewUrl?: string;
    provider?: "giphy" | string;
    id?: string;
    title?: string | null;
  }) => {
    if (!channel || !gif.url) return;

    stopTyping();

    const clientId = crypto.randomUUID();
    const tempId = `opt-gif-${clientId}`;
    const now = new Date().toISOString();
    const currentUser = teamMembers.find((m) => m.user_id === userId);
    const fileName = `${gif.title || "GIF"}.gif`;
    const content = `📎 ${fileName}`;

    const optimisticMessage: ChannelMessageWithUser = {
      id: tempId,
      channel_id: channel.id,
      user_id: userId,
      content,
      parent_id: null,
      is_edited: false,
      is_deleted: false,
      created_at: now,
      updated_at: now,
      attachments: [gif.url],
      user_name: currentUserName,
      user_email: currentUser?.email,
      user_role: currentUser?.role || undefined,
      user_avatar_url: currentUser?.avatar_url ?? undefined,
      client_id: clientId,
      type: "gif",
      gif_metadata: {
        url: gif.url,
        width: gif.width,
        height: gif.height,
        previewUrl: gif.previewUrl,
        provider: gif.provider ?? "giphy",
        id: gif.id,
        title: gif.title,
      },
    };
    (optimisticMessage as any).local_order = getOrAssignLocalOrder(clientId);

    pendingOptimisticIdsRef.current.push(tempId);
    setMessages((prev) => {
      debugLogMessagesOrder("send-gif:before", prev as ChannelMessageWithUser[]);
      const next = sortMessages([...prev, optimisticMessage]);
      debugLogMessagesOrder("send-gif:after", next);
      return next;
    });
    if (isAtBottom) {
      queueMicrotask(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
      });
    }

    setSendingCount((c) => c + 1);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/chat/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: channel.id,
          content,
          client_id: clientId,
          attachments: [gif.url],
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || err.message || "Failed to send GIF");
      }

      try {
        const body = await res.json().catch(() => null);
        const created =
          (body &&
            (body.data ??
              body.message ??
              body.result ??
              (body.id && body.content ? body : null))) ??
          null;
        if (created && created.id) {
          const key = (created as any).client_id ?? created.id;
          const localOrder = getOrAssignLocalOrder(key);
          const enriched: ChannelMessageWithUser = {
            ...optimisticMessage,
            ...created,
            id: created.id,
            channel_id: created.channel_id ?? channel.id,
            user_id: created.user_id ?? userId,
            content: created.content ?? content,
            attachments:
              Array.isArray(created.attachments) && created.attachments.length
                ? created.attachments
                : optimisticMessage.attachments,
            created_at: created.created_at ?? now,
            updated_at: created.updated_at ?? created.created_at ?? now,
            user_name: currentUserName,
            user_email: currentUser?.email,
            user_role: currentUser?.role || undefined,
            user_avatar_url: currentUser?.avatar_url ?? undefined,
            local_order: localOrder,
            type: "gif",
            gif_metadata: optimisticMessage.gif_metadata,
          };

          pendingOptimisticIdsRef.current =
            pendingOptimisticIdsRef.current.filter((id) => id !== tempId);

          setMessages((prev) => {
            debugLogMessagesOrder(
              "post-gif-success:before",
              prev as ChannelMessageWithUser[]
            );
            if (prev.some((m) => m.id === enriched.id)) {
              return sortMessages(
                prev.map((m) => {
                  if (m.id !== enriched.id) return m;
                  const localOrderExisting = (m as any).local_order;
                  return {
                    ...m,
                    ...enriched,
                    local_order: localOrderExisting,
                  } as ChannelMessageWithUser;
                })
              );
            }

            if (enriched.client_id) {
              const idx = prev.findIndex(
                (m) =>
                  m.client_id === enriched.client_id || m.id === tempId
              );
              if (idx >= 0) {
                const updated = [...prev];
                const existing = updated[idx] as any;
                const localOrderExisting = existing.local_order;
                updated[idx] = {
                  ...existing,
                  ...enriched,
                  local_order: localOrderExisting,
                } as ChannelMessageWithUser;
                return sortMessages(updated);
              }
            }

            const replaced = prev.map((m) => {
              if (m.id !== tempId) return m;
              const localOrderExisting = (m as any).local_order;
              return {
                ...m,
                ...enriched,
                local_order: localOrderExisting,
              } as ChannelMessageWithUser;
            });
            const hasReplaced = replaced.some((m) => m.id === enriched.id);
            const base = hasReplaced ? replaced : [...replaced, enriched];
            const next = sortMessages(base);
            debugLogMessagesOrder("post-gif-success:after", next);
            return next;
          });
        }
      } catch {
        // fall back to realtime reconciliation
      }
    } catch (error) {
      pendingOptimisticIdsRef.current =
        pendingOptimisticIdsRef.current.filter((id) => id !== tempId);
      const message =
        error instanceof Error ? error.message : "Failed to send GIF";
      console.error("Error sending GIF:", message);
      toast({
        title: "Send error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSendingCount((c) => Math.max(0, c - 1));
    }
  };

  const handleSendVoice = async (blob: Blob, duration: number) => {
    if (!channel) return;
    stopTyping();

    const clientId = crypto.randomUUID();
    const tempId = `opt-voice-${clientId}`;
    const now = new Date().toISOString();
    const currentUser = teamMembers.find((m) => m.user_id === userId);
    const durationLabel = `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, "0")}`;
    const content = `🎙️ Voice note (${durationLabel})`;

    // 1. Upload audio blob as attachment
    const formData = new FormData();
    const fileName = `voice-${Date.now()}.webm`;
    formData.append("file", blob, fileName);

    let attachmentUrl: string | undefined;
    try {
      const uploadRes = await apiFetch(
        `/api/projects/${projectId}/chat/channels/${channel.id}/attachments?upload_only=true`,
        { method: "POST", body: formData },
      );
      if (uploadRes.ok) {
        const uploadData = await uploadRes.json().catch(() => null);
        attachmentUrl =
          uploadData?.url ||
          uploadData?.attachments?.[0] ||
          uploadData?.attachment?.url ||
          uploadData?.file_url ||
          uploadData?.data?.url ||
          (typeof uploadData === "string" ? uploadData : undefined);
        if (!attachmentUrl) {
          console.warn("[Voice] Upload succeeded but URL not found in response:", uploadData);
        }
      } else {
        console.error("[Voice] Upload failed:", uploadRes.status);
      }
    } catch (err) {
      console.error("[Voice] Upload error:", err);
    }

    if (!attachmentUrl) {
      toast({ title: "Voice note upload failed", description: "Could not upload the recording. Please try again.", variant: "destructive" });
      return;
    }

    // 2. Create optimistic message
    const optimisticMessage: ChannelMessageWithUser = {
      id: tempId,
      channel_id: channel.id,
      user_id: userId,
      content,
      parent_id: null,
      is_edited: false,
      is_deleted: false,
      created_at: now,
      updated_at: now,
      attachments: [attachmentUrl],
      user_name: currentUserName,
      user_email: currentUser?.email,
      user_role: currentUser?.role || undefined,
      user_avatar_url: currentUser?.avatar_url ?? undefined,
      client_id: clientId,
      type: "voice",
      voice_metadata: {
        url: attachmentUrl,
        duration: Math.round(duration),
        transcription: null,
      },
    };
    (optimisticMessage as any).local_order = getOrAssignLocalOrder(clientId);

    pendingOptimisticIdsRef.current.push(tempId);
    setMessages((prev) => {
      const next = sortMessages([...prev, optimisticMessage]);
      return next;
    });
    if (isAtBottom) {
      queueMicrotask(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
      });
    }

    // 3. Send to backend
    setSendingCount((c) => c + 1);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/chat/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: channel.id,
          content,
          client_id: clientId,
          attachments: attachmentUrl ? [attachmentUrl] : [],
          type: "voice",
          voice_metadata: {
            url: attachmentUrl || "",
            duration: Math.round(duration),
            transcription: null,
          },
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || err.message || "Failed to send voice note");
      }

      try {
        const body = await res.json().catch(() => null);
        const created = body?.data ?? body?.message ?? body?.result ?? (body?.id && body?.content ? body : null);
        if (created?.id) {
          const key = (created as any).client_id ?? created.id;
          const localOrder = getOrAssignLocalOrder(key);
          const enriched: ChannelMessageWithUser = {
            ...optimisticMessage,
            ...created,
            id: created.id,
            user_name: currentUserName,
            user_email: currentUser?.email,
            user_role: currentUser?.role || undefined,
            user_avatar_url: currentUser?.avatar_url ?? undefined,
            local_order: localOrder,
            type: "voice",
            voice_metadata: optimisticMessage.voice_metadata,
          };

          pendingOptimisticIdsRef.current = pendingOptimisticIdsRef.current.filter((id) => id !== tempId);
          setMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === tempId || m.client_id === enriched.client_id);
            if (idx >= 0) {
              const updated = [...prev];
              const existing = updated[idx] as any;
              updated[idx] = { ...existing, ...enriched, local_order: existing.local_order } as ChannelMessageWithUser;
              return sortMessages(updated);
            }
            return sortMessages([...prev.filter((m) => m.id !== tempId), enriched]);
          });

          // Fire-and-forget: request transcription for this voice note
          if (attachmentUrl && created.id) {
            apiFetch(`/api/voice/transcribe`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                fileUrl: attachmentUrl,
                messageId: created.id,
                channelId: channel.id,
              }),
            }).catch(() => {});
          }
        }
      } catch {
        // fall back to realtime reconciliation
      }
    } catch (error) {
      pendingOptimisticIdsRef.current = pendingOptimisticIdsRef.current.filter((id) => id !== tempId);
      const message = error instanceof Error ? error.message : "Failed to send voice note";
      console.error("Error sending voice note:", message);
      toast({ title: "Send error", description: message, variant: "destructive" });
    } finally {
      setSendingCount((c) => Math.max(0, c - 1));
    }
  };

  const handleSendAttachments = (files: File[]) => {
    if (!channel || files.length === 0) return;
    stopTyping();

    const currentUser = resolveSender(userId);

    for (const file of files) {
      const clientId = crypto.randomUUID();
      const tempId = `opt-att-${clientId}`;
      const now = new Date().toISOString();
      const fileName = file.name || "file";
      const content = `📎 ${fileName}`;
      const blobUrl = URL.createObjectURL(file);

      const optimisticMessage: ChannelMessageWithUser = {
        id: tempId,
        channel_id: channel.id,
        user_id: userId,
        content,
        parent_id: null,
        is_edited: false,
        is_deleted: false,
        created_at: now,
        updated_at: now,
        attachments: [blobUrl],
        user_name: currentUserName,
        user_email: currentUser.user_email,
        user_role: currentUser.user_role,
        user_avatar_url: currentUser.user_avatar_url,
        client_id: clientId,
        type: "attachment",
      };
      (optimisticMessage as any).local_order = getOrAssignLocalOrder(clientId);

      pendingOptimisticIdsRef.current.push(tempId);
      setMessages((prev) => sortMessages([...prev, optimisticMessage]));
      if (isAtBottom) {
        queueMicrotask(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
        });
      }

      // Upload in background
      setSendingCount((c) => c + 1);
      (async () => {
        try {
          const formData = new FormData();
          formData.append("file", file);
          formData.append("client_id", clientId);

          const uploadRes = await apiFetch(
            `/api/projects/${projectId}/chat/channels/${channel.id}/attachments`,
            { method: "POST", body: formData },
          );

          if (!uploadRes.ok) {
            const errBody = await uploadRes.text().catch(() => "");
            let errMsg = `Upload failed (${uploadRes.status})`;
            try {
              const parsed = JSON.parse(errBody);
              if (parsed.error || parsed.message) errMsg = parsed.error || parsed.message;
            } catch { /* use default */ }
            throw new Error(errMsg);
          }

          const uploadData = await uploadRes.json().catch(() => null);
          const created = uploadData?.data ?? uploadData?.message ?? uploadData?.result ?? (uploadData?.id && uploadData?.content ? uploadData : null);

          if (created?.id) {
            const key = (created as any).client_id ?? created.id;
            const localOrder = getOrAssignLocalOrder(key);
            const enriched: ChannelMessageWithUser = {
              ...optimisticMessage,
              ...created,
              id: created.id,
              channel_id: created.channel_id ?? channel.id,
              user_id: created.user_id ?? userId,
              content: created.content ?? content,
              attachments: Array.isArray(created.attachments) && created.attachments.length
                ? created.attachments
                : optimisticMessage.attachments,
              created_at: created.created_at ?? now,
              updated_at: created.updated_at ?? created.created_at ?? now,
              user_name: currentUserName,
              user_email: currentUser.user_email,
              user_role: currentUser.user_role,
              user_avatar_url: currentUser.user_avatar_url,
              local_order: localOrder,
            };

            pendingOptimisticIdsRef.current = pendingOptimisticIdsRef.current.filter((id) => id !== tempId);
            setMessages((prev) => {
              const idx = prev.findIndex((m) => m.id === tempId || m.client_id === enriched.client_id);
              if (idx >= 0) {
                const updated = [...prev];
                const existing = updated[idx] as any;
                updated[idx] = { ...existing, ...enriched, local_order: existing.local_order } as ChannelMessageWithUser;
                return sortMessages(updated);
              }
              return sortMessages([...prev.filter((m) => m.id !== tempId), enriched]);
            });
          }

          URL.revokeObjectURL(blobUrl);
        } catch (error) {
          console.error("Attachment upload error:", error);
          // Mark the optimistic message as failed but keep it visible
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempId ? { ...m, content: `📎 ${fileName} (failed)` } : m,
            ),
          );
          const errDetail = error instanceof Error ? error.message : "Unknown error";
          toast({ title: "Upload failed", description: errDetail, variant: "destructive" });
        } finally {
          setSendingCount((c) => Math.max(0, c - 1));
        }
      })();
    }
  };

  const handleEditMessage = useCallback(async (messageId: string, content: string) => {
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
  }, [supabase, userId, toast]);

  const handleDeleteMessage = useCallback(async (messageId: string) => {
    let removedMessage: ChannelMessageWithUser | undefined;
    setMessages((prev) => {
      removedMessage = prev.find((m) => m.id === messageId);
      return removedMessage ? prev.filter((m) => m.id !== messageId) : prev;
    });

    const revert = () => {
      if (removedMessage) {
        setMessages((prev) => sortMessages([...prev, removedMessage!]));
      }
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
  }, [supabase, userId, sortMessages, toast]);

  const messageListTeamMembers = useMemo(
    () =>
      teamMembers.map((m) => ({
        ...m,
        role: m.role ?? undefined,
        full_name: m.full_name ?? undefined,
        avatar_url: m.avatar_url ?? undefined,
      })),
    [teamMembers],
  );

  const threadPanelTeamMembers = useMemo(
    () =>
      teamMembers.map((m) => ({
        ...m,
        role: m.role || undefined,
        full_name: m.full_name || undefined,
      })),
    [teamMembers],
  );

  const handleReplyInThread = useCallback(
    (message: ChannelMessageWithUser) => setThreadMessage(message),
    [],
  );

  const handleCloseThread = useCallback(() => setThreadMessage(null), []);

  if (!channel) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white relative">
        {mobileMenuTrigger && (
          <div className="lg:hidden absolute top-3 left-3">{mobileMenuTrigger}</div>
        )}
        <div className="text-center text-muted-foreground max-w-md px-6">
          <div className="h-24 w-24 bg-muted/30 rounded-full flex items-center justify-center mx-auto mb-6 ring-1 ring-border/50">
            <MessageSquare className="h-10 w-10 opacity-50" />
          </div>
          <h3 className="text-2xl font-semibold mb-3 tracking-tight text-foreground">Welcome to Chat</h3>
          <p className="text-[#7c8595] leading-relaxed">
            Select a channel from the sidebar to start chatting with your team, or create a new channel to start a conversation.
          </p>
          {onCreateChannel && (
            <button
              type="button"
              onClick={onCreateChannel}
              className="mt-5 inline-flex items-center gap-2 bg-gray-900 text-white hover:bg-gray-800 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
            >
              <Plus className="h-4 w-4" />
              Create channel
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex bg-white overflow-hidden">
      <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
        <div className="shrink-0">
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
            mobileMenuTrigger={mobileMenuTrigger}
            channelCan={channelCan}
          />
        </div>

        <div className="relative flex-1 min-h-0">
          <div ref={scrollContainerRef} className="h-full overflow-y-auto flex flex-col-reverse" onScroll={handleScroll}>
            <MessageList
              messages={messages}
              loading={initialLoading && messages.length === 0}
              userId={userId}
              projectId={projectId}
              teamMembers={messageListTeamMembers}
              onEditMessage={handleEditMessage}
              onDeleteMessage={handleDeleteMessage}
              onReplyInThread={handleReplyInThread}
              onCreateTask={handleCreateTaskFromMessage}
              creatingTaskForMessageId={creatingTaskForMessageId}
              onCardClick={handleCardClick}
              messagesEndRef={messagesEndRef}
              isOnline={isOnline}
              getUserPresence={getUserPresence}
              channelCan={channelCan}
              channelName={channel.name ?? undefined}
              lastReadAt={lastReadAtRef.current}
              highlightMessageId={highlightMessageId}
              onCreateDM={onCreateDM}
              latestThreadReply={latestThreadReply}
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
          <div className="shrink-0">
            <TypingIndicator users={typingUsers} />
          </div>
        )}

        <div className="shrink-0">
          <MessageComposer
            onSendMessage={handleSendMessage}
            onSendGif={handleSendGif}
            onSendAttachments={handleSendAttachments}
            onSendVoice={handleSendVoice}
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
          onClose={handleCloseThread}
          userId={userId}
          projectId={projectId}
          teamMembers={threadPanelTeamMembers}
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
