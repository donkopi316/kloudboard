"use client";

import { Button } from "@/components/ui/button";
import { ExternalLink, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SocialConnection,
  SocialChannelStats,
  SocialPlatform,
  PLATFORM_CONFIGS,
  formatNumber,
  formatRevenue,
  formatWatchHours
} from "@/lib/types/social.types";

interface ChannelsTableProps {
  connections: SocialConnection[];
  stats: Record<string, SocialChannelStats>;
  onRefresh?: (platform: SocialPlatform) => void;
  isRefreshing?: string | null;
}

export function ChannelsTable({ connections, stats, onRefresh, isRefreshing }: ChannelsTableProps) {
  const getMainMetric = (connection: SocialConnection, channelStats?: SocialChannelStats) => {
    if (!channelStats) return { label: "No data", value: "—" };

    switch (connection.platform) {
      case 'youtube':
        return {
          label: "Subscribers",
          value: formatNumber(channelStats.subscribers_count || 0)
        };
      default:
        return {
          label: "Followers", 
          value: formatNumber(channelStats.subscribers_count || 0)
        };
    }
  };

  const getSecondaryMetric = (connection: SocialConnection, channelStats?: SocialChannelStats) => {
    if (!channelStats) return { label: "—", value: "—" };

    switch (connection.platform) {
      case 'youtube':
        return { label: "Views", value: formatNumber(channelStats.total_views || 0) };
      case 'instagram':
        return { label: "Impressions (28d)", value: formatNumber(channelStats.total_views || 0) };
      case 'tiktok':
        return { label: "Likes", value: formatNumber(channelStats.likes_count || 0) };
      case 'twitter':
        return { label: "Posts", value: formatNumber(channelStats.total_videos || 0) };
      default:
        return { label: "Views", value: formatNumber(channelStats.total_views || 0) };
    }
  };

  const getRevenueMetric = (connection: SocialConnection, channelStats?: SocialChannelStats) => {
    if (!channelStats) return null;
    const config = PLATFORM_CONFIGS[connection.platform];
    if (!config?.hasRevenue) return null;

    return {
      label: "Revenue",
      value: formatRevenue(channelStats.estimated_revenue || 0)
    };
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200">
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-medium text-gray-900">Connected Channels</h3>
          <span className="text-sm text-gray-500">{connections.length} channels</span>
        </div>
      </div>

      <div className="divide-y divide-gray-200">
        {connections.map((connection) => {
          const config = PLATFORM_CONFIGS[connection.platform];
          const channelStats = stats[connection.id];
          const mainMetric = getMainMetric(connection, channelStats);
          const secondaryMetric = getSecondaryMetric(connection, channelStats);
          const revenueMetric = getRevenueMetric(connection, channelStats);
          const hasError = connection.connection_error;

          return (
            <div key={connection.id} className="px-6 py-4 hover:bg-gray-50/50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center",
                      config.color === "text-red-500" ? "bg-red-50" :
                      config.color === "text-pink-500" ? "bg-pink-50" :
                      config.color === "text-blue-500" ? "bg-blue-50" :
                      config.color === "text-gray-900" ? "bg-gray-100" :
                      "bg-gray-50"
                    )}>
                      <div className={cn("w-4 h-4", config.color)}>
                        {config.name === "YouTube" && "▶"}
                        {config.name === "Instagram" && "📷"}
                        {config.name === "TikTok" && "🎵"}
                        {config.name === "Facebook" && "f"}
                        {config.name === "X (Twitter)" && "𝕏"}
                      </div>
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{config.name}</p>
                      {connection.platform_username && (
                        <p className="text-sm text-gray-500">@{connection.platform_username}</p>
                      )}
                    </div>
                  </div>

                  {hasError && (
                    <div className="px-2 py-1 bg-red-50 rounded text-xs font-medium text-red-700">
                      Connection error
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-8">
                  <div className="text-right">
                    <p className="font-medium text-gray-900 tabular-nums">{mainMetric.value}</p>
                    <p className="text-xs text-gray-500">{mainMetric.label}</p>
                  </div>

                  <div className="text-right">
                    <p className="font-medium text-gray-900 tabular-nums">{secondaryMetric.value}</p>
                    <p className="text-xs text-gray-500">{secondaryMetric.label}</p>
                  </div>

                  {revenueMetric && (
                    <div className="text-right">
                      <p className="font-medium text-primary tabular-nums">{revenueMetric.value}</p>
                      <p className="text-xs text-gray-500">{revenueMetric.label}</p>
                    </div>
                  )}

                  <div className="flex items-center gap-1">
                    {connection.channel_url && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-gray-400 hover:text-gray-600"
                        onClick={() => window.open(connection.channel_url!, '_blank')}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {onRefresh && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-gray-400 hover:text-gray-600"
                        onClick={() => onRefresh(connection.platform)}
                        disabled={isRefreshing === connection.platform}
                      >
                        <RefreshCw className={cn(
                          "h-3.5 w-3.5",
                          isRefreshing === connection.platform && "animate-spin"
                        )} />
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {connection.last_sync_at && (
                <div className="mt-3 text-xs text-gray-400">
                  Last synced: {new Date(connection.last_sync_at).toLocaleDateString()} at {new Date(connection.last_sync_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              )}
            </div>
          );
        })}

        {connections.length === 0 && (
          <div className="px-6 py-12 text-center">
            <p className="text-gray-500">No channels connected yet</p>
          </div>
        )}
      </div>
    </div>
  );
}
