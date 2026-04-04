import { format } from "date-fns";
import type { SocialChannelStats, SocialPlatform } from "@/lib/types/social.types";
import type { PlatformStat } from "@/components/dashboard/platform-analytics-chart";

/**
 * When daily time-series rows are missing for a connection (only snapshot in DB), the chart
 * would show "No data" while Channel Breakdown still shows linked accounts. Add one synthetic
 * bucket per missing connection so the chart renders with values aligned to latest snapshot KPIs.
 */
export function augmentRelevantStatsWithSnapshotFallback(
  relevantStats: PlatformStat[],
  connections: Array<{ id: string; platform: SocialPlatform }>,
  latestByConnection: Record<string, SocialChannelStats> | undefined,
  selectedPlatforms: Set<SocialPlatform>,
  periodStart: Date,
  periodEnd: Date,
): PlatformStat[] {
  if (!latestByConnection || connections.length === 0) return relevantStats;

  const startKey = format(periodStart, "yyyy-MM-dd");
  const endKey = format(periodEnd, "yyyy-MM-dd");
  const withDailyInRange = new Set(relevantStats.map((s) => s.connection_id));

  const todayKey = format(new Date(), "yyyy-MM-dd");
  let dayKey = todayKey;
  if (todayKey < startKey || todayKey > endKey) {
    dayKey = endKey >= startKey ? endKey : startKey;
  }

  const period_start = `${dayKey}T00:00:00.000Z`;
  const period_end = `${dayKey}T23:59:59.999Z`;

  const extra: PlatformStat[] = [];
  for (const c of connections) {
    if (!selectedPlatforms.has(c.platform)) continue;
    if (withDailyInRange.has(c.id)) continue;
    const snap = latestByConnection[c.id];
    if (!snap) continue;

    let subs = snap.subscribers_count ?? 0;
    if (c.platform === "instagram" && snap.platform_metrics && typeof snap.platform_metrics === "object") {
      const ft = (snap.platform_metrics as { followers_total?: number }).followers_total;
      if (typeof ft === "number") subs = ft;
    }

    extra.push({
      connection_id: c.id,
      platform: c.platform,
      subscribers_count: subs,
      total_views: snap.total_views ?? 0,
      total_videos: snap.total_videos ?? 0,
      likes_count: snap.likes_count ?? 0,
      total_watch_hours: snap.total_watch_hours ?? 0,
      estimated_revenue: snap.estimated_revenue ?? 0,
      ad_revenue: snap.ad_revenue ?? 0,
      period_start,
      period_end,
      fetched_at: snap.fetched_at,
    });
  }

  if (extra.length === 0) return relevantStats;
  return [...relevantStats, ...extra];
}
