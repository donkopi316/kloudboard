/** Fired after channel stats are written (manual refresh, OAuth follow-up sync, bulk refresh, disconnect). */
export const SOCIAL_CHANNEL_STATS_UPDATED_EVENT = "socialChannelStatsUpdated" as const;

export function dispatchSocialChannelStatsUpdated(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SOCIAL_CHANNEL_STATS_UPDATED_EVENT));
}
