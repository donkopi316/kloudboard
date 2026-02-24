"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback, useRef, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { DashboardTabs } from "@/components/dashboard/dashboard-tabs";
import { Button } from "@/components/ui/button";
import { Plus, RefreshCw, Settings, TrendingUp, Eye, Video, DollarSign } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
import {
  StatsCardsSkeleton,
  PlatformsTableSkeleton,
} from "@/components/skeletons/dashboard-skeleton";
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
import { useAuth } from "@/contexts/auth-context";
import { apiFetch } from "@/lib/api-client";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";

function DashboardContent() {
  const { user, loading: authLoading } = useAuth();
  const [dataLoading, setDataLoading] = useState(true);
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
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data?.authUrl) {
        // X (Twitter) OAuth often shows a blank page in a popup (single_sign_on); use same-window redirect so the flow completes.
        if (platform === "twitter") {
          if (data.redirectUri) {
            toast({
              title: "Redirecting to X",
              description: `If X shows "Something went wrong", add this URL in the X Developer Portal → Callback URI: ${data.redirectUri}`,
              duration: 6000,
            });
          }
          window.location.href = data.authUrl as string;
          return;
        }
        // Other platforms: open OAuth in a popup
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
          toast({
            title: "Popup blocked",
            description: "Please allow popups for this site and try again.",
            variant: "destructive",
          });
          return;
        }
        let handled = false;
        const handleMessage = (event: MessageEvent) => {
          if (event.origin !== window.location.origin) return;
          if (event.data?.type === "oauth-result") {
            handled = true;
            clearInterval(poll);
            window.removeEventListener("message", handleMessage);
            if (event.data.error) {
              toast({
                title: "Connection failed",
                description: event.data.error,
                variant: "destructive",
              });
            } else if (event.data.platform) {
              toast({
                title: "Account connected!",
                description: `Your ${event.data.platform} account has been connected. Fetching stats...`,
              });
              const platformKey = (event.data.platformKey || platform) as SocialPlatform;
              setRefreshingPlatform(platformKey);
              fetchStatsForPlatform(platformKey).then(async () => {
                await loadConnections();
                setRefreshingPlatform(null);
              });
            }
          }
        };
        window.addEventListener("message", handleMessage);
        const poll = setInterval(() => {
          if (popup.closed) {
            clearInterval(poll);
            window.removeEventListener("message", handleMessage);
            if (!handled) {
              setRefreshingPlatform(platform);
              fetchStatsForPlatform(platform).then(async () => {
                await loadConnections();
                setRefreshingPlatform(null);
              });
            }
          }
        }, 300);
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
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setConnections([]);
        return;
      }
      const response = await apiFetch("/api/social/connections", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) {
        console.error("Error loading connections:", response.status);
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
    }
  }, [supabase]);

  const fetchStatsForPlatform = useCallback(
    async (platform: SocialPlatform) => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return false;

        const response = await apiFetch(`/api/social/stats/${platform}`, {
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

  // When we are the OAuth popup and received the redirect, notify opener and close
  useEffect(() => {
    if (typeof window === "undefined" || !window.opener) return;
    const connected = searchParams.get("social_connected");
    const youtubeConnected = searchParams.get("youtube_connected");
    const twitterConnected = searchParams.get("twitter_connected");
    const error = searchParams.get("error");
    if (!connected && !youtubeConnected && !twitterConnected && !error) return;
    const names: Record<string, string> = {
      youtube: "YouTube",
      instagram: "Instagram",
      tiktok: "TikTok",
      facebook: "Facebook",
      twitter: "X (Twitter)",
    };
    if (error) {
      window.opener.postMessage(
        { type: "oauth-result", error: decodeURIComponent(error) },
        window.location.origin
      );
    } else if (youtubeConnected === "true") {
      window.opener.postMessage({ type: "oauth-result", platform: "YouTube", platformKey: "youtube" }, window.location.origin);
    } else if (twitterConnected === "true") {
      window.opener.postMessage({ type: "oauth-result", platform: "X (Twitter)", platformKey: "twitter" }, window.location.origin);
    } else if (connected && connected !== "false") {
      window.opener.postMessage(
        { type: "oauth-result", platform: names[connected] || connected, platformKey: connected },
        window.location.origin
      );
    }
    window.close();
  }, [searchParams]);

  // Handle YouTube OAuth callback redirect (same-window from oauth-closing.html)
  useEffect(() => {
    const youtubeConnected = searchParams.get("youtube_connected");
    if (youtubeConnected === "true") {
      toast({
        title: "YouTube connected!",
        description: "Your YouTube channel has been successfully connected. Fetching stats...",
      });
      setRefreshingPlatform("youtube");
      fetchStatsForPlatform("youtube").then(async () => {
        await loadConnections();
        setRefreshingPlatform(null);
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
    if (youtubeConnected === "false" && searchParams.get("error")) {
      const err = searchParams.get("error") || "";
      toast({
        title: "YouTube connection failed",
        description: err === "migration_required"
          ? "Database setup required. Run the migration in Supabase Dashboard → SQL Editor: supabase-migrations/create-social-connections.sql"
          : String(err),
        variant: "destructive",
      });
      router.replace("/dashboard", { scroll: false });
    }
  }, [searchParams, loadConnections, fetchStatsForPlatform, router, toast]);

  // Handle X (Twitter) OAuth callback redirect (same flow as YouTube)
  useEffect(() => {
    const twitterConnected = searchParams.get("twitter_connected");
    if (twitterConnected === "true") {
      toast({
        title: "X (Twitter) connected!",
        description: "Your X (Twitter) account has been successfully connected. Fetching stats...",
      });
      setRefreshingPlatform("twitter");
      fetchStatsForPlatform("twitter").then(async () => {
        await loadConnections();
        setRefreshingPlatform(null);
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
    if (twitterConnected === "false" && searchParams.get("error")) {
      const err = searchParams.get("error") || "";
      const description = searchParams.get("error_description")
        || (err === "migration_required"
          ? "Database setup required. Run the migration in Supabase Dashboard → SQL Editor: supabase-migrations/create-social-connections.sql"
          : String(err));
      toast({
        title: "X (Twitter) connection failed",
        description,
        variant: "destructive",
      });
      router.replace("/dashboard", { scroll: false });
    }
  }, [searchParams, loadConnections, fetchStatsForPlatform, router, toast]);

  useEffect(() => {
    async function loadData() {
      if (authLoading) return;

      if (!user) {
        router.push("/login");
        return;
      }

      try {
        await loadConnections();
      } catch (error) {
        console.error("Error loading dashboard data:", error);
      } finally {
        setDataLoading(false);
      }
    }

    loadData();
  }, [router, authLoading, user, loadConnections]);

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
      ALL_PLATFORMS.includes(connectedPlatform) &&
      !initialFetchDone &&
      !dataLoading &&
      connections.length > 0
    ) {
      setInitialFetchDone(true);

      const displayName = PLATFORM_CONFIGS[connectedPlatform]?.name ?? connectedPlatform;
      toast({
        title: "Account connected!",
        description: `Your ${displayName} account has been connected. Fetching stats...`,
      });

      setRefreshingPlatform(connectedPlatform);
      fetchStatsForPlatform(connectedPlatform).then(async (success) => {
        await loadConnections();
        if (success) {
          toast({
            title: "Stats updated",
            description: `${displayName} stats have been loaded.`,
          });
        }
        setRefreshingPlatform(null);
        router.replace("/dashboard");
      });
    }
  }, [
    searchParams,
    initialFetchDone,
    dataLoading,
    connections,
    fetchStatsForPlatform,
    loadConnections,
    router,
    toast,
  ]);

  // Refresh connections when Connect modal opens so Connect/Disconnect state is up to date
  useEffect(() => {
    if (showConnectModal) loadConnections();
  }, [showConnectModal, loadConnections]);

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

      const response = await apiFetch(`/api/social/stats/${platform}`, {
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
          const response = await apiFetch(
            `/api/social/stats/${connection.platform}`,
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
                className="gap-2 rounded-full h-9 px-4 hover:bg-accent"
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
        <div className="space-y-6">
          {/* Stats cards - skeleton while loading */}
          {authLoading || dataLoading ? (
            <StatsCardsSkeleton />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Followers</p>
                    <p className="text-2xl font-bold text-foreground">
                      {filteredConnections
                        .reduce((acc, connection) => {
                          const stat =
                            filteredStats.find(
                              (s) => s.connection_id === connection.id,
                            ) || stats[connection.id];
                          return acc + (stat?.subscribers_count || 0);
                        }, 0)
                        .toLocaleString()}
                    </p>
                  </div>
                  <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center">
                    <TrendingUp className="h-6 w-6 text-foreground" />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Views</p>
                    <p className="text-2xl font-bold text-foreground">
                      {filteredConnections
                        .reduce((acc, connection) => {
                          const stat =
                            filteredStats.find(
                              (s) => s.connection_id === connection.id,
                            ) || stats[connection.id];
                          return acc + (stat?.total_views || 0);
                        }, 0)
                        .toLocaleString()}
                    </p>
                  </div>
                  <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center">
                    <Eye className="h-6 w-6 text-foreground" />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Active Content</p>
                    <p className="text-2xl font-bold text-foreground">
                      {filteredConnections
                        .reduce((acc, connection) => {
                          const stat =
                            filteredStats.find(
                              (s) => s.connection_id === connection.id,
                            ) || stats[connection.id];
                          return acc + (stat?.total_videos || 0);
                        }, 0)
                        .toLocaleString()}
                    </p>
                  </div>
                  <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center">
                    <Video className="h-6 w-6 text-foreground" />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Est. Revenue</p>
                    <p className="text-2xl font-bold text-foreground">
                      {formatRevenue(
                        filteredConnections.reduce((acc, connection) => {
                          const stat =
                            filteredStats.find(
                              (s) => s.connection_id === connection.id,
                            ) || stats[connection.id];
                          return acc + (stat?.estimated_revenue || 0);
                        }, 0),
                      )}
                    </p>
                  </div>
                  <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center">
                    <DollarSign className="h-6 w-6 text-foreground" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Platforms table - skeleton while loading */}
          {authLoading || dataLoading ? (
            <PlatformsTableSkeleton />
          ) : (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="px-6 py-5 border-b border-gray-100">
                <h3 className="text-sm font-semibold text-foreground">
                  Connected Platforms
                </h3>
              </div>

              <div className="overflow-hidden">
                {filteredConnections.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <div className="h-12 w-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                      <Plus className="h-6 w-6 text-muted-foreground" />
                    </div>
                    <p className="text-sm font-medium text-foreground mb-1">
                      No platforms connected
                    </p>
                    <p className="text-xs text-muted-foreground mb-6 max-w-sm mx-auto">
                      Connect your social media platforms to start tracking
                      performance metrics across all your channels.
                    </p>
                    <Button
                      onClick={() => setShowConnectModal(true)}
                      size="sm"
                      className="h-9 gap-2 rounded-xl"
                    >
                      <Plus className="h-4 w-4" />
                      Connect Platform
                    </Button>
                  </div>
                ) : (
                  <div className="p-4">
                    <div className="grid grid-cols-5 gap-4 px-4 py-2 text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                      <div className="col-span-2">Platform</div>
                      <div>Followers</div>
                      <div>Views</div>
                      <div>Revenue</div>
                    </div>
                    <div className="space-y-1">
                      {filteredConnections.map((connection) => {
                        const stat =
                          filteredStats.find(
                            (s) => s.connection_id === connection.id,
                          ) || stats[connection.id];
                        const platform = connection.platform as SocialPlatform;
                        const isActive = stat && stat.subscribers_count > 0;
                        return (
                          <div
                            key={connection.id}
                            className="grid grid-cols-5 gap-4 px-4 py-3 rounded-xl hover:bg-gray-50 transition-colors items-center group"
                          >
                            <div className="col-span-2 flex items-center gap-3">
                              <div className="relative">
                                <div className="h-10 w-10 rounded-xl bg-gray-100 flex items-center justify-center">
                                  {platformIcons[platform]}
                                </div>
                                <div
                                  className={cn(
                                    "absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white",
                                    isActive ? "bg-green-500" : "bg-yellow-400",
                                  )}
                                />
                              </div>
                              <div>
                                <div className="font-medium text-foreground text-sm">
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
                              {PLATFORM_CONFIGS[platform]?.revenueIsEstimated ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="font-medium text-foreground text-sm cursor-help underline decoration-dotted decoration-muted-foreground/50">
                                      {formatRevenue(stat?.estimated_revenue || 0)}
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>Our estimate (not provided by X)</p>
                                  </TooltipContent>
                                </Tooltip>
                              ) : (
                                <span className="font-medium text-foreground text-sm">
                                  {formatRevenue(stat?.estimated_revenue || 0)}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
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

export default function DashboardPage() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [showOnboardingSuccess, setShowOnboardingSuccess] = useState(
    () => searchParams.get("onboardingComplete") === "1"
  );
  const { can, loading: permissionsLoading } = useProjectPermissions(currentProjectId);

  useEffect(() => {
    setCurrentProjectId(localStorage.getItem("selectedProjectId"));
    const onProjectChange = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      setCurrentProjectId(customEvent.detail ?? null);
    };
    window.addEventListener("projectChange", onProjectChange);
    return () => window.removeEventListener("projectChange", onProjectChange);
  }, []);

  // Clear onboardingComplete from URL after landing; signal sidebar to show "Bank Information Connected"
  useEffect(() => {
    if (pathname === "/dashboard" && searchParams.get("onboardingComplete") === "1") {
      try {
        sessionStorage.setItem("sidebar_show_bank_connected", "1");
      } catch {}
      router.replace("/dashboard", { scroll: false });
    }
  }, [pathname, searchParams, router]);

  // When user has no access to dashboard, redirect to first accessible page (e.g. Chat)
  const noDashboardAccess =
    pathname === "/dashboard" &&
    currentProjectId &&
    !permissionsLoading &&
    !can("page_dashboard");
  useEffect(() => {
    if (!noDashboardAccess) return;
    const target = getFirstAccessibleDashboardRoute(can, currentProjectId);
    if (target && target !== pathname) {
      router.replace(target);
    }
  }, [noDashboardAccess, can, currentProjectId, pathname, router]);

  if (noDashboardAccess) {
    return null;
  }

  // /dashboard → show HomeView (stats + chart + Inbox). Other routes use their own pages.
  const tabSegments =
    pathname === "/dashboard" ? [] : pathname.replace(/^\/dashboard\/?/, "").split("/").filter(Boolean);

  return (
    <Suspense
      fallback={
        <PageLayout>
          <PageNavbar title="Dashboard" />
          <PageContent>
            <div className="space-y-6">
              <StatsCardsSkeleton />
              <PlatformsTableSkeleton />
            </div>
          </PageContent>
        </PageLayout>
      }
    >
      <DashboardTabs tabSegments={tabSegments} />
    </Suspense>
  );
}
