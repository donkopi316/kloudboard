"use client";

import { useEffect, useState } from "react";
import type { Notification } from "@/lib/types/notification.types";
import { createClient } from "@/lib/supabase/client";

/**
 * User notifications hook used by the global inbox.
 *
 * This reads directly from the Supabase `notifications` table so that what you
 * see in the Inbox always matches the rows in the database for the user.
 */
export function useUserNotifications(userId: string | null | undefined) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    const supabase = createClient();

    const fetchNotifications = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from("notifications")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50);

        if (error || !data) {
          setNotifications([]);
          setUnreadCount(0);
          return;
        }

        const filtered = (data as Notification[]).filter(
          (n) =>
            !["comment_mention", "reply", "thread", "payment_request"].includes(
              n.type,
            ),
        );

        setNotifications(filtered);
        setUnreadCount(filtered.filter((n) => !n.read).length);
      } catch {
        setNotifications([]);
        setUnreadCount(0);
      } finally {
        setLoading(false);
      }
    };

    void fetchNotifications();
  }, [userId]);

  const updateFromNewNotification = (notification: Notification) => {
    setNotifications((prev) => {
      // Avoid duplicates when initial fetch and realtime both deliver the same row
      const existingWithoutCurrent = prev.filter((n) => n.id !== notification.id);
      const next = [notification, ...existingWithoutCurrent].slice(0, 50);
      setUnreadCount(next.filter((n) => !n.read).length);
      return next;
    });
  };

  const markAllAsReadInState = () => {
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      setUnreadCount(0);
      return next;
    });
  };

  const markOneAsReadInState = (id: string) => {
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      setUnreadCount(next.filter((n) => !n.read).length);
      return next;
    });
  };

  return {
    notifications,
    unreadCount,
    loading,
    setNotifications,
    updateFromNewNotification,
    markAllAsReadInState,
    markOneAsReadInState,
  };
}
