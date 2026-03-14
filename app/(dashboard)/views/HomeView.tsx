"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Plus,
  RefreshCw,
  Settings,
  ArrowUpRight,
  ArrowDownRight,
  Users,
  Eye,
  Heart,
  Clock,
  DollarSign,
  LayoutGrid,
  CheckCircle2,
  AlertCircle,
  Calendar,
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
import { KanbanStage } from "@/lib/types/video.types";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { useAuth } from "@/contexts/auth-context";
import { DashboardHomeView } from "@/components/dashboard/dashboard-home-view";

interface KanbanVideo {
  id: string;
  board_id?: string;
  title: string;
  description?: string;
  status: string;
  is_completed?: boolean;
  is_archived?: boolean;
  due_date?: string;
  created_at?: string;
  updated_at?: string;
  priority?: string;
  checklist_stats?: { total: number; completed: number };
  comment_count?: number;
  assignees?: Array<{
    user_id: string;
    user?: { email: string; full_name?: string; avatar_url?: string };
  }>;
  labels?: Array<{
    id: string;
    label_id: string;
    label?: { id: string; name: string; color: string } | null;
  }>;
}

interface InboxItem {
  id: string;
  type: "overdue" | "due_soon" | "incomplete_checklist" | "needs_review" | "new_comment" | "deadline_reminder";
  title: string;
  subtitle: string;
  videoId: string;
  priority: number; // lower = higher priority
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [connections, setConnections] = useState<SocialConnection[]>([]);
  const [stats, setStats] = useState<Record<string, SocialChannelStats>>({});
  const [allHistoricalStats, setAllHistoricalStats] = useState<
    SocialChannelStats[]
  >([]);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [refreshingPlatform, setRefreshingPlatform] = useState<string | null>(
    null,
  );
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [initialFetchDone, setInitialFetchDone] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const currentProjectIdRef = useRef<string>("");
  const [kanbanStages, setKanbanStages] = useState<KanbanStage[]>([]);
  const [kanbanVideos, setKanbanVideos] = useState<KanbanVideo[]>([]);
  const [completedVideos, setCompletedVideos] = useState<KanbanVideo[]>([]);
  const [kanbanLoading, setKanbanLoading] = useState(false);
  const [deadlineReminderNotifications, setDeadlineReminderNotifications] = useState<
    Array<{ id: string; read?: boolean; title: string; message: string; link?: string; metadata?: { video_id?: string }; created_at: string }>
  >([]);
  const [dismissedInboxIds, setDismissedInboxIds] = useState<Set<string>>(() => new Set());

  const INBOX_DISMISSED_STORAGE_KEY = "kloud-inbox-dismissed";

  const { user: authUser } = useAuth();
  const { can, loading: permissionsLoading, isOwner } = useProjectPermissions(currentProjectId);

  const canViewAnalytics = can("dashboard_view_analytics");


  const handleConnect = async (platform: SocialPlatform) => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push("/login");
        return;
      }

      const authUrl = currentProjectIdRef.current
        ? `/api/social/${platform}/auth?projectId=${encodeURIComponent(currentProjectIdRef.current)}`
        : `/api/social/${platform}/auth`;
      const response = await apiFetch(authUrl, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data?.authUrl) {
        // X (Twitter) OAuth often shows a blank page in a popup (single_sign_on); use same-window redirect so the flow completes.
        if (platform === "twitter") {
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
        const handleMessage = (event: MessageEvent) => {
          if (event.origin !== window.location.origin) return;
          if (event.data?.type === "oauth-result") {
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
                description: `Your ${event.data.platform} account has been connected.`,
              });
              loadConnections(currentProjectIdRef.current || undefined);
            }
          }
        };
        window.addEventListener("message", handleMessage);
        const poll = setInterval(() => {
          if (popup.closed) {
            clearInterval(poll);
            window.removeEventListener("message", handleMessage);
            loadConnections(currentProjectIdRef.current || undefined);
          }
        }, 300);
        return;
      }

      if (data?.error === "not_configured") {
        toast({
          title: "Coming Soon",
          description: `${platform.charAt(0).toUpperCase() + platform.slice(1)} connection is coming soon! OAuth integration is being set up.`,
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
        console.error("Error loading connections:", response.status);
        setConnections([]);
        return;
      }
      const connectionsData = (await response.json()) as SocialConnection[];
      console.log("[Social] Connections loaded:", connectionsData);
      setConnections(Array.isArray(connectionsData) ? connectionsData : []);

      if (connectionsData && connectionsData.length > 0) {
        const connectionIds = connectionsData.map((c: SocialConnection) => c.id);
        const { data: statsData } = await supabase
          .from("social_channel_stats")
          .select("*")
          .in("connection_id", connectionIds)
          .order("fetched_at", { ascending: false });

        console.log("[Social] Stats from DB:", statsData);

        if (statsData) {
          setAllHistoricalStats(statsData);

          const latestStats: Record<string, SocialChannelStats> = {};
          statsData.forEach((stat) => {
            if (!latestStats[stat.connection_id]) {
              latestStats[stat.connection_id] = stat;
            }
          });
          console.log("[Social] Latest stats per connection:", latestStats);
          setStats(latestStats);
        }
      } else {
        setAllHistoricalStats([]);
        setStats({});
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

  const loadKanbanData = useCallback(async (projectId: string) => {
    if (!projectId) return;

    setKanbanLoading(true);
    try {
      const [stagesRes, videosRes] = await Promise.all([
        apiFetch(`/api/projects/${projectId}/stages`),
        apiFetch(`/api/projects/${projectId}/videos`),
      ]);

      if (stagesRes.ok) {
        const data = await stagesRes.json();
        setKanbanStages(data.stages || []);
      }

      if (videosRes.ok) {
        const data = await videosRes.json();
        const allVideos = data.videos || [];
        setKanbanVideos(allVideos.filter((v: KanbanVideo) => !v.is_archived && !v.is_completed));
        setCompletedVideos(allVideos.filter((v: KanbanVideo) => v.is_archived || v.is_completed));
      }
    } catch (error) {
      console.error("Error loading kanban data:", error);
    } finally {
      setKanbanLoading(false);
    }
  }, []);

  useEffect(() => {
    async function loadData() {
      if (!authUser) {
        router.push("/login");
        return;
      }

      try {
        const savedProjectId = localStorage.getItem("selectedProjectId");
        if (savedProjectId) {
          setCurrentProjectId(savedProjectId);
          currentProjectIdRef.current = savedProjectId;
        }

        await Promise.all([
          savedProjectId ? loadKanbanData(savedProjectId) : Promise.resolve(),
          loadConnections(savedProjectId || undefined),
        ]);
      } catch (error: any) {
        if (
          error?.response?.status === 401 ||
          error?.response?.status === 400
        ) {
          router.push("/login");
          return;
        }
        console.error("Error loading dashboard data:", error);
      } finally {
        setLoading(false);
      }
    }

    loadData();

    // Listen for project changes
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
      currentProjectIdRef.current = newProjectId;
      setSelectedPlatformsForStats([]);
      loadKanbanData(newProjectId);
      loadConnections(newProjectId);
    };
    window.addEventListener("projectChange", handleProjectChange);

    return () => {
      window.removeEventListener("projectChange", handleProjectChange);
    };
  }, [router, authUser, loadConnections, loadKanbanData]);

  // When we are the OAuth popup and received the redirect, notify opener and close
  useEffect(() => {
    if (typeof window === "undefined" || !window.opener) return;
    const connected = searchParams.get("social_connected");
    const error = searchParams.get("error");
    if (!connected && !error) return;
    const names: Record<string, string> = {
      youtube: "YouTube",
      instagram: "Instagram",
      tiktok: "TikTok",
      facebook: "Facebook",
      twitter: "X (Twitter)",
    };
    if (connected && connected !== "false") {
      window.opener.postMessage(
        { type: "oauth-result", platform: names[connected] || connected },
        window.location.origin
      );
    } else if (error) {
      window.opener.postMessage(
        { type: "oauth-result", error: decodeURIComponent(error) },
        window.location.origin
      );
    }
    window.close();
  }, [searchParams]);

  // Handle YouTube OAuth callback redirect
  useEffect(() => {
    const youtubeConnected = searchParams.get("youtube_connected");
    if (youtubeConnected === "true") {
      toast({
        title: "YouTube connected!",
        description: "Your YouTube channel has been successfully connected.",
      });
      loadConnections(currentProjectIdRef.current || undefined).then(() => {
        fetchStatsForPlatform("youtube");
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
    if (youtubeConnected === "false" && searchParams.get("error")) {
      const err = searchParams.get("error") || "";
      toast({
        title: "YouTube connection failed",
        description: "Something went wrong connecting your YouTube account. Please try again or contact support.",
        variant: "destructive",
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
  }, [searchParams, loadConnections, fetchStatsForPlatform, router, toast]);

  // Handle X (Twitter) OAuth callback redirect (same flow as YouTube)
  useEffect(() => {
    const twitterConnected = searchParams.get("twitter_connected");
    if (twitterConnected === "true") {
      toast({
        title: "X (Twitter) connected!",
        description: "Your X (Twitter) account has been successfully connected.",
      });
      loadConnections(currentProjectIdRef.current || undefined).then(() => {
        fetchStatsForPlatform("twitter");
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
    if (twitterConnected === "false" && searchParams.get("error")) {
      const err = searchParams.get("error") || "";
      toast({
        title: "X (Twitter) connection failed",
        description: "Something went wrong connecting your X account. Please try again or contact support.",
        variant: "destructive",
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
  }, [searchParams, loadConnections, fetchStatsForPlatform, router, toast]);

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
      !loading &&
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
        await loadConnections(currentProjectIdRef.current || undefined);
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
    loading,
    connections,
    fetchStatsForPlatform,
    loadConnections,
    router,
  ]);

  // Refresh connections when Connect modal opens so Connect/Disconnect state is up to date
  useEffect(() => {
    if (showConnectModal) loadConnections(currentProjectIdRef.current || undefined);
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

      await loadConnections(currentProjectIdRef.current || undefined);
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
    const displayName = platform === "youtube" ? "YouTube" : platform === "twitter" ? "X" : platform;
    console.log(`[Social Refresh] Starting refresh for ${displayName}...`);
    setRefreshingPlatform(platform);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        console.log(`[Social Refresh] No session found, aborting`);
        setRefreshingPlatform(null);
        return;
      }
      console.log(`[Social Refresh] Calling POST /api/social/stats/${platform}`);

      const response = await apiFetch(`/api/social/stats/${platform}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const responseData = await response.json().catch(() => ({}));
      console.log(`[Social Refresh] Response ${response.status}:`, responseData);

      if (!response.ok) {
        const msg = (responseData as { message?: string })?.message ?? "";
        if (response.status === 401) {
          toast({
            title: `Could not refresh ${displayName}`,
            description: "Your session may have expired. Try disconnecting and reconnecting your account.",
            variant: "destructive",
          });
        } else if (response.status === 503) {
          toast({
            title: "Service temporarily unavailable",
            description: "Please try again in a moment.",
            variant: "destructive",
          });
        } else {
          toast({
            title: `Could not refresh ${displayName}`,
            description: msg || "Please try again later.",
            variant: "destructive",
          });
        }
      } else {
        console.log(`[Social Refresh] ${displayName} stats refreshed successfully:`, responseData);
        toast({
          title: "Stats updated",
          description: `${displayName} stats refreshed.`,
        });
      }

      await loadConnections(currentProjectIdRef.current || undefined);
      console.log(`[Social Refresh] Connections reloaded after refresh`);
    } catch (err) {
      console.error(`[Social Refresh] Error refreshing ${displayName}:`, err);
      toast({
        title: "Refresh failed",
        description: "Could not reach the server. Please try again.",
        variant: "destructive",
      });
    }
    setRefreshingPlatform(null);
  };

  const handleRefreshAll = async () => {
    setRefreshingAll(true);
    const platformsToRefresh = connections
      .filter((c) => c.platform === "youtube" || c.platform === "twitter")
      .map((c) => c.platform as SocialPlatform);
    const failed: string[] = [];
    const succeeded: string[] = [];

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        toast({
          title: "Not signed in",
          description: "Please sign in to refresh stats.",
          variant: "destructive",
        });
        setRefreshingAll(false);
        return;
      }

      await Promise.all(
        platformsToRefresh.map(async (platform) => {
          try {
            const response = await apiFetch(`/api/social/stats/${platform}`, {
              method: "POST",
              headers: { Authorization: `Bearer ${session.access_token}` },
            });
            if (response.ok) {
              succeeded.push(platform === "youtube" ? "YouTube" : "X");
            } else {
              failed.push(platform === "youtube" ? "YouTube" : "X");
            }
          } catch {
            failed.push(platform === "youtube" ? "YouTube" : "X");
          }
        }),
      );

      await loadConnections(currentProjectIdRef.current || undefined);

      if (failed.length > 0) {
        toast({
          title: failed.length === platformsToRefresh.length ? "Refresh failed" : "Some stats could not be refreshed",
          description:
            failed.length === platformsToRefresh.length
              ? "Your session may have expired or the service is unavailable. Try disconnecting and reconnecting your accounts."
              : `${failed.join(", ")}: Please try again or reconnect.`,
          variant: "destructive",
        });
      } else if (succeeded.length > 0) {
        toast({ title: "Stats updated", description: `${succeeded.join(", ")} refreshed.` });
      }
    } catch {
      toast({
        title: "Refresh failed",
        description: "Could not reach the server. Please try again.",
        variant: "destructive",
      });
    }
    setRefreshingAll(false);
  };

  const hasConnections = connections.length > 0;
  const connectedPlatforms = connections.map((c) => c.platform);

  // Active metric synced between KPI cards and chart
  const [activeMetric, setActiveMetric] = useState<ChartMetric>("followers");
  const [activeTimePeriod, setActiveTimePeriod] = useState<TimePeriod>("12m");

  // Track selected platforms from chart for stat cards
  const [selectedPlatformsForStats, setSelectedPlatformsForStats] = useState<SocialPlatform[]>([]);

  // Update selected platforms when connections change (initial load)
  useEffect(() => {
    if (selectedPlatformsForStats.length === 0 && connectedPlatforms.length > 0) {
      setSelectedPlatformsForStats(connectedPlatforms as SocialPlatform[]);
    }
  }, [connectedPlatforms, selectedPlatformsForStats.length]);

  // Fetch deadline reminder notifications for the dashboard Inbox column (only unread so count persists after refresh)
  useEffect(() => {
    if (!authUser?.id) {
      setDeadlineReminderNotifications([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const response = await apiFetch("/api/notifications");
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as { notifications?: Array<{ id: string; type: string; read?: boolean; title: string; message: string; link?: string; metadata?: { video_id?: string }; created_at: string }> };
        const list = data?.notifications ?? [];
        const reminders = list.filter((n) => n.type === "deadline_reminder" && n.read !== true);
        if (!cancelled) setDeadlineReminderNotifications(reminders);
      } catch {
        if (!cancelled) setDeadlineReminderNotifications([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authUser?.id]);

  // Persist dismissed inbox IDs per project so badge count survives refresh
  useEffect(() => {
    if (!currentProjectId || typeof window === "undefined") return;
    try {
      const key = `${INBOX_DISMISSED_STORAGE_KEY}-${currentProjectId}`;
      const raw = window.localStorage.getItem(key);
      const parsed = raw ? (JSON.parse(raw) as string[]) : [];
      if (Array.isArray(parsed) && parsed.length > 0) {
        setDismissedInboxIds(new Set(parsed));
      }
    } catch {
      // ignore invalid stored data
    }
  }, [currentProjectId]);

  const persistDismissedInboxIds = useCallback((next: Set<string>) => {
    if (!currentProjectId || typeof window === "undefined") return;
    try {
      const key = `${INBOX_DISMISSED_STORAGE_KEY}-${currentProjectId}`;
      window.localStorage.setItem(key, JSON.stringify([...next]));
    } catch {
      // ignore
    }
  }, [currentProjectId]);

  // Callback for chart platform selection changes
  const handlePlatformSelectionChange = useCallback((platforms: SocialPlatform[]) => {
    setSelectedPlatformsForStats(platforms);
  }, []);

  // Filter connections based on selected platforms
  const filteredConnectionsForStats = connections.filter((c) =>
    selectedPlatformsForStats.includes(c.platform as SocialPlatform)
  );

  // Calculate totals for stat cards (based on selected platforms)
  const totalFollowers = filteredConnectionsForStats.reduce((acc, connection) => {
    const stat = stats[connection.id];
    return acc + (stat?.subscribers_count || 0);
  }, 0);

  const totalVideos = filteredConnectionsForStats.reduce((acc, connection) => {
    const stat = stats[connection.id];
    return acc + (stat?.total_videos || 0);
  }, 0);

  const totalViews = filteredConnectionsForStats.reduce((acc, connection) => {
    const stat = stats[connection.id];
    return acc + (stat?.total_views || 0);
  }, 0);

  const totalEngagements = filteredConnectionsForStats.reduce((acc, connection) => {
    const stat = stats[connection.id];
    return acc + (stat?.likes_count || 0);
  }, 0);

  // Prepare chart data - add platform info to stats; use fetched_at when period_start is null (backend only sets fetched_at)
  const chartStats = allHistoricalStats
    .map((stat) => {
      const connection = connections.find((c) => c.id === stat.connection_id);
      if (!connection) return null;
      return {
        connection_id: stat.connection_id,
        platform: connection.platform as SocialPlatform,
        subscribers_count: stat.subscribers_count,
        total_views: stat.total_views,
        likes_count: stat.likes_count,
        total_watch_hours: stat.total_watch_hours,
        estimated_revenue: stat.estimated_revenue,
        ad_revenue: stat.ad_revenue,
        period_start: stat.period_start ?? stat.fetched_at ?? undefined,
      };
    })
    .filter((s): s is NonNullable<typeof s> => s != null);

  const handleTimePeriodChange = useCallback((period: TimePeriod) => {
    setActiveTimePeriod(period);
  }, []);

  // Completed cards this month (needed for KPI calculations)
  const completedThisMonthForKPI = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const userCompleted = authUser?.id
      ? completedVideos.filter((v) =>
          v.assignees?.some((a) => a.user_id === authUser.id),
        )
      : completedVideos;

    return userCompleted.filter((v) => {
      const d = new Date((v as any).completed_at || (v as any).updated_at);
      return d >= monthStart && d <= monthEnd;
    });
  }, [completedVideos, authUser?.id]);

  // KPI data for stat cards - Project Management metrics
  const kpiData = useMemo(() => {
    // Calculate total cards across all boards
    const totalCards = kanbanVideos.length;
    const totalCompleted = completedVideos.length;

    // Calculate average completion time (days from created_at to updated_at for completed cards this month)
    const completedWithinMonth = completedThisMonthForKPI;
    const avgCompletionTime = completedWithinMonth.length > 0
      ? Math.round(
          completedWithinMonth.reduce((acc: number, v: any) => {
            const created = new Date(v.created_at || v.updated_at || Date.now());
            const completed = new Date((v as any).completed_at || v.updated_at || Date.now());
            const days = (completed.getTime() - created.getTime()) / (1000 * 60 * 60 * 24);
            return acc + days;
          }, 0) / completedWithinMonth.length
        )
      : 0;

    // Calculate cards by priority
    const highPriorityCards = kanbanVideos.filter((v) => v.priority === "high" || v.priority === "urgent").length;

    // Cards with upcoming deadlines (next 7 days)
    const now = new Date();
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const upcomingDeadlineCount = kanbanVideos.filter(
      (v) => v.due_date && new Date(v.due_date) >= now && new Date(v.due_date) <= weekFromNow
    ).length;

    return [
      {
        key: "total_cards",
        label: "Total Cards",
        icon: <LayoutGrid size={14} />,
        value: totalCards,
        formattedValue: totalCards.toString(),
        pctChange: null,
        isNew: false,
        sparkline: [],
      },
      {
        key: "completed_month",
        label: "Completed",
        icon: <CheckCircle2 size={14} />,
        value: completedThisMonthForKPI.length,
        formattedValue: completedThisMonthForKPI.length.toString(),
        pctChange: null,
        isNew: false,
        sparkline: [],
      },
      {
        key: "avg_completion",
        label: "Avg. Time",
        icon: <Clock size={14} />,
        value: avgCompletionTime,
        formattedValue: `${avgCompletionTime}d`,
        pctChange: null,
        isNew: false,
        sparkline: [],
      },
      {
        key: "high_priority",
        label: "High Priority",
        icon: <AlertCircle size={14} />,
        value: highPriorityCards,
        formattedValue: highPriorityCards.toString(),
        pctChange: null,
        isNew: false,
        sparkline: [],
      },
      {
        key: "upcoming",
        label: "Due This Week",
        icon: <Calendar size={14} />,
        value: upcomingDeadlineCount,
        formattedValue: upcomingDeadlineCount.toString(),
        pctChange: null,
        isNew: false,
        sparkline: [],
      },
    ];
  }, [kanbanVideos, completedVideos, completedThisMonthForKPI]);

  // Generate inbox items from kanban data.
  // If not project owner, only include videos where the current user is an assignee.
  const getInboxItems = (): InboxItem[] => {
    const items: InboxItem[] = [];
    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    const videosToConsider =
      isOwner
        ? kanbanVideos
        : kanbanVideos.filter(
          (v) =>
            authUser?.id && v.assignees?.some((a) => a.user_id === authUser.id)
        );

    videosToConsider.forEach((video) => {
      // Check for overdue videos
      if (video.due_date) {
        const dueDate = new Date(video.due_date);
        if (dueDate < now) {
          items.push({
            id: `overdue-${video.id}`,
            type: "overdue",
            title: video.title,
            subtitle: `Overdue by ${Math.ceil((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24))} days`,
            videoId: video.id,
            priority: 1,
          });
        } else if (dueDate <= threeDaysFromNow) {
          items.push({
            id: `due-soon-${video.id}`,
            type: "due_soon",
            title: video.title,
            subtitle: `Due ${dueDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}`,
            videoId: video.id,
            priority: 2,
          });
        }
      }

      // Check for incomplete checklists
      if (video.checklist_stats && video.checklist_stats.total > 0) {
        const incomplete = video.checklist_stats.total - video.checklist_stats.completed;
        if (incomplete > 0) {
          items.push({
            id: `checklist-${video.id}`,
            type: "incomplete_checklist",
            title: video.title,
            subtitle: `${incomplete} of ${video.checklist_stats.total} tasks remaining`,
            videoId: video.id,
            priority: 3,
          });
        }
      }

      // Check for videos in review stage
      if (video.status?.toLowerCase().includes("review")) {
        items.push({
          id: `review-${video.id}`,
          type: "needs_review",
          title: video.title,
          subtitle: "Waiting for review",
          videoId: video.id,
          priority: 4,
        });
      }
    });

    // Sort by priority
    return items.sort((a, b) => a.priority - b.priority);
  };

  // Merge kanban-based inbox items with deadline reminder notifications for the right column.
  // Owners see all items; non-owners see only items for videos they're assigned to (notifications API already returns only current user's).
  const inboxItems = useMemo(() => {
    const kanban = getInboxItems();
    const fromNotifications: InboxItem[] = deadlineReminderNotifications
      .map((n) => ({
        id: `notif-${n.id}`,
        type: "deadline_reminder" as const,
        title: n.title,
        subtitle: n.message,
        videoId: n.metadata?.video_id ?? "",
        priority: 2,
      }))
      .filter((item) => item.videoId);
    return [...kanban, ...fromNotifications].sort((a, b) => a.priority - b.priority);
  }, [kanbanVideos, deadlineReminderNotifications, isOwner, authUser?.id]);

  // Inbox items not yet dismissed by click; badge and list use this so count decreases when user clicks an item.
  const visibleInboxItems = useMemo(
    () => inboxItems.filter((item) => !dismissedInboxIds.has(item.id)),
    [inboxItems, dismissedInboxIds]
  );

  const handleInboxItemClick = useCallback(
    (item: InboxItem) => {
      setDismissedInboxIds((prev) => {
        const next = new Set(prev).add(item.id);
        persistDismissedInboxIds(next);
        return next;
      });
      // If item came from a notification, mark it read in the backend so count persists after refresh.
      if (item.id.startsWith("notif-")) {
        const notificationId = item.id.slice(6);
        apiFetch("/api/notifications/mark-read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationId }),
        }).catch(() => { });
      }
      router.push(`/board?video=${item.videoId}`);
    },
    [router, persistDismissedInboxIds]
  );



  return (
    <PageLayout>
      <PageNavbar
        title="Dashboard"
      />
      <PageContent scrollable>
        <DashboardHomeView
          userId={authUser?.id}
          projectId={currentProjectId}
          kanbanVideos={kanbanVideos}
          completedVideos={completedVideos}
          kanbanLoading={kanbanLoading}
          inboxItems={visibleInboxItems}
          onInboxItemClick={handleInboxItemClick}
          dismissedInboxIds={dismissedInboxIds}
          onRefresh={() => loadKanbanData(currentProjectId)}
          chartStats={chartStats}
          connectedPlatforms={connectedPlatforms as SocialPlatform[]}
          socialLoading={loading}
          hasAdminView={canViewAnalytics}
          connections={connections}
          stats={stats}
          allHistoricalStats={allHistoricalStats}
          onConnectPlatform={() => setShowConnectModal(true)}
        />

      </PageContent>
    </PageLayout>
  );
}
