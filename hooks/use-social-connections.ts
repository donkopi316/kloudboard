"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import type {
  SocialConnection,
  SocialChannelStats,
  SocialPlatform,
} from "@/lib/types/social.types";
import { pickLatestChannelStat } from "@/lib/social/pick-latest-channel-stat";
import {
  SOCIAL_CHANNEL_STATS_QUERY_TIMEOUT_MS,
  withTimeout,
} from "@/lib/utils/promise-timeout";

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

  const STATS_CAP = 8000;

  let statsRows: SocialChannelStats[] = [];
  try {
    const res = await withTimeout(
      supabase
        .from("social_channel_stats")
        .select("*")
        .in("connection_id", connectionIds)
        .gte("fetched_at", since)
        .order("fetched_at", { ascending: false })
        .limit(STATS_CAP),
      SOCIAL_CHANNEL_STATS_QUERY_TIMEOUT_MS,
      "social_channel_stats",
    );
    if (res.error) {
      console.warn("[socialConnections] stats load:", res.error.message);
    }
    statsRows = (res.data ?? []) as SocialChannelStats[];
  } catch (e) {
    console.warn(
      "[socialConnections] stats load failed or timed out:",
      e instanceof Error ? e.message : e,
    );
    statsRows = [];
  }

  const allHistoricalStats = statsRows as SocialChannelStats[];
  const byConn = new Map<string, SocialChannelStats[]>();
  for (const s of allHistoricalStats) {
    if (!byConn.has(s.connection_id)) byConn.set(s.connection_id, []);
    byConn.get(s.connection_id)!.push(s);
  }

  const latestStats: Record<string, SocialChannelStats> = {};
  for (const c of connections) {
    const list = byConn.get(c.id) ?? [];
    const picked = pickLatestChannelStat(list, c.platform as SocialPlatform);
    if (picked) latestStats[c.id] = picked;
  }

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
