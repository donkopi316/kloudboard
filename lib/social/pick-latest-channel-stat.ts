import type { SocialChannelStats, SocialConnection, SocialPlatform } from "@/lib/types/social.types";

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

/**
 * YouTube KPI cards use the lifetime snapshot row, which historically omitted `platform_metrics`.
 * Merge in the latest daily row's `platform_metrics` when the snapshot has nothing to show
 * (so "Native metrics" still lists e.g. youtube_analytics day rows after sync).
 */
export function enrichYoutubeStatForDetails(
  picked: SocialChannelStats | undefined,
  rowsForConnection: SocialChannelStats[],
): SocialChannelStats | undefined {
  if (!picked) return undefined;
  const pm = picked.platform_metrics;
  if (pm && typeof pm === "object") {
    const keys = Object.keys(pm as Record<string, unknown>).filter((k) => k !== "source");
    if (keys.length > 0) return picked;
  }
  const daily = rowsForConnection
    .filter(
      (r) =>
        r.period_start != null &&
        r.platform_metrics &&
        typeof r.platform_metrics === "object" &&
        Object.keys(r.platform_metrics as object).some((k) => k !== "source"),
    )
    .sort((a, b) => new Date(b.period_start!).getTime() - new Date(a.period_start!).getTime())[0];
  if (!daily?.platform_metrics) return picked;
  return {
    ...picked,
    platform_metrics: {
      ...(daily.platform_metrics as Record<string, unknown>),
      ...(picked.platform_metrics as Record<string, unknown>),
    },
  };
}

export type YoutubeConnectionDetailRow = {
  label: string;
  value: string;
  /** When set, render value as a link */
  href?: string;
};

function formatLocalDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

/**
 * Human-readable rows for the YouTube expanded panel when API `platform_metrics` is empty.
 */
export function buildYoutubeConnectionDetailRows(
  connection: SocialConnection,
  stat: SocialChannelStats | undefined,
): YoutubeConnectionDetailRow[] {
  const rows: YoutubeConnectionDetailRow[] = [];
  if (connection.platform_display_name?.trim()) {
    rows.push({ label: "Channel name", value: connection.platform_display_name.trim() });
  }
  if (connection.platform_username?.trim()) {
    rows.push({
      label: "Handle",
      value: `@${connection.platform_username.trim()}`,
    });
  }
  if (connection.platform_user_id?.trim()) {
    rows.push({ label: "YouTube channel ID", value: connection.platform_user_id.trim() });
  }
  if (connection.channel_url?.trim()) {
    const url = connection.channel_url.trim();
    rows.push({ label: "Open channel", value: url, href: url });
  }
  const lastSync = connection.last_sync_at;
  const fetched = stat?.fetched_at;
  const sameInstant =
    lastSync &&
    fetched &&
    Math.abs(new Date(lastSync).getTime() - new Date(fetched).getTime()) < 2000;
  if (sameInstant && lastSync) {
    rows.push({
      label: "Last updated",
      value: formatLocalDateTime(lastSync),
    });
  } else {
    if (lastSync) {
      rows.push({
        label: "Connection synced",
        value: formatLocalDateTime(lastSync),
      });
    }
    if (fetched && !sameInstant) {
      rows.push({
        label: "Stats snapshot",
        value: formatLocalDateTime(fetched),
      });
    }
  }
  return rows;
}
