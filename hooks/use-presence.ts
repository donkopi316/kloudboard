"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { RealtimeChannel } from "@supabase/supabase-js";
interface DayAvailability {
  enabled: boolean;
  start: string;
  end: string;
}

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
  availability?: Record<string, DayAvailability>;
}

interface PresenceState {
  onlineUsers: Set<string>;
  isOnline: (userId: string) => boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

const DEFAULT_AVAILABILITY: Record<string, DayAvailability> = {
  monday: { enabled: true, start: "09:00", end: "17:00" },
  tuesday: { enabled: true, start: "09:00", end: "17:00" },
  wednesday: { enabled: true, start: "09:00", end: "17:00" },
  thursday: { enabled: true, start: "09:00", end: "17:00" },
  friday: { enabled: true, start: "09:00", end: "17:00" },
  saturday: { enabled: false, start: "09:00", end: "17:00" },
  sunday: { enabled: false, start: "09:00", end: "17:00" },
};

export function usePresence(projectId: string, userId: string): PresenceState {
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [userPresenceMap, setUserPresenceMap] = useState<Map<string, UserPresenceInfo>>(new Map());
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
      const presenceMap = new Map<string, UserPresenceInfo>();

      Object.keys(state).forEach((key) => {
        const presences = state[key] as Array<{ user_id?: string; timezone?: string; online_at?: string; availability?: Record<string, DayAvailability> }>;
        presences.forEach((presence) => {
          if (presence.user_id) {
            users.add(presence.user_id);
            presenceMap.set(presence.user_id, {
              user_id: presence.user_id,
              timezone: presence.timezone,
              online_at: presence.online_at,
              availability: presence.availability,
            });
          }
        });
      });

      setOnlineUsers(users);
      setUserPresenceMap(presenceMap);
    });

    channel.on("presence", { event: "join" }, ({ key, newPresences }) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        (newPresences as Array<{ user_id?: string; timezone?: string; online_at?: string }>).forEach((presence) => {
          if (presence.user_id) {
            next.add(presence.user_id);
          }
        });
        return next;
      });
      setUserPresenceMap((prev) => {
        const next = new Map(prev);
        (newPresences as Array<{ user_id?: string; timezone?: string; online_at?: string; availability?: Record<string, DayAvailability> }>).forEach((presence) => {
          if (presence.user_id) {
            next.set(presence.user_id, {
              user_id: presence.user_id,
              timezone: presence.timezone,
              online_at: presence.online_at,
              availability: presence.availability,
            });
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

    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.track({
          user_id: userId,
          online_at: new Date().toISOString(),
          timezone: userTimezone,
          availability: DEFAULT_AVAILABILITY,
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
        const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        await channelRef.current?.track({
          user_id: userId,
          online_at: new Date().toISOString(),
          timezone: userTimezone,
          availability: DEFAULT_AVAILABILITY,
        });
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

  const getUserPresence = useCallback(
    (checkUserId: string) => userPresenceMap.get(checkUserId),
    [userPresenceMap]
  );

  return {
    onlineUsers,
    isOnline,
    getUserPresence,
  };
}
