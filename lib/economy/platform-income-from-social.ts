import { apiFetch } from "@/lib/api-client";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PLATFORM_CONFIGS,
  type SocialChannelStats,
  type SocialConnection,
  type SocialPlatform,
} from "@/lib/types/social.types";

/** Synthetic income row ids from connected platforms (YouTube, etc.) */
export const PLATFORM_INCOME_ID_PREFIX = "platform-";

export function isPlatformSyntheticIncomeId(id: string): boolean {
  return id.startsWith(PLATFORM_INCOME_ID_PREFIX);
}

export type PlatformIncomeRow = {
  id: string;
  name: string;
  amount: number;
  date: string;
  is_recurring: false;
  project_id: string;
  _platform?: SocialPlatform | string;
};

/**
 * When `period_start` is set (daily analytics rows), sum estimated revenue for that connection
 * since `sinceCalendarDate`. Otherwise fall back to the latest row by `fetched_at` (legacy snapshots).
 */
function connectionRevenueTotal(
  stats: SocialChannelStats[],
  connectionId: string,
  sinceCalendarDate: string
): number {
  const connStats = stats.filter((s) => s.connection_id === connectionId);
  const withPeriod = connStats.filter((s) => s.period_start != null && String(s.period_start).length > 0);
  if (withPeriod.length > 0) {
    const sinceMs = new Date(`${sinceCalendarDate}T00:00:00.000Z`).getTime();
    return withPeriod.reduce((sum, s) => {
      const t = new Date(s.period_start as string).getTime();
      if (Number.isNaN(t) || t < sinceMs) return sum;
      return sum + (Number(s.estimated_revenue) || 0);
    }, 0);
  }
  let latest: SocialChannelStats | undefined;
  for (const s of connStats) {
    if (!latest || new Date(s.fetched_at) > new Date(latest.fetched_at)) latest = s;
  }
  return latest ? Number(latest.estimated_revenue) || 0 : 0;
}

/**
 * Build synthetic income entries from `social_channel_stats`, matching Economy admin behavior:
 * one row per month for the last 12 months, amount = (rolling revenue total) / 12.
 */
export async function fetchPlatformIncomeFromSocialStats(
  supabase: SupabaseClient,
  projectId: string
): Promise<PlatformIncomeRow[]> {
  try {
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
    const dateFilter = twelveMonthsAgo.toISOString().split("T")[0];

    const connRes = await apiFetch("/api/social/connections");
    if (!connRes.ok) return [];
    const conns: SocialConnection[] = await connRes.json();
    const activeConns = Array.isArray(conns) ? conns.filter((c) => c.is_connected) : [];
    if (activeConns.length === 0) return [];

    const connIds = activeConns.map((c) => c.id);
    // Load all stats for these connections. Do not filter only by `fetched_at`:
    // daily rows may have stale `fetched_at` while `period_start` still falls in range;
    // excluding them made revenue look $0 and hid platform income entirely.
    const { data: statsData } = await supabase
      .from("social_channel_stats")
      .select("*")
      .in("connection_id", connIds);

    const stats = (statsData ?? []) as SocialChannelStats[];
    const entries: PlatformIncomeRow[] = [];
    const now = new Date();

    for (const conn of activeConns) {
      const totalRev = connectionRevenueTotal(stats, conn.id, dateFilter);
      // Skip connections with no revenue — empty $0 rows are noise on fresh projects.
      // The Channel Breakdown already proves the platform is connected.
      if (totalRev <= 0) continue;
      const platformName =
        PLATFORM_CONFIGS[conn.platform as SocialPlatform]?.name || conn.platform;
      const monthlyAmount = Math.round((totalRev / 12) * 100) / 100;

      for (let i = 0; i < 12; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 15);
        const monthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        entries.push({
          id: `${PLATFORM_INCOME_ID_PREFIX}${conn.platform}-${monthStr}`,
          name: `${platformName} Revenue`,
          amount: monthlyAmount,
          date: `${monthStr}-15`,
          is_recurring: false,
          project_id: projectId,
          _platform: conn.platform,
        });
      }
    }

    return entries;
  } catch {
    return [];
  }
}
