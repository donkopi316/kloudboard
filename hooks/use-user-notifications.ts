"use client";

import { useEffect, useState } from "react";
import type { Notification } from "@/lib/types/notification.types";
import { useNotificationsApi } from "@/hooks/use-notifications-api";

export function useUserNotifications(userId: string | null | undefined) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notificationsQuery = useNotificationsApi(userId ?? undefined);

  useEffect(() => {
    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    const raw = (notificationsQuery.data ?? []) as Notification[];
    const filtered = raw
      .filter(
        (n) =>
          !["comment_mention", "reply", "thread", "payment_request"].includes(
            n.type,
          ),
      )
      .slice(0, 50);

    setNotifications(filtered);
    setUnreadCount(filtered.filter((n) => !n.read).length);
  }, [userId, notificationsQuery.data]);

  const updateFromNewNotification = (notification: Notification) => {
    setNotifications((prev) => {
      const next = [notification, ...prev].slice(0, 50);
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
    loading: notificationsQuery.isLoading,
    setNotifications,
    updateFromNewNotification,
    markAllAsReadInState,
    markOneAsReadInState,
  };
}

