import type { SocialConnection, SocialChannelStats, SocialPlatform } from "@/lib/types/social.types";
import type { PlatformStat } from "@/components/dashboard/platform-analytics-chart";

/**
 * Daily rows should include period_end; legacy rows may omit it. Chart code requires a closed bucket.
 */
export function coercePeriodEndForDailyRow(
  periodStart: string,
  periodEnd: string | null | undefined,
): string {
  if (periodEnd && String(periodEnd).trim()) return periodEnd;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(periodStart.trim());
  if (!m) return periodStart;
  return `${m[1]}T23:59:59.999Z`;
}

/**
 * Rows for PlatformAnalyticsChart: daily buckets only, with YouTube snapshot guard (same as HomeView).
 */
export function buildChartPlatformStats(params: {
  allHistoricalStats: SocialChannelStats[];
  connections: SocialConnection[];
  /** Latest stat per connection (for YouTube cumulative snapshot detection). */
  latestByConnection: Record<string, SocialChannelStats>;
}): PlatformStat[] {
  const { allHistoricalStats, connections, latestByConnection } = params;

  const ytSnapshotViews = new Map<string, number>();
  for (const [connId, s] of Object.entries(latestByConnection)) {
    const conn = connections.find((c) => c.id === connId);
    if (conn?.platform === "youtube" && s.total_views > 0) {
      ytSnapshotViews.set(connId, s.total_views);
    }
  }

  const out: PlatformStat[] = [];
  for (const stat of allHistoricalStats) {
    const connection = connections.find((c) => c.id === stat.connection_id);
    if (!connection || !stat.period_start) continue;

    const periodEnd = coercePeriodEndForDailyRow(stat.period_start, stat.period_end);
    const platform = connection.platform as SocialPlatform;

    // Some daily rows incorrectly store cumulative channel lifetime views in total_views.
    // Skipping the row also removed subscriber deltas used for the Followers chart.
    let totalViews = stat.total_views;
    let totalWatchHours = stat.total_watch_hours;
    if (platform === "youtube") {
      const cumulativeViews = ytSnapshotViews.get(stat.connection_id);
      if (
        cumulativeViews != null &&
        cumulativeViews > 0 &&
        stat.total_views >= cumulativeViews * 0.5
      ) {
        totalViews = 0;
        totalWatchHours = 0;
      }
    }

    out.push({
      connection_id: stat.connection_id,
      platform,
      subscribers_count: stat.subscribers_count,
      total_views: totalViews,
      total_videos: stat.total_videos,
      likes_count: stat.likes_count,
      total_watch_hours: totalWatchHours,
      estimated_revenue: stat.estimated_revenue,
      ad_revenue: stat.ad_revenue,
      period_start: stat.period_start,
      period_end: periodEnd,
      fetched_at: stat.fetched_at,
    });
  }
  return out;
}
