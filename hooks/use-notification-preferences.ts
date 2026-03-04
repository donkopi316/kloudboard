"use client";

import { useQuery } from "@tanstack/react-query";
import { normalCall } from "@/lib/axios";
import type { NotificationPreferences } from "@/lib/types/notification-preferences.types";

/**
 * Shared hook for loading notification preferences.
 * Ensures `/notifications/preferences` is fetched at most once per user/session
 * and reused across components via React Query.
 */
export function useNotificationPreferences(userId?: string | null) {
  const enabled = userId === undefined ? true : Boolean(userId);

  return useQuery<NotificationPreferences | null>({
    queryKey: ["notificationPreferences", userId ?? "self"],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const response = await normalCall.get("/notifications/preferences");

      if (response.status === 404) {
        return null;
      }

      if (response.status !== 200) {
        throw new Error(
          `Failed to load notification preferences (status ${response.status})`,
        );
      }

      const data = response.data;
      if (!data) {
        return null;
      }

      const prefs = (data as { preferences?: NotificationPreferences }).preferences ??
        (data as NotificationPreferences);

      return (prefs ?? null) as NotificationPreferences | null;
    },
  });
}

