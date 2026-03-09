"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import type { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { useAuth } from "@/contexts/auth-context";

/**
 * Shared hook for loading notification preferences.
 * Uses apiFetch so requests go to the backend with the same auth and URL as the rest of the app.
 * Only runs when the user is authenticated and auth loading is complete to avoid 401s.
 */
export function useNotificationPreferences(userId?: string | null) {
  const { user, loading } = useAuth();
  const enabled =
    !loading && (userId !== undefined ? Boolean(userId) : Boolean(user));

  return useQuery<NotificationPreferences | null>({
    queryKey: ["notificationPreferences", userId ?? "self"],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const response = await apiFetch("/api/notifications/preferences");

      if (response.status === 404) {
        return null;
      }

      if (!response.ok) {
        throw new Error(
          `Failed to load notification preferences (status ${response.status})`,
        );
      }

      const data = (await response.json()) as { preferences?: NotificationPreferences } | NotificationPreferences;
      if (!data) {
        return null;
      }

      const prefs = (data as { preferences?: NotificationPreferences }).preferences ??
        (data as NotificationPreferences);

      return (prefs ?? null) as NotificationPreferences | null;
    },
  });
}

