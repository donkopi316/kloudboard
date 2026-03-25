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

async function fetchSocialConnections(): Promise<SocialConnectionsData> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    return { connections: [], stats: {}, allHistoricalStats: [] };
  }
  const response = await apiFetch("/api/social/connections", {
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
  // Only fetch stats from last 18 months to prevent unbounded payloads
  const eighteenMonthsAgo = new Date();
  eighteenMonthsAgo.setMonth(eighteenMonthsAgo.getMonth() - 18);
  const { data: statsData } = await supabase
    .from("social_channel_stats")
    .select("*")
    .in("connection_id", connectionIds)
    .gte("fetched_at", eighteenMonthsAgo.toISOString())
    .order("fetched_at", { ascending: false })
    .limit(2000);
  const allHistoricalStats = (statsData ?? []) as SocialChannelStats[];
  const latestStats: Record<string, SocialChannelStats> = {};
  allHistoricalStats.forEach((stat) => {
    if (!latestStats[stat.connection_id]) {
      latestStats[stat.connection_id] = stat;
    }
  });
  return { connections, stats: latestStats, allHistoricalStats };
}

export function useSocialConnections(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [SOCIAL_CONNECTIONS_QUERY_KEY],
    queryFn: fetchSocialConnections,
    enabled: options?.enabled !== false,
    staleTime: 60 * 1000,
  });
}
