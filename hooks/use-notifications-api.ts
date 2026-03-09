"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import type { Notification } from "@/lib/types/notification.types";
import { useAuth } from "@/contexts/auth-context";

type ApiNotification = Notification & {
  read?: boolean;
};

interface NotificationsResponse {
  notifications?: ApiNotification[];
  data?: { notifications?: ApiNotification[] };
}

export function useNotificationsApi(userId?: string | null) {
  const { loading } = useAuth();
  // Wait for auth to finish loading before making requests to avoid 401s
  const enabled = !loading && Boolean(userId);

  return useQuery<ApiNotification[]>({
    queryKey: ["notificationsApi", userId ?? "anonymous"],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const res = await apiFetch("/api/notifications");
      if (!res.ok) {
        throw new Error(`Failed to fetch notifications (status ${res.status})`);
      }
      const json = (await res.json()) as NotificationsResponse | ApiNotification[];
      if (Array.isArray(json)) {
        return json;
      }
      const list =
        json.notifications ??
        json.data?.notifications ??
        [];
      return Array.isArray(list) ? list : [];
    },
  });
}

