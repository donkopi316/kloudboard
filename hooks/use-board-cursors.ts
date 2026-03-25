"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

export interface CursorInfo {
  user_id: string;
  name: string;
  avatar_url?: string;
  /** Pixel position relative to the scroll content */
  x: number;
  y: number;
  ts: number;
  /** ID of the card being hovered */
  cardId?: string;
  /** Activity state */
  activity?: "idle" | "dragging";
  /** Title of card being dragged */
  dragTitle?: string;
  /** ID of card being dragged (so receiver can render a preview) */
  dragVideoId?: string;
}

export interface BoardEvent {
  type: "card_moved" | "card_created" | "card_deleted" | "card_updated" | "column_reordered" | "card_editing_start" | "card_editing_end";
  videoId?: string;
  newStatus?: string;
  userId: string;
  userName?: string;
}

interface UseBoardCursorsOptions {
  boardId: string | undefined;
  userId: string | undefined;
  userName: string;
  userAvatar?: string;
  containerRef: React.RefObject<HTMLElement | null>;
}

const THROTTLE_MS = 50;
const STALE_MS = 5000;

const CURSOR_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e",
  "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899",
];

export function getCursorColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) - hash + userId.charCodeAt(i)) | 0;
  }
  return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length];
}

export function useBoardCursors({
  boardId,
  userId,
  userName,
  userAvatar,
  containerRef,
}: UseBoardCursorsOptions) {
  const [cursors, setCursors] = useState<Map<string, CursorInfo>>(new Map());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastSentRef = useRef(0);
  const boardEventListenersRef = useRef<Set<(e: BoardEvent) => void>>(new Set());
  /** Ref holding the currently dragged video info (set by broadcastDragStart, cleared by broadcastDragEnd) */
  const dragRef = useRef<{ videoId: string; title: string } | null>(null);

  const userRef = useRef({ userId, userName, userAvatar });
  userRef.current = { userId, userName, userAvatar };

  const isDev = process.env.NODE_ENV === "development";

  // Subscribe to broadcasts
  useEffect(() => {
    if (!boardId || !userId) {
      if (isDev) console.log("[cursors] skipping — boardId:", boardId, "userId:", userId);
      return;
    }
    if (isDev) console.log(`[cursors] subscribing to cursors:${boardId}`);

    const supabase = createClient();
    const channel = supabase.channel(`cursors:${boardId}`, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;

    channel.on("broadcast", { event: "cursor" }, ({ payload }) => {
      const info = payload as CursorInfo;
      if (info.user_id === userId) return;
      setCursors((prev) => new Map(prev).set(info.user_id, info));
    });

    channel.on("broadcast", { event: "cursor_leave" }, ({ payload }) => {
      setCursors((prev) => {
        if (!prev.has(payload.user_id)) return prev;
        const next = new Map(prev);
        next.delete(payload.user_id);
        return next;
      });
    });

    channel.on("broadcast", { event: "board_event" }, ({ payload }) => {
      const evt = payload as BoardEvent;
      if (evt.userId === userId) return;
      boardEventListenersRef.current.forEach((fn) => fn(evt));
    });

    channel.subscribe((status) => {
      if (isDev) console.log(`[cursors] channel status: ${status}`);
    });

    return () => {
      channel.send({ type: "broadcast", event: "cursor_leave", payload: { user_id: userId } });
      channel.unsubscribe();
      channelRef.current = null;
    };
  }, [boardId, userId, isDev]);

  // Mousemove handler — broadcasts cursor + drag state
  const handleMouseMove = useCallback((e: MouseEvent) => {
    const now = Date.now();
    if (now - lastSentRef.current < THROTTLE_MS) return;
    lastSentRef.current = now;

    const container = containerRef.current;
    const ch = channelRef.current;
    const { userId: uid, userName: name, userAvatar: avatar } = userRef.current;
    if (!container || !ch || !uid) return;

    const rect = container.getBoundingClientRect();
    const x = e.clientX - rect.left + container.scrollLeft;
    const y = e.clientY - rect.top + container.scrollTop;

    const drag = dragRef.current;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const cardEl = el?.closest("[data-card-id]") as HTMLElement | null;
    const cardId = cardEl?.dataset.cardId;

    ch.send({
      type: "broadcast",
      event: "cursor",
      payload: {
        user_id: uid, name, avatar_url: avatar, x, y, ts: now,
        cardId: drag ? undefined : cardId,
        activity: drag ? "dragging" : "idle",
        dragTitle: drag?.title,
        dragVideoId: drag?.videoId,
      } satisfies CursorInfo,
    });
  }, [containerRef]);

  const handleMouseLeave = useCallback(() => {
    const { userId: uid } = userRef.current;
    if (uid && channelRef.current) {
      channelRef.current.send({ type: "broadcast", event: "cursor_leave", payload: { user_id: uid } });
    }
  }, []);

  // Attach listeners — retry until container is available
  useEffect(() => {
    if (!boardId || !userId) return;
    let attached = false;
    let container: HTMLElement | null = null;

    const tryAttach = () => {
      container = containerRef.current;
      if (!container) return false;
      if (isDev) console.log("[cursors] mousemove listener attached");
      container.addEventListener("mousemove", handleMouseMove);
      container.addEventListener("mouseleave", handleMouseLeave);
      attached = true;
      return true;
    };

    if (!tryAttach()) {
      const interval = setInterval(() => {
        if (tryAttach()) clearInterval(interval);
      }, 500);
      return () => {
        clearInterval(interval);
        if (attached && container) {
          container.removeEventListener("mousemove", handleMouseMove);
          container.removeEventListener("mouseleave", handleMouseLeave);
        }
      };
    }

    return () => {
      if (container) {
        container.removeEventListener("mousemove", handleMouseMove);
        container.removeEventListener("mouseleave", handleMouseLeave);
      }
    };
  }, [boardId, userId, handleMouseMove, handleMouseLeave, containerRef, isDev]);

  // Prune stale cursors
  useEffect(() => {
    const interval = setInterval(() => {
      setCursors((prev) => {
        const now = Date.now();
        let changed = false;
        const next = new Map<string, CursorInfo>();
        prev.forEach((c, id) => {
          if (now - c.ts < STALE_MS) next.set(id, c);
          else changed = true;
        });
        return changed ? next : prev;
      });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // Drag lifecycle — sets ref so mousemove includes drag info
  const broadcastDragStart = useCallback((videoId: string, title: string) => {
    dragRef.current = { videoId, title };
  }, []);

  const broadcastDragEnd = useCallback(() => {
    dragRef.current = null;
  }, []);

  // Broadcast board mutations
  const broadcastBoardEvent = useCallback((evt: Omit<BoardEvent, "userId" | "userName">) => {
    const ch = channelRef.current;
    const { userId: uid, userName: name } = userRef.current;
    if (!ch || !uid) return;
    ch.send({ type: "broadcast", event: "board_event", payload: { ...evt, userId: uid, userName: name } });
  }, []);

  const onBoardEvent = useCallback((fn: (e: BoardEvent) => void) => {
    boardEventListenersRef.current.add(fn);
    return () => { boardEventListenersRef.current.delete(fn); };
  }, []);

  // DEV ONLY
  useEffect(() => {
    if (!isDev) return;
    (window as any).__injectCursor = (info: CursorInfo) => {
      setCursors((prev) => new Map(prev).set(info.user_id, info));
    };
    return () => { delete (window as any).__injectCursor; };
  }, [isDev]);

  return { cursors, broadcastDragStart, broadcastDragEnd, broadcastBoardEvent, onBoardEvent };
}
