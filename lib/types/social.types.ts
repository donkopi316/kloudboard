
export type SocialPlatform = 'youtube' | 'instagram' | 'tiktok' | 'facebook' | 'twitter';

export interface SocialConnection {
  id: string;
  user_id: string;
  project_id?: string;
  platform: SocialPlatform;
  /** Set when YouTube is linked via Nango Connect; OAuth tokens are stored in Nango. */
  nango_connection_id?: string | null;
  nango_provider_config_key?: string | null;
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: string | null;
  platform_user_id: string | null;
  platform_username: string | null;
  platform_display_name: string | null;
  platform_avatar_url: string | null;
  channel_url: string | null;
  is_connected: boolean;
  last_sync_at: string | null;
  connection_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface SocialChannelStats {
  id: string;
  connection_id: string;
  subscribers_count: number;
  total_views: number;
  total_watch_hours: number;
  total_videos: number;
  estimated_revenue: number;
  ad_revenue: number;
  likes_count: number;
  comments_count: number;
  shares_count: number;
  period_start: string | null;
  period_end: string | null;
  fetched_at: string;
  created_at: string;
  /** Native / extended metrics (reach 28d, X tier flags, TikTok video sync count, etc.) */
  platform_metrics?: Record<string, unknown> | null;
}

/** Row from `social_tiktok_videos` (Display API video.list). */
export interface SocialTikTokVideo {
  id: string;
  connection_id: string;
  video_id: string;
  title: string | null;
  cover_url: string | null;
  share_url: string | null;
  video_created_at: string | null;
  duration_sec: number | null;
  view_count: number;
  like_count: number;
  comment_count: number;
  share_count: number;
  fetched_at: string;
}

export interface PlatformConfig {
  id: SocialPlatform;
  name: string;
  icon: string;
  color: string;
  bgColor: string;
  borderColor: string;
  description: string;
  metrics: string[];
  hasRevenue: boolean;
  /** True when revenue is our estimate (e.g. X/Twitter), not provided by the platform. */
  revenueIsEstimated?: boolean;
  /** Label for the content count (e.g. "Videos", "Posts"). Defaults to "Posts". */
  contentLabel?: string;
  /** Label for the views/reach column. Defaults to "Views". */
  viewsLabel?: string;
  /** Whether the platform's API actually provides view/impression data. */
  hasViews?: boolean;
}

export const PLATFORM_CONFIGS: Record<SocialPlatform, PlatformConfig> = {
  youtube: {
    id: 'youtube',
    name: 'YouTube',
    icon: 'youtube',
    color: 'text-red-600',
    bgColor: 'bg-red-50',
    borderColor: 'border-red-200',
    description: 'Connect your YouTube to track views, subscribers, and revenue',
    metrics: ['subscribers', 'views', 'watch_hours', 'videos', 'revenue'],
    hasRevenue: true,
    hasViews: true,
    contentLabel: 'Videos',
    viewsLabel: 'Views',
  },
  instagram: {
    id: 'instagram',
    name: 'Instagram',
    icon: 'instagram',
    color: 'text-pink-600',
    bgColor: 'bg-gradient-to-br from-purple-50 to-pink-50',
    borderColor: 'border-pink-200',
    description: 'Connect your Instagram to track followers, reach, and engagement',
    metrics: ['followers', 'reach', 'engagement', 'posts'],
    hasRevenue: false,
    hasViews: true,
    viewsLabel: 'Impressions (28d)',
  },
  tiktok: {
    id: 'tiktok',
    name: 'TikTok',
    icon: 'tiktok',
    color: 'text-gray-900',
    bgColor: 'bg-gray-50',
    borderColor: 'border-gray-200',
    description: 'Connect your TikTok to track followers, likes, and engagement',
    metrics: ['followers', 'likes', 'videos', 'revenue'],
    hasRevenue: true,
    hasViews: false,
    revenueIsEstimated: true,
    contentLabel: 'Videos',
  },
  facebook: {
    id: 'facebook',
    name: 'Facebook',
    icon: 'facebook',
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200',
    description: 'Connect your Facebook page to track followers and engagement',
    metrics: ['followers', 'reach', 'engagement', 'posts'],
    hasRevenue: false,
    hasViews: false,
  },
  twitter: {
    id: 'twitter',
    name: 'X (Twitter)',
    icon: 'twitter',
    color: 'text-gray-900',
    bgColor: 'bg-gray-50',
    borderColor: 'border-gray-200',
    description: 'Connect your X account to track followers and posts',
    metrics: ['followers', 'posts', 'revenue'],
    hasRevenue: true,
    hasViews: false,
    revenueIsEstimated: true,
  },
};

export const ALL_PLATFORMS: SocialPlatform[] = ['youtube', 'instagram', 'tiktok', 'twitter'];

/** Platforms backed by `POST /api/social/stats/:platform` (live follower / stats refresh). */
export const SOCIAL_STATS_REFRESH_PLATFORMS: SocialPlatform[] = [
  'youtube',
  'twitter',
  'tiktok',
  'instagram',
];

export function formatNumber(num: number): string {
  if (num >= 1_000_000_000) {
    return (num / 1_000_000_000).toFixed(1) + 'B';
  }
  if (num >= 1_000_000) {
    return (num / 1_000_000).toFixed(1) + 'M';
  }
  if (num >= 1_000) {
    return (num / 1_000).toFixed(1) + 'K';
  }
  return num.toString();
}

export function formatRevenue(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatWatchHours(hours: number): string {
  if (hours >= 1_000_000) {
    return (hours / 1_000_000).toFixed(1) + 'M hrs';
  }
  if (hours >= 1_000) {
    return (hours / 1_000).toFixed(1) + 'K hrs';
  }
  return hours.toFixed(0) + ' hrs';
}
