import type { SocialChannelStats, SocialPlatform } from "@/lib/types/social.types";

/**
 * Pick the best row for KPI cards: YouTube prefers lifetime snapshot (`period_start` null).
 * Instagram uses `platform_metrics.followers_total` on the latest day when present.
 */
export function pickLatestChannelStat(
  rows: SocialChannelStats[],
  platform: SocialPlatform,
): SocialChannelStats | null {
  if (rows.length === 0) return null;

  if (platform === "youtube") {
    const snap = rows.find((r) => r.period_start == null);
    if (snap) return snap;
  }

  let best = rows[0];
  for (const r of rows) {
    const tb = best.period_start ? new Date(best.period_start).getTime() : -1;
    const tr = r.period_start ? new Date(r.period_start).getTime() : -1;
    if (tr > tb) best = r;
    else if (tr === tb && new Date(r.fetched_at).getTime() > new Date(best.fetched_at).getTime()) {
      best = r;
    }
  }

  if (platform === "instagram" && best.platform_metrics && typeof best.platform_metrics === "object") {
    const m = best.platform_metrics as { followers_total?: number };
    if (typeof m.followers_total === "number") {
      return { ...best, subscribers_count: m.followers_total };
    }
  }
  return best;
}
