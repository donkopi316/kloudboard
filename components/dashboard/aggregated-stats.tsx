"use client";

import { cn } from "@/lib/utils";
import {
  SocialChannelStats,
  SocialConnection,
  PLATFORM_CONFIGS,
  formatNumber,
  formatRevenue,
  formatWatchHours
} from "@/lib/types/social.types";

interface AggregatedStatsProps {
  stats: SocialChannelStats[];
  connections?: SocialConnection[];
}

export function AggregatedStats({ stats, connections = [] }: AggregatedStatsProps) {
  const viewsEligibleIds = new Set(
    connections
      .filter((c) => PLATFORM_CONFIGS[c.platform]?.hasViews !== false)
      .map((c) => c.id),
  );

  const totals = stats.reduce(
    (acc, stat) => ({
      subscribers: acc.subscribers + (stat.subscribers_count || 0),
      views: acc.views + (viewsEligibleIds.size === 0 || viewsEligibleIds.has(stat.connection_id) ? (stat.total_views || 0) : 0),
      watchHours: acc.watchHours + (stat.total_watch_hours || 0),
      videos: acc.videos + (stat.total_videos || 0),
      revenue: acc.revenue + (stat.estimated_revenue || 0),
      engagement: acc.engagement + (stat.likes_count || 0) + (stat.comments_count || 0),
    }),
    { subscribers: 0, views: 0, watchHours: 0, videos: 0, revenue: 0, engagement: 0 }
  );

  const statItems = [
    {
      label: "Followers",
      value: formatNumber(totals.subscribers),
    },
    {
      label: "Views",
      value: formatNumber(totals.views),
    },
    {
      label: "Watch time", 
      value: formatWatchHours(totals.watchHours),
    },
    {
      label: "Revenue",
      value: formatRevenue(totals.revenue),
      highlight: true
    },
  ];

  return (
    <div className="grid grid-cols-4 gap-8 mb-8">
      {statItems.map((stat) => (
        <div key={stat.label}>
          <div className="text-3xl font-light text-gray-900 mb-1 tracking-tight">
            {stat.value}
          </div>
          <div className={cn(
            "text-sm font-medium tracking-wide",
            stat.highlight ? "text-primary" : "text-gray-500"
          )}>
            {stat.label.toUpperCase()}
          </div>
        </div>
      ))}
    </div>
  );
}

