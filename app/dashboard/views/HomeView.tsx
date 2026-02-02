"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, RefreshCw, Settings, Filter, Check } from "lucide-react";
import {
  SiYoutube,
  SiInstagram,
  SiTiktok,
  SiFacebook,
  SiX,
} from "react-icons/si";

import {
  PageLayout,
  PageNavbar,
  PageToolbar,
  PageContent,
} from "@/components/page-layout";
import { ConnectSocialsModal } from "@/components/dashboard/connect-socials-modal";
import {
  SocialConnection,
  SocialChannelStats,
  SocialPlatform,
  ALL_PLATFORMS,
  PLATFORM_CONFIGS,
  formatRevenue,
} from "@/lib/types/social.types";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { tokenCall } from "@/lib/axios";

export default function DashboardPage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [connections, setConnections] = useState<SocialConnection[]>([]);
  const [stats, setStats] = useState<Record<string, SocialChannelStats>>({});
  const [allHistoricalStats, setAllHistoricalStats] = useState<
    SocialChannelStats[]
  >([]);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [refreshingPlatform, setRefreshingPlatform] = useState<string | null>(
    null,
  );
  const [initialFetchDone, setInitialFetchDone] = useState(false);
  const handleConnect = async (platform: SocialPlatform) => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push("/login");
        return;
      }

      const response = await apiFetch(`/api/social/${platform}/auth`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data?.authUrl) {
        window.location.href = data.authUrl as string;
        return;
      }

      if (data?.error === "not_configured") {
        toast({
          title: "Coming Soon",
          description: `${platform.charAt(0).toUpperCase() + platform.slice(1)
            } connection is coming soon! OAuth integration is being set up.`,
        });
        return;
      }

      console.error("OAuth connect error:", data?.error || response.statusText);
      toast({
        title: "Connection failed",
        description:
          data?.error || data?.message || "Unable to start OAuth flow.",
        variant: "destructive",
      });
    } catch (error) {
      console.error("Error initiating OAuth:", error);
      toast({
        title: "Connection error",
        description: "Something went wrong starting the OAuth flow.",
        variant: "destructive",
      });
    }
  };

  const [selectedPlatforms, setSelectedPlatforms] = useState<
    Set<SocialPlatform>
  >(new Set(ALL_PLATFORMS));
  const [timePeriod, setTimePeriod] = useState<string>("all");
  const router = useRouter();
  const searchParams = useSearchParams();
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

  const togglePlatform = (platform: SocialPlatform) => {
    setSelectedPlatforms((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(platform)) {
        if (newSet.size === 1) return prev;
        newSet.delete(platform);
      } else {
        newSet.add(platform);
      }
      return newSet;
    });
  };

  const handleShareRevenue = async () => {
    try {
      const element = document.getElementById("financial-overview");
      if (!element) return;

      const html2canvas = (await import("html2canvas")).default;
      const canvas = await html2canvas(element);

      canvas.toBlob(async (blob) => {
        if (blob && navigator.share) {
          const file = new File([blob], "revenue-overview.png", {
            type: "image/png",
          });
          await navigator.share({
            files: [file],
            title: "My Revenue Overview",
            text: `Check out my revenue: ${formatRevenue(
              filteredStats.reduce(
                (acc, stat) => acc + (stat.estimated_revenue || 0),
                0,
              ),
            )}`,
          });
        } else if (blob) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "revenue-overview.png";
          a.click();
          URL.revokeObjectURL(url);
        }
      }, "image/png");
    } catch (error) {
      console.error("Error sharing revenue:", error);
      toast({
        title: "Share Error",
        description: "Unable to share revenue overview. Please try again.",
        variant: "destructive",
      });
    }
  };

  const filteredConnections = connections.filter((c) =>
    selectedPlatforms.has(c.platform),
  );

  const getDateRange = (period: string): { startDate: Date; endDate: Date } => {
    const endDate = new Date();
    let startDate: Date;

    switch (period) {
      case "7d":
        startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "30d":
        startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case "90d":
        startDate = new Date(endDate.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(0);
    }

    return { startDate, endDate };
  };

  const getFilteredStats = (): SocialChannelStats[] => {
    const { startDate, endDate } = getDateRange(timePeriod);
    const filteredConnectionIds = new Set(filteredConnections.map((c) => c.id));

    const aggregatedStats: Record<
      string,
      SocialChannelStats & {
        _latestDate?: string;
        _earliestDate?: string;
        _latestSubscribers?: number;
        _subscribersGained?: number;
      }
    > = {};

    allHistoricalStats.forEach((stat) => {
      if (!filteredConnectionIds.has(stat.connection_id)) return;

      const statAny = stat as any;
      const statDateStr = statAny.period_date || stat.period_start;
      if (!statDateStr) return;

      const statDate = new Date(statDateStr);

      if (statDate >= startDate && statDate <= endDate) {
        if (!aggregatedStats[stat.connection_id]) {
          aggregatedStats[stat.connection_id] = {
            ...stat,
            total_views: 0,
            total_watch_hours: 0,
            estimated_revenue: 0,
            ad_revenue: 0,
            likes_count: 0,
            comments_count: 0,
            shares_count: 0,
            _latestDate: statDateStr,
            _earliestDate: statDateStr,
            _latestSubscribers: stat.subscribers_count,
            _subscribersGained: 0,
          };
        }

        const agg = aggregatedStats[stat.connection_id];
        agg.total_views += stat.total_views || 0;
        agg.total_watch_hours += stat.total_watch_hours || 0;
        agg.estimated_revenue += stat.estimated_revenue || 0;
        agg.ad_revenue += stat.ad_revenue || 0;
        agg.likes_count += stat.likes_count || 0;
        agg.comments_count += stat.comments_count || 0;
        agg.shares_count += stat.shares_count || 0;

        agg._subscribersGained =
          (agg._subscribersGained || 0) +
          ((statAny.subscribers_gained || 0) - (statAny.subscribers_lost || 0));

        if (!agg._latestDate || statDateStr > agg._latestDate) {
          agg._latestDate = statDateStr;
          agg._latestSubscribers = stat.subscribers_count;
          agg.total_videos = stat.total_videos;
        }

        if (!agg._earliestDate || statDateStr < agg._earliestDate) {
          agg._earliestDate = statDateStr;
        }
      }
    });

    const result = Object.values(aggregatedStats).map((agg) => {
      agg.subscribers_count = agg._latestSubscribers || agg.subscribers_count;

      delete agg._latestDate;
      delete agg._earliestDate;
      delete agg._latestSubscribers;
      delete agg._subscribersGained;

      return agg;
    });

    if (result.length === 0) {
      return filteredConnections
        .map((c) => stats[c.id])
        .filter(Boolean) as SocialChannelStats[];
    }

    return result;
  };

  const filteredStats = getFilteredStats();

  const getChartData = () => {
    const { startDate, endDate } = getDateRange(timePeriod);
    const filteredConnectionIds = new Set(filteredConnections.map((c) => c.id));
    const dataByDate: Record<string, any> = {};

    allHistoricalStats.forEach((stat) => {
      if (!filteredConnectionIds.has(stat.connection_id)) return;

      const statAny = stat as any;
      const statDateStr = statAny.period_date || stat.period_start;
      if (!statDateStr) return;

      const statDate = new Date(statDateStr);
      if (statDate < startDate || statDate > endDate) return;

      const dateKey = statDateStr.split("T")[0];

      if (!dataByDate[dateKey]) {
        dataByDate[dateKey] = { date: dateKey };
      }

      const connection = connections.find((c) => c.id === stat.connection_id);
      if (connection) {
        dataByDate[dateKey][connection.platform] = stat;
      }
    });

    return Object.values(dataByDate).sort(
      (a: any, b: any) =>
        new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
  };

  const chartData = getChartData();

  const platformColors = Object.fromEntries(
    ALL_PLATFORMS.map((p) => {
      const colorClass = PLATFORM_CONFIGS[p].color;
      const colorMap: Record<string, string> = {
        "text-red-600": "#dc2626",
        "text-pink-600": "#db2777",
        "text-gray-900": "#111827",
        "text-blue-600": "#2563eb",
        "text-sky-500": "#0ea5e9",
      };

      if (p === "twitter") return [p, "#38bdf8"];
      return [p, colorMap[colorClass] || "#000000"];
    }) as [SocialPlatform, string][],
  ) as Record<SocialPlatform, string>;

  const loadConnections = useCallback(async () => {
    const { data: connectionsData, error } = await supabase
      .from("social_connections")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Error loading connections:", error);
      return;
    }

    setConnections(connectionsData || []);

    if (connectionsData && connectionsData.length > 0) {
      const connectionIds = connectionsData.map((c) => c.id);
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
  }, [supabase]);

  const fetchStatsForPlatform = useCallback(
    async (platform: SocialPlatform) => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return false;

        const response = await apiFetch(`/api/social/${platform}/stats`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });

        return response.ok;
      } catch (error) {
        console.error(`Error fetching stats for ${platform}:`, error);
        return false;
      }
    },
    [supabase],
  );

  useEffect(() => {
    async function loadData() {
      try {
        const {
          data: {
            data: { user },
          },
        } = await tokenCall.get("/auth/get-me");
        if (!user) {
          router.push("/login");
          return;
        }

        setUser(user);
        await loadConnections();
        setLoading(false);
      } catch (error: any) {
        if (
          error?.response?.status === 401 ||
          error?.response?.status === 400
        ) {
          router.push("/login");
          return;
        }
        console.error("Error loading dashboard data:", error);
        setLoading(false);
      }
    }

    loadData();
  }, [router, supabase, loadConnections]);

  useEffect(() => {
    const connectedPlatform = searchParams.get(
      "social_connected",
    ) as SocialPlatform | null;
    const socialError = searchParams.get("social_error");

    if (socialError) {
      toast({
        title: "Connection failed",
        description: `Failed to connect: ${socialError}`,
        variant: "destructive",
      });
      router.replace("/dashboard");
      return;
    }

    if (
      connectedPlatform &&
      !initialFetchDone &&
      !loading &&
      connections.length > 0
    ) {
      setInitialFetchDone(true);

      toast({
        title: "Account connected!",
        description: `Your ${connectedPlatform} account has been connected. Fetching stats...`,
      });

      setRefreshingPlatform(connectedPlatform);
      fetchStatsForPlatform(connectedPlatform).then(async (success) => {
        if (success) {
          await loadConnections();
          toast({
            title: "Stats updated",
            description: `${connectedPlatform} stats have been loaded.`,
          });
        }
        setRefreshingPlatform(null);
        router.replace("/dashboard");
      });
    }
  }, [
    searchParams,
    initialFetchDone,
    loading,
    connections,
    fetchStatsForPlatform,
    loadConnections,
    router,
  ]);

  const handleDisconnect = async (platform: SocialPlatform) => {
    const connection = connections.find((c) => c.platform === platform);
    if (!connection) return;

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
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
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (!response.ok) {
        const error = await response.json();
        console.error("Error disconnecting:", error);
        toast({
          title: "Disconnect failed",
          description: error.error || "Failed to disconnect account",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Account disconnected",
        description: `Your ${platform} account has been disconnected and all data has been deleted.`,
      });

      await loadConnections();
    } catch (error) {
      console.error("Error disconnecting:", error);
      toast({
        title: "Error",
        description: "Failed to disconnect account",
        variant: "destructive",
      });
    }
  };

  const handleRefreshPlatform = async (platform: SocialPlatform) => {
    setRefreshingPlatform(platform);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setRefreshingPlatform(null);
        return;
      }

      const response = await apiFetch(`/api/social/${platform}/stats`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (!response.ok) {
        const error = await response.json();
        console.error(`Failed to refresh ${platform}:`, error);
      }

      await loadConnections();
    } catch (error) {
      console.error(`Error refreshing ${platform}:`, error);
    }
    setRefreshingPlatform(null);
  };

  const handleRefreshAll = async () => {
    setRefreshingAll(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setRefreshingAll(false);
        return;
      }

      const refreshPromises = connections.map(async (connection) => {
        try {
          const response = await fetch(
            `/api/social/${connection.platform}/stats`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${session.access_token}`,
              },
            },
          );

          if (!response.ok) {
            console.error(`Failed to refresh ${connection.platform}`);
          }
        } catch (error) {
          console.error(`Error refreshing ${connection.platform}:`, error);
        }
      });

      await Promise.all(refreshPromises);
      await loadConnections();
    } catch (error) {
      console.error("Error refreshing all:", error);
    }

    setRefreshingAll(false);
  };

  const hasConnections = connections.length > 0;
  const connectedPlatforms = connections.map((c) => c.platform);

  return (
    <PageLayout>
      <PageNavbar title="Dashboard" />

      {hasConnections && (
        <PageToolbar>
          <div className="flex items-center justify-between w-full">
            <div />
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefreshAll}
                disabled={refreshingAll}
                className="gap-2 rounded-full h-9 px-4 border-gray-200 hover:bg-gray-50"
              >
                <RefreshCw
                  className={cn("h-4 w-4", refreshingAll && "animate-spin")}
                />
                Refresh
              </Button>
              <Button
                size="sm"
                onClick={() => setShowConnectModal(true)}
                className="gap-2 rounded-full h-9 px-4"
              >
                <Settings className="h-4 w-4" />
                Manage Channels
              </Button>
            </div>
          </div>
        </PageToolbar>
      )}

      <PageContent>
        <div className="min-h-screen">
          <div className="max-w-6xl mx-auto p-8">
            <div className="mb-6">
              <h1 className="text-3xl font-bold text-foreground mb-1 tracking-tight">
                Good{" "}
                {new Date().getHours() < 12
                  ? "morning"
                  : new Date().getHours() < 17
                    ? "afternoon"
                    : "evening"}
              </h1>
              <p className="text-base text-muted-foreground font-medium">
                <span style={{ color: "#6581b1" }}>
                  {new Date().toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </span>
              </p>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#2563eb]"></div>
              </div>
            ) : (
              <div className="min-h-screen">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 tracking-tight">
                      Content Overview
                    </h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      className="text-sm bg-white border-gray-200 hover:bg-gray-50 transition-all shadow-sm font-medium rounded-[5px] h-[36px] px-3.5"
                      onClick={() => router.push("/dashboard/board")}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1.5" />
                      Create Content
                    </Button>
                    <Button
                      className="text-sm bg-blue-600 hover:bg-blue-700 text-white shadow-sm font-medium rounded-[5px] h-[36px] px-3.5"
                      onClick={() => setShowConnectModal(true)}
                    >
                      Connect Platform
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
                  <div className="bg-white rounded-[5px] p-7 shadow-sm border border-gray-100">
                    <div className="flex flex-col h-full justify-between">
                      <div>
                        <div className="text-4xl font-bold text-gray-900 mb-1.5 tracking-tight">
                          {filteredConnections
                            .reduce((acc, connection) => {
                              const stat =
                                filteredStats.find(
                                  (s) => s.connection_id === connection.id,
                                ) || stats[connection.id];
                              return acc + (stat?.subscribers_count || 0);
                            }, 0)
                            .toLocaleString()}
                        </div>
                        <div className="text-sm font-medium text-gray-500">
                          Total Followers
                        </div>
                      </div>
                      <div className="mt-10">
                        <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-[0.08em] mb-1.5">
                          Est. Value
                        </div>
                        <div className="text-xl font-bold text-gray-900">
                          {formatRevenue(
                            filteredConnections.reduce((acc, connection) => {
                              const stat =
                                filteredStats.find(
                                  (s) => s.connection_id === connection.id,
                                ) || stats[connection.id];
                              return acc + (stat?.estimated_revenue || 0);
                            }, 0),
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-[5px] p-7 shadow-sm border border-gray-100">
                    <div className="flex flex-col h-full justify-between">
                      <div>
                        <div className="text-4xl font-bold text-gray-900 mb-1.5 tracking-tight">
                          {filteredConnections
                            .reduce((acc, connection) => {
                              const stat =
                                filteredStats.find(
                                  (s) => s.connection_id === connection.id,
                                ) || stats[connection.id];
                              return acc + (stat?.total_videos || 0);
                            }, 0)
                            .toLocaleString()}
                        </div>
                        <div className="text-sm font-medium text-gray-500">
                          Active Content
                        </div>
                      </div>
                      <div className="mt-10">
                        <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-[0.08em] mb-1.5">
                          Total Views
                        </div>
                        <div className="text-xl font-bold text-gray-900">
                          {filteredConnections
                            .reduce((acc, connection) => {
                              const stat =
                                filteredStats.find(
                                  (s) => s.connection_id === connection.id,
                                ) || stats[connection.id];
                              return acc + (stat?.total_views || 0);
                            }, 0)
                            .toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-[5px] p-7 shadow-sm border border-gray-100">
                    <div className="flex flex-col h-full justify-between">
                      <div>
                        <div className="text-4xl font-bold text-gray-900 mb-1.5 tracking-tight">
                          {Math.floor(
                            filteredConnections.reduce((acc, connection) => {
                              const stat =
                                filteredStats.find(
                                  (s) => s.connection_id === connection.id,
                                ) || stats[connection.id];
                              return acc + (stat?.total_watch_hours || 0);
                            }, 0),
                          ).toLocaleString()}
                        </div>
                        <div className="text-sm font-medium text-gray-500">
                          Watch Hours
                        </div>
                      </div>
                      <div className="mt-10">
                        <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-[0.08em] mb-1.5">
                          Engagements
                        </div>
                        <div className="text-xl font-bold text-gray-900">
                          {filteredConnections
                            .reduce((acc, connection) => {
                              const stat =
                                filteredStats.find(
                                  (s) => s.connection_id === connection.id,
                                ) || stats[connection.id];
                              return acc + (stat?.likes_count || 0);
                            }, 0)
                            .toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mb-4">
                  <h3 className="text-lg font-semibold text-gray-900">
                    Connected Platforms
                  </h3>
                </div>

                <div className="overflow-hidden">
                  <div className="grid grid-cols-5 gap-4 px-4 py-4 border-b border-gray-200 text-[11px] font-semibold text-gray-400 uppercase tracking-[0.08em] bg-transparent">
                    <div className="col-span-2">Platform</div>
                    <div>Followers</div>
                    <div>Views</div>
                    <div>Revenue</div>
                  </div>
                  {filteredConnections.length === 0 ? (
                    <div className="px-6 py-20 text-center">
                      <div className="w-14 h-14 mx-auto mb-5 bg-gray-100 rounded-full flex items-center justify-center">
                        <Plus className="w-5 h-5 text-gray-400" />
                      </div>
                      <h3 className="text-base font-semibold text-gray-900 mb-2.5">
                        No platforms connected
                      </h3>
                      <p className="text-sm text-gray-500 mb-7 max-w-md mx-auto leading-relaxed">
                        Connect your social media platforms to start tracking
                        performance metrics across all your channels.
                      </p>
                      <Button
                        onClick={() => setShowConnectModal(true)}
                        className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm font-medium h-[36px] px-3.5 rounded-[5px]"
                      >
                        Connect Platform
                      </Button>
                    </div>
                  ) : (
                    filteredConnections.map((connection, index) => {
                      const stat =
                        filteredStats.find(
                          (s) => s.connection_id === connection.id,
                        ) || stats[connection.id];
                      const platform = connection.platform as SocialPlatform;
                      const isActive = stat && stat.subscribers_count > 0;
                      return (
                        <div
                          key={connection.id}
                          className="grid grid-cols-5 gap-4 px-4 py-4 border-b border-gray-100 last:border-b-0 hover:bg-gray-50/50 transition-colors items-center"
                        >
                          <div className="col-span-2 flex items-center gap-4">
                            <div className="relative">
                              <div className="p-2 bg-white rounded-lg shadow-sm border border-border/50">
                                {platformIcons[platform]}
                              </div>
                              <div
                                className={cn(
                                  "absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-white",
                                  isActive ? "bg-green-500" : "bg-yellow-400",
                                )}
                              />
                            </div>
                            <div>
                              <div className="font-semibold text-foreground text-sm">
                                {connection.platform_username ||
                                  connection.platform}
                              </div>
                              <div className="text-xs text-muted-foreground capitalize">
                                {platformNames[platform]}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col justify-center">
                            <span className="font-medium text-foreground text-sm">
                              {stat?.subscribers_count?.toLocaleString() || "0"}
                            </span>
                          </div>
                          <div className="flex flex-col justify-center">
                            <span className="font-medium text-foreground text-sm">
                              {stat?.total_views?.toLocaleString() || "0"}
                            </span>
                          </div>
                          <div className="flex flex-col justify-center">
                            <span className="font-medium text-foreground text-sm">
                              {formatRevenue(stat?.estimated_revenue || 0)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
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
