"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { RealtimeChannel } from "@supabase/supabase-js";

interface PresenceState {
  onlineUsers: Set<string>;
  isOnline: (userId: string) => boolean;
}

export function usePresence(projectId: string, userId: string): PresenceState {
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const supabase = createClient();

  useEffect(() => {
    if (!projectId || !userId) return;

    const channel = supabase.channel(`presence:${projectId}`, {
      config: {
        presence: {
          key: userId,
        },
      },
    });

    channelRef.current = channel;

    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState();
      const users = new Set<string>();
      
      Object.keys(state).forEach((key) => {
        const presences = state[key] as Array<{ user_id?: string }>;
        presences.forEach((presence) => {
          if (presence.user_id) {
            users.add(presence.user_id);
          }
        });
      });
      
      setOnlineUsers(users);
    });

    channel.on("presence", { event: "join" }, ({ key, newPresences }) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        (newPresences as Array<{ user_id?: string }>).forEach((presence) => {
          if (presence.user_id) {
            next.add(presence.user_id);
          }
        });
        return next;
      });
    });

    channel.on("presence", { event: "leave" }, ({ key, leftPresences }) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        (leftPresences as Array<{ user_id?: string }>).forEach((presence) => {
          if (presence.user_id) {
            next.delete(presence.user_id);
          }
        });
        return next;
      });
    });

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.track({
          user_id: userId,
          online_at: new Date().toISOString(),
        });
      }
    });

    return () => {
      channel.unsubscribe();
      channelRef.current = null;
    };
  }, [projectId, userId, supabase]);

  useEffect(() => {
    if (!channelRef.current || !userId) return;

    const handleVisibilityChange = async () => {
      if (document.visibilityState === "visible") {
        await channelRef.current?.track({
          user_id: userId,
          online_at: new Date().toISOString(),
        });
      } else {
        console.log("User left the tab");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [userId]);

  const isOnline = useCallback(
    (checkUserId: string) => onlineUsers.has(checkUserId),
    [onlineUsers]
  );

  return {
    onlineUsers,
    isOnline,
  };
}
