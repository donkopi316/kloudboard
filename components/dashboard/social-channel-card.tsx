"use client";

import {
  Youtube,
  Instagram,
  Facebook,
  Music2,
  Users,
  Eye,
  Clock,
  Video,
  DollarSign,
  TrendingUp,
  ExternalLink,
  RefreshCw,
  AlertCircle
} from "lucide-react";
import { SiX } from "react-icons/si";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  SocialPlatform,
  SocialConnection,
  SocialChannelStats,
  PLATFORM_CONFIGS,
  formatNumber,
  formatRevenue,
  formatWatchHours
} from "@/lib/types/social.types";

interface SocialChannelCardProps {
  connection: SocialConnection;
  stats?: SocialChannelStats;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

const PlatformIcon = ({ platform, className }: { platform: SocialPlatform; className?: string }) => {
  switch (platform) {
    case 'youtube':
      return <Youtube className={className} />;
    case 'instagram':
      return <Instagram className={className} />;
    case 'tiktok':
      return <Music2 className={className} />;
    case 'facebook':
      return <Facebook className={className} />;
    case 'twitter':
      return <SiX className={className} />;
  }
};

export function SocialChannelCard({
  connection,
  stats,
  onRefresh,
  isRefreshing
}: SocialChannelCardProps) {
  const config = PLATFORM_CONFIGS[connection.platform];

  const getMetrics = () => {
    if (!stats) return [];

    switch (connection.platform) {
      case 'youtube':
        return [
          {
            label: 'Subscribers',
            value: formatNumber(stats.subscribers_count),
            icon: Users,
          },
          {
            label: 'Total Views',
            value: formatNumber(stats.total_views),
            icon: Eye,
          },
          {
            label: 'Watch Hours',
            value: formatWatchHours(stats.total_watch_hours),
            icon: Clock,
          },
          {
            label: 'Videos',
            value: formatNumber(stats.total_videos),
            icon: Video,
          },
          {
            label: 'Est. Revenue',
            value: formatRevenue(stats.estimated_revenue),
            icon: DollarSign,
            highlight: true
          },
        ];
      case 'instagram':
      case 'facebook':
        return [
          {
            label: 'Followers',
            value: formatNumber(stats.subscribers_count),
            icon: Users,
          },
          {
            label: 'Total Reach',
            value: formatNumber(stats.total_views),
            icon: Eye,
          },
          {
            label: 'Engagement',
            value: formatNumber(stats.likes_count + stats.comments_count),
            icon: TrendingUp,
          },
          {
            label: 'Posts',
            value: formatNumber(stats.total_videos),
            icon: Video,
          },
        ];
      case 'tiktok':
        return [
          {
            label: 'Followers',
            value: formatNumber(stats.subscribers_count),
            icon: Users,
          },
          {
            label: 'Total Views',
            value: formatNumber(stats.total_views),
            icon: Eye,
          },
          {
            label: 'Likes',
            value: formatNumber(stats.likes_count),
            icon: TrendingUp,
          },
          {
            label: 'Videos',
            value: formatNumber(stats.total_videos),
            icon: Video,
          },
        ];
      case 'twitter':
        return [
          {
            label: 'Followers',
            value: formatNumber(stats.subscribers_count),
            icon: Users,
          },
          {
            label: 'Impressions',
            value: formatNumber(stats.total_views),
            icon: Eye,
          },
          {
            label: 'Engagement',
            value: formatNumber(stats.likes_count),
            icon: TrendingUp,
          },
          {
            label: 'Posts',
            value: formatNumber(stats.total_videos),
            icon: Video,
          },
          {
            label: 'Revenue',
            value: formatRevenue(stats.estimated_revenue),
            icon: DollarSign,
            highlight: true
          },
        ];
      default:
        return [];
    }
  };

  const metrics = getMetrics();
  const hasError = connection.connection_error;

  return (
    <div className={cn(
      "bg-white rounded-xl border border-gray-200 overflow-hidden transition-all hover:shadow-md group",
      hasError && "border-red-200"
    )}>
      <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full flex items-center justify-center bg-gray-50">
            <PlatformIcon platform={connection.platform} className={cn("h-[18px] w-[18px]", config.color)} />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900 text-sm">{config.name}</h3>
            {connection.platform_username && (
              <p className="text-xs text-gray-500">@{connection.platform_username}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {connection.channel_url && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-gray-400 hover:text-gray-600 rounded-full"
              onClick={() => window.open(connection.channel_url!, '_blank')}
            >
              <ExternalLink className="h-4 w-4" />
            </Button>
          )}
          {onRefresh && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-gray-400 hover:text-gray-600 rounded-full"
              onClick={onRefresh}
              disabled={isRefreshing}
            >
              <RefreshCw className={cn("h-4 w-4", isRefreshing && "animate-spin")} />
            </Button>
          )}
        </div>
      </div>

      {hasError && (
        <div className="px-5 py-2.5 bg-red-50 border-b border-red-100 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-red-500" />
          <p className="text-sm text-red-700">{connection.connection_error}</p>
        </div>
      )}

      {}
      <div className="p-5">
        {stats ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className={cn(
                  "flex flex-col gap-0.5",
                  metric.highlight && "col-span-2 p-3 rounded-xl bg-primary/[0.03] border border-primary/10"
                )}
              >
                <div className="flex items-center gap-1.5 text-gray-500">
                  <metric.icon className="h-3 w-3" />
                  <span className="text-[10px] font-medium uppercase tracking-wide">
                    {metric.label}
                  </span>
                </div>
                <p className={cn(
                  "font-semibold tracking-tight text-gray-900",
                  metric.highlight ? "text-xl text-primary" : "text-lg"
                )}>
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-6 text-gray-400">
            <p className="text-sm">No data available yet</p>
            <p className="text-xs mt-1">Stats will appear after first sync</p>
          </div>
        )}
      </div>

      {connection.last_sync_at && (
        <div className="px-5 py-2.5 bg-gray-50 border-t border-gray-100 text-[10px] text-gray-400 uppercase tracking-wide flex justify-between items-center">
          <span>Last synced</span>
          <span>{new Date(connection.last_sync_at).toLocaleString()}</span>
        </div>
      )}
    </div>
  );
}
