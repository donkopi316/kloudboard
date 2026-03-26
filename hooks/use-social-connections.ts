"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import type {
  SocialConnection,
  SocialChannelStats,
} from "@/lib/types/social.types";

export const SOCIAL_CONNECTIONS_QUERY_KEY = "socialConnections";

export interface SocialConnectionsData {
  connections: SocialConnection[];
  stats: Record<string, SocialChannelStats>;
  allHistoricalStats: SocialChannelStats[];
}

async function fetchSocialConnections(projectId?: string): Promise<SocialConnectionsData> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    return { connections: [], stats: {}, allHistoricalStats: [] };
  }
  const qs =
    typeof projectId === "string" && projectId.trim()
      ? `?projectId=${encodeURIComponent(projectId.trim())}`
      : "";
  const response = await apiFetch(`/api/social/connections${qs}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) {
    return { connections: [], stats: {}, allHistoricalStats: [] };
  }
  const connectionsData = (await response.json()) as SocialConnection[];
  const connections = Array.isArray(connectionsData) ? connectionsData : [];
  if (connections.length === 0) {
    return { connections, stats: {}, allHistoricalStats: [] };
  }
  const connectionIds = connections.map((c) => c.id);
  const eighteenMonthsAgo = new Date();
  eighteenMonthsAgo.setMonth(eighteenMonthsAgo.getMonth() - 18);
  const since = eighteenMonthsAgo.toISOString();

  // Latest row per connection (by fetched_at). A single global `.limit(2000)` can omit a
  // platform's newest row when another connection has many daily history rows.
  const [latestRows, historicalResponse] = await Promise.all([
    Promise.all(
      connectionIds.map((connectionId) =>
        supabase
          .from("social_channel_stats")
          .select("*")
          .eq("connection_id", connectionId)
          .gte("fetched_at", since)
          .order("fetched_at", { ascending: false })
          .limit(1)
          .maybeSingle()
          .then(({ data, error }) => {
            if (error) {
              console.warn(
                "[socialConnections] latest stat for connection",
                connectionId,
                error.message,
              );
              return null;
            }
            return data as SocialChannelStats | null;
          }),
      ),
    ),
    supabase
      .from("social_channel_stats")
      .select("*")
      .in("connection_id", connectionIds)
      .gte("fetched_at", since)
      .order("fetched_at", { ascending: false })
      .limit(2000),
  ]);

  const latestStats: Record<string, SocialChannelStats> = {};
  connectionIds.forEach((id, i) => {
    const row = latestRows[i];
    if (row) latestStats[id] = row;
  });

  const allHistoricalStats = (historicalResponse.data ?? []) as SocialChannelStats[];

  return { connections, stats: latestStats, allHistoricalStats };
}

export function useSocialConnections(options?: {
  enabled?: boolean;
  /** Scope list to current project + legacy null-project rows; backend dedupes one row per platform. */
  projectId?: string;
}) {
  const projectId = options?.projectId?.trim() ?? "";
  return useQuery({
    queryKey: [SOCIAL_CONNECTIONS_QUERY_KEY, projectId],
    queryFn: () => fetchSocialConnections(projectId || undefined),
    enabled: options?.enabled !== false,
    staleTime: 60 * 1000,
  });
}
