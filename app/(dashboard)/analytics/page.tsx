"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Settings,
  ArrowUpRight,
  Users,
  Video,
  Heart,
  DollarSign,
} from "lucide-react";
import {
  SiYoutube,
  SiInstagram,
  SiTiktok,
  SiFacebook,
  SiX,
} from "react-icons/si";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
} from "recharts";
import {
  PageLayout,
  PageNavbar,
  PageContent,
} from "@/components/page-layout";
import { ConnectSocialsModal } from "@/components/dashboard/connect-socials-modal";
import { PlatformAnalyticsChart, type ChartMetric, type TimePeriod, TIME_PERIOD_CONFIG, METRIC_LABELS } from "@/components/dashboard/platform-analytics-chart";
import {
  SocialConnection,
  SocialChannelStats,
  SocialPlatform,
  ALL_PLATFORMS,
  PLATFORM_CONFIGS,
  formatNumber,
  formatRevenue,
} from "@/lib/types/social.types";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { SOCIAL_CHANNEL_STATS_UPDATED_EVENT } from "@/lib/social/stats-events";
import { resolveSocialOAuthErrorToast } from "@/lib/social-oauth-error-toast";

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [connections, setConnections] = useState<SocialConnection[]>([]);
  const [stats, setStats] = useState<Record<string, SocialChannelStats>>({});
  const [allHistoricalStats, setAllHistoricalStats] = useState<SocialChannelStats[]>([]);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");

  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();

  const platformIcons: Record<SocialPlatform, React.ReactNode> = {
    youtube: <SiYoutube className="h-4 w-4 text-red-600" />,
    instagram: <SiInstagram className="h-4 w-4 text-pink-600" />,
    tiktok: <SiTiktok className="h-4 w-4" />,
    facebook: <SiFacebook className="h-4 w-4 text-blue-600" />,
    twitter: <SiX className="h-4 w-4" />,
  };

  const platformNames: Record<SocialPlatform, string> = {
    youtube: "YouTube",
    instagram: "Instagram",
    tiktok: "TikTok",
    facebook: "Facebook",
    twitter: "X (Twitter)",
  };

  const loadConnections = useCallback(async (projectId?: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setConnections([]);
        return;
      }
      const url = projectId
        ? `/api/social/connections?projectId=${encodeURIComponent(projectId)}`
        : "/api/social/connections";
      const response = await apiFetch(url, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) {
        setConnections([]);
        return;
      }
      const connectionsData = (await response.json()) as SocialConnection[];
      setConnections(Array.isArray(connectionsData) ? connectionsData : []);

      if (connectionsData && connectionsData.length > 0) {
        const connectionIds = connectionsData.map((c: SocialConnection) => c.id);
        const { data: statsData } = await supabase
          .from("social_channel_stats")
          .select("*")
          .in("connection_id", connectionIds)
          .order("fetched_at", { ascending: false });

        if (statsData) {
          setAllHistoricalStats(statsData);

          const latestStats: Record<string, SocialChannelStats> = {};
          statsData.forEach((stat) => {
            if (!latestStats[stat.connection_id]) {
              latestStats[stat.connection_id] = stat;
            }
          });
          setStats(latestStats);
        }
      }
    } catch (err) {
      console.error("Error loading connections:", err);
      setConnections([]);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    const savedProjectId = localStorage.getItem("selectedProjectId");
    if (savedProjectId) {
      setCurrentProjectId(savedProjectId);
    }
    loadConnections(savedProjectId || undefined);

    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
      loadConnections(newProjectId);
    };
    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, [loadConnections]);

  useEffect(() => {
    const onSocialStatsUpdated = () => {
      void loadConnections(currentProjectId.trim() || undefined);
    };
    window.addEventListener(SOCIAL_CHANNEL_STATS_UPDATED_EVENT, onSocialStatsUpdated);
    return () => window.removeEventListener(SOCIAL_CHANNEL_STATS_UPDATED_EVENT, onSocialStatsUpdated);
  }, [loadConnections, currentProjectId]);

  const handleConnect = async (
    platform: SocialPlatform,
    options?: { reconnect?: boolean },
  ) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push("/login");
        return;
      }

      const response = await apiFetch(`/api/social/${platform}/auth`, {
        method: "GET",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data?.authUrl) {
        try {
          if (typeof sessionStorage !== "undefined") {
            sessionStorage.setItem(
              "kloud-oauth-reconnect",
              options?.reconnect ? "1" : "0",
            );
          }
        } catch {
          /* ignore */
        }
        if (platform === "twitter") {
          window.location.href = data.authUrl as string;
          return;
        }
        const width = 560;
        const height = 700;
        const left = Math.round((window.screen.width - width) / 2);
        const top = Math.round((window.screen.height - height) / 2);
        const popup = window.open(
          data.authUrl as string,
          "oauth_popup",
          `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`
        );
        if (!popup) {
          try {
            if (typeof sessionStorage !== "undefined") {
              sessionStorage.removeItem("kloud-oauth-reconnect");
            }
          } catch {
            /* ignore */
          }
          toast({
            title: "Popup blocked",
            description: "Please allow popups for this site and try again.",
            variant: "destructive",
          });
          return;
        }
        const handleMessage = (event: MessageEvent) => {
          if (event.origin !== window.location.origin) return;
          if (event.data?.type === "oauth-result") {
            window.removeEventListener("message", handleMessage);
            let reconnect = false;
            try {
              if (typeof sessionStorage !== "undefined") {
                reconnect = sessionStorage.getItem("kloud-oauth-reconnect") === "1";
                sessionStorage.removeItem("kloud-oauth-reconnect");
              }
            } catch {
              /* ignore */
            }
            if (event.data.error) {
              const { title, description } = resolveSocialOAuthErrorToast({
                errorCode: String(event.data.error),
                errorDescription: event.data.errorDescription,
                oauthPlatform: event.data.oauthPlatform,
              });
              toast({
                title,
                description,
                variant: "destructive",
              });
            } else if (event.data.platform) {
              toast({
                title: reconnect ? "Account reconnected!" : "Account connected!",
                description: reconnect
                  ? `Your ${event.data.platform} account has been reconnected successfully.`
                  : `Your ${event.data.platform} account has been connected.`,
              });
              loadConnections(currentProjectId || undefined);
            }
          }
        };
        window.addEventListener("message", handleMessage);
        const poll = setInterval(() => {
          if (popup.closed) {
            clearInterval(poll);
            window.removeEventListener("message", handleMessage);
            try {
              if (typeof sessionStorage !== "undefined") {
                sessionStorage.removeItem("kloud-oauth-reconnect");
              }
            } catch {
              /* ignore */
            }
            loadConnections(currentProjectId || undefined);
          }
        }, 300);
        return;
      }

      if (data?.error === "not_configured") {
        toast({
          title: "Coming Soon",
          description: `${platform.charAt(0).toUpperCase() + platform.slice(1)} connection is coming soon!`,
        });
        return;
      }

      toast({
        title: "Connection failed",
        description: data?.error || data?.message || "Unable to start OAuth flow.",
        variant: "destructive",
      });
    } catch (error) {
      toast({
        title: "Connection error",
        description: "Something went wrong starting the OAuth flow.",
        variant: "destructive",
      });
    }
  };

  const handleDisconnect = async (platform: SocialPlatform) => {
    const connection = connections.find((c) => c.platform === platform);
    if (!connection) return;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast({
          title: "Error",
          description: "You must be logged in to disconnect accounts",
          variant: "destructive",
        });
        return;
      }

      const response = await apiFetch(`/api/social/${platform}/disconnect`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      if (!response.ok) {
        const error = await response.json();
        toast({
          title: "Disconnect failed",
          description: error.error || "Failed to disconnect account",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Account disconnected",
        description: `Your ${platform} account has been disconnected.`,
      });

      await loadConnections(currentProjectId || undefined);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to disconnect account",
        variant: "destructive",
      });
    }
  };


  const hasConnections = connections.length > 0;
  const connectedPlatforms = connections.map((c) => c.platform);

  // Active metric and time period
  const [activeMetric, setActiveMetric] = useState<ChartMetric>("followers");
  const [activeTimePeriod, setActiveTimePeriod] = useState<TimePeriod>("30d");
  const [selectedPlatformsForStats, setSelectedPlatformsForStats] = useState<SocialPlatform[]>([]);

  useEffect(() => {
    if (selectedPlatformsForStats.length === 0 && connectedPlatforms.length > 0) {
      setSelectedPlatformsForStats(connectedPlatforms as SocialPlatform[]);
    }
  }, [connectedPlatforms, selectedPlatformsForStats.length]);

  const handlePlatformSelectionChange = useCallback((platforms: SocialPlatform[]) => {
    setSelectedPlatformsForStats(platforms);
  }, []);

  const filteredConnectionsForStats = connections.filter((c) =>
    selectedPlatformsForStats.includes(c.platform as SocialPlatform)
  );

  const totalFollowers = filteredConnectionsForStats.reduce((acc, connection) => {
    const stat = stats[connection.id];
    return acc + (stat?.subscribers_count || 0);
  }, 0);

  const totalViews = filteredConnectionsForStats.reduce((acc, connection) => {
    const stat = stats[connection.id];
    return acc + (stat?.total_views || 0);
  }, 0);

  const totalEngagements = filteredConnectionsForStats.reduce((acc, connection) => {
    const stat = stats[connection.id];
    return acc + (stat?.likes_count || 0);
  }, 0);

  const chartStats = allHistoricalStats
    .map((stat) => {
      const connection = connections.find((c) => c.id === stat.connection_id);
      if (!connection) return null;
      if (!stat.period_start) return null;
      if (!stat.period_end) return null;
      const platform = connection.platform as SocialPlatform;
      return {
        connection_id: stat.connection_id,
        platform,
        subscribers_count: stat.subscribers_count,
        total_views: stat.total_views,
        total_videos: stat.total_videos,
        likes_count: stat.likes_count,
        total_watch_hours: stat.total_watch_hours,
        estimated_revenue: stat.estimated_revenue,
        ad_revenue: stat.ad_revenue,
        period_start: stat.period_start,
        period_end: stat.period_end,
        fetched_at: stat.fetched_at,
      };
    })
    .filter((s): s is NonNullable<typeof s> => s != null);

  const handleTimePeriodChange = useCallback((period: TimePeriod) => {
    setActiveTimePeriod(period);
  }, []);

  const kpiData = useMemo(() => {
    const metrics: { key: ChartMetric; icon: React.ReactNode; getValue: (stat: SocialChannelStats) => number; format: (v: number) => string }[] = [
      { key: "followers", icon: <Users size={14} />, getValue: (s) => s.subscribers_count || 0, format: formatNumber },
      { key: "videos", icon: <Video size={14} />, getValue: (s) => s.total_videos || 0, format: formatNumber },
      { key: "engagements", icon: <Heart size={14} />, getValue: (s) => s.likes_count || 0, format: formatNumber },
      { key: "revenue", icon: <DollarSign size={14} />, getValue: (s) => s.estimated_revenue || 0, format: (v) => formatRevenue(v) },
    ];

    const periodDays = TIME_PERIOD_CONFIG[activeTimePeriod]?.days || 365;
    const now = new Date();
    const periodStart = new Date(now.getTime() - periodDays * 24 * 60 * 60 * 1000);
    const prevPeriodStart = new Date(periodStart.getTime() - periodDays * 24 * 60 * 60 * 1000);

    const filteredHistorical = allHistoricalStats.filter((s) => {
      const conn = connections.find((c) => c.id === s.connection_id);
      return conn && selectedPlatformsForStats.includes(conn.platform as SocialPlatform);
    });

    return metrics.map(({ key, icon, getValue, format: formatFn }) => {
      const currentTotal = filteredConnectionsForStats.reduce((acc, connection) => {
        const stat = stats[connection.id];
        return acc + (stat ? getValue(stat) : 0);
      }, 0);

      const buckets: Record<string, number> = {};
      filteredHistorical.forEach((stat) => {
        if (!stat.period_start) return;
        const dateStr = stat.period_start;
        const d = new Date(dateStr);
        if (d < periodStart) return;
        const bk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const val = getValue(stat);
        if (!buckets[bk] || val > buckets[bk]) buckets[bk] = val;
      });
      const sparkline = Object.entries(buckets)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => ({ v }));

      const prevStats = filteredHistorical.filter((stat) => {
        if (!stat.period_start) return false;
        const dateStr = stat.period_start;
        const d = new Date(dateStr);
        return d >= prevPeriodStart && d < periodStart;
      });

      const prevByConnection: Record<string, number> = {};
      prevStats.forEach((stat) => {
        const val = getValue(stat);
        if (!prevByConnection[stat.connection_id] || val > prevByConnection[stat.connection_id]) {
          prevByConnection[stat.connection_id] = val;
        }
      });
      const prevTotal = Object.values(prevByConnection).reduce((a, b) => a + b, 0);

      const pctChange = prevTotal > 0
        ? ((currentTotal - prevTotal) / prevTotal) * 100
        : null;

      return {
        key,
        label: METRIC_LABELS[key],
        icon,
        value: currentTotal,
        formattedValue: formatFn(currentTotal),
        pctChange,
        isNew: prevTotal === 0 && currentTotal > 0,
        sparkline,
      };
    });
  }, [allHistoricalStats, connections, filteredConnectionsForStats, stats, selectedPlatformsForStats, activeTimePeriod]);

  return (
    <PageLayout>
      <PageNavbar
        title="Platform Analytics"
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Platform Analytics" },
        ]}
        actions={
          hasConnections ? (
            <Button
              size="sm"
              className="h-8 gap-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs"
              onClick={() => setShowConnectModal(true)}
            >
              <Settings className="h-3.5 w-3.5" />
              Manage Channels
            </Button>
          ) : null
        }
      />
      <PageContent>
        <div className="space-y-4">
          {/* KPI Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {kpiData.map((kpi) => {
              const isActive = activeMetric === kpi.key;
              const isPositive = kpi.pctChange !== null && kpi.pctChange >= 0;
              return (
                <button
                  key={kpi.key}
                  onClick={() => setActiveMetric(kpi.key)}
                  className={cn(
                    "relative bg-white rounded-xl border p-4 text-left transition-all hover:shadow-sm group overflow-hidden",
                    isActive
                      ? "border-gray-900 ring-1 ring-gray-900/10 shadow-sm"
                      : "border-gray-200 hover:border-gray-300"
                  )}
                >
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className={cn(
                        "text-gray-400 transition-colors",
                        isActive && "text-gray-600"
                      )}>
                        {kpi.icon}
                      </span>
                      <span className="text-xs font-medium text-gray-500">{kpi.label}</span>
                    </div>
                    <div className="flex items-end justify-between gap-2">
                      <span className="text-xl font-bold text-gray-900 leading-none">
                        {kpi.formattedValue}
                      </span>
                      {kpi.pctChange !== null ? (
                        <span className={cn(
                          "text-xs font-medium flex items-center gap-0.5 leading-none mb-0.5",
                          isPositive ? "text-emerald-600" : "text-red-500"
                        )}>
                          {isPositive ? <ArrowUpRight size={10} /> : <ArrowUpRight size={10} className="rotate-90" />}
                          {Math.abs(kpi.pctChange).toFixed(1)}%
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Platform Analytics Chart */}
          <PlatformAnalyticsChart
            stats={chartStats}
            allPlatforms={ALL_PLATFORMS}
            connectedPlatforms={connectedPlatforms as SocialPlatform[]}
            onPlatformSelectionChange={handlePlatformSelectionChange}
            onTimePeriodChange={handleTimePeriodChange}
            initialMetric={activeMetric}
            onMetricChange={setActiveMetric}
          />

          {/* Platform Details */}
          {hasConnections && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="px-6 py-5 border-b border-gray-100">
                <h3 className="text-base font-semibold flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                    <ArrowUpRight size={16} className="text-muted-foreground" />
                  </div>
                  Platform Performance
                </h3>
              </div>
              <div className="divide-y divide-gray-100">
                {connections.map((connection) => {
                  const stat = stats[connection.id];
                  const platform = connection.platform as SocialPlatform;
                  return (
                    <div
                      key={connection.id}
                      className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="p-2.5 bg-white rounded-xl shadow-sm border border-gray-100">
                          {platformIcons[platform]}
                        </div>
                        <div>
                          <p className="text-sm font-medium">
                            {connection.platform_username || platformNames[platform]}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {platformNames[platform]}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-8">
                        <div className="text-right">
                          <p className="text-sm font-semibold">
                            {formatNumber(stat?.subscribers_count || 0)}
                          </p>
                          <p className="text-xs text-muted-foreground">Followers</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-semibold">
                            {formatNumber(stat?.total_videos || 0)}
                          </p>
                          <p className="text-xs text-muted-foreground">{PLATFORM_CONFIGS[platform]?.contentLabel || 'Posts'}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-semibold">
                            {formatNumber(stat?.likes_count || 0)}
                          </p>
                          <p className="text-xs text-muted-foreground">Likes</p>
                        </div>
                        <div className="text-right">
                          {PLATFORM_CONFIGS[platform]?.revenueIsEstimated ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <p className="text-sm font-semibold cursor-help underline decoration-dotted decoration-muted-foreground/50">
                                  {formatRevenue(stat?.estimated_revenue || 0)}
                                </p>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Our estimate (not provided by X)</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <p className="text-sm font-semibold">
                              {formatRevenue(stat?.estimated_revenue || 0)}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">Revenue</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty State */}
          {!hasConnections && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="text-center py-16 px-6">
                <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
                  <Plus size={24} className="text-muted-foreground" />
                </div>
                <h3 className="text-lg font-semibold mb-2">
                  Connect your first platform
                </h3>
                <p className="text-sm text-muted-foreground mb-6 max-w-md mx-auto">
                  Link your social media accounts to start tracking performance
                  metrics and grow your audience.
                </p>
                <Button
                  size="lg"
                  className="gap-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white"
                  onClick={() => setShowConnectModal(true)}
                >
                  <Plus className="h-4 w-4" />
                  Connect Platform
                </Button>
              </div>
            </div>
          )}
        </div>
      </PageContent>

      <ConnectSocialsModal
        open={showConnectModal}
        onClose={() => setShowConnectModal(false)}
        connections={connections}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
      />
    </PageLayout>
  );
}
