"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import dynamic from "next/dynamic";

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
const PlatformAnalyticsChart = dynamic(
  () =>
    import("@/components/dashboard/platform-analytics-chart").then(
      (m) => m.PlatformAnalyticsChart,
    ),
  { ssr: false },
);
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
import { FreelancerHomeView } from "@/components/dashboard/freelancer-home-view";
import { DashboardHomeView } from "@/components/dashboard/dashboard-home-view";
import type { ChartMetric, TimePeriod } from "@/components/dashboard/platform-analytics-chart";
import { useKanbanData, useInvalidateKanban } from "@/hooks/use-kanban-data";
import { useSocialConnections } from "@/hooks/use-social-connections";
import { useNotificationsApi } from "@/hooks/use-notifications-api";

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
  const perfStartRef = useRef<number | null>(null);

  const [showConnectModal, setShowConnectModal] = useState(false);
  const [refreshingPlatform, setRefreshingPlatform] = useState<string | null>(
    null,
  );
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [initialFetchDone, setInitialFetchDone] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [deadlineReminderNotifications, setDeadlineReminderNotifications] = useState<
    Array<{ id: string; read?: boolean; title: string; message: string; link?: string; metadata?: { video_id?: string }; created_at: string }>
  >([]);
  const [dismissedInboxIds, setDismissedInboxIds] = useState<Set<string>>(() => new Set());

  const INBOX_DISMISSED_STORAGE_KEY = "kloud-inbox-dismissed";

  const { user: authUser, loading: authLoading } = useAuth();
  const { can, loading: permissionsLoading, isOwner, tier } = useProjectPermissions(currentProjectId);
  const isFreelancerTier = (tier as unknown as string) === "freelancer";
  const isAdminTier = (tier as unknown as string) === "admin";

  const canSeeAnalytics =
    !!authUser &&
    (!isFreelancerTier &&
      tier !== "guest" &&
      tier !== null &&
      (isOwner || can("economy_view_overview")));

  const kanbanQuery = useKanbanData(currentProjectId);
  const kanbanStages = kanbanQuery.data?.stages ?? [];
  const kanbanVideos = (kanbanQuery.data?.videos ?? []) as KanbanVideo[];
  const completedVideos = (kanbanQuery.data?.archivedVideos ?? []) as KanbanVideo[];
  const kanbanLoading = kanbanQuery.isLoading;
  const invalidateKanban = useInvalidateKanban();

  const connectionsQuery = useSocialConnections({ enabled: canSeeAnalytics });
  const connections = connectionsQuery.data?.connections ?? [];
  const stats = connectionsQuery.data?.stats ?? {};
  const allHistoricalStats = connectionsQuery.data?.allHistoricalStats ?? [];
  const refetchConnections = connectionsQuery.refetch;
  const loading = authLoading || (!!authUser && connectionsQuery.isLoading && !connectionsQuery.data);

  // Log time until kanban data + connections are ready (dev only)
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || typeof performance === "undefined") {
      return;
    }
    if (!kanbanLoading && !loading && perfStartRef.current != null) {
      const durationMs = performance.now() - perfStartRef.current;
      // eslint-disable-next-line no-console
      console.log(
        "[Perf] DashboardPage first data ready:",
        `${Math.round(durationMs)}ms`,
      );
      perfStartRef.current = null;
    }
  }, [kanbanLoading, loading]);

  const notificationsQuery = useNotificationsApi(authUser?.id);

  // Lightweight dev-only performance logging for dashboard load
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || typeof performance === "undefined") {
      return;
    }
    perfStartRef.current = performance.now();
    // eslint-disable-next-line no-console
    console.log("[Perf] DashboardPage mount");
  }, []);

  // Debug: toggle between owner and freelancer view from the navbar (dev only, owners/admins only)
  const [debugViewOverride, setDebugViewOverride] = useState<"owner" | "freelancer" | null>(null);
  // Show only the freelancer dashboard (My Cards, Inbox, My Tasks, etc.) unless we know the user is owner/admin.
  // When tier is unknown (null) or freelancer/guest, never show owner-only content (Platform Analytics, Connect platform, etc.).
  const hasAdminView =
    process.env.NODE_ENV === "development" && debugViewOverride === "owner"
      ? true
      : isFreelancerTier || tier === "guest" || tier === null
        ? false
        : debugViewOverride === "freelancer"
          ? false
          : (isOwner || can("economy_view_overview"));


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
              refetchConnections();
            }
          }
        };
        window.addEventListener("message", handleMessage);
        const poll = setInterval(() => {
          if (popup.closed) {
            clearInterval(poll);
            window.removeEventListener("message", handleMessage);
            refetchConnections();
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

  useEffect(() => {
    if (authLoading) return;
    if (!authUser) {
      router.push("/login");
      return;
    }
    const savedProjectId = localStorage.getItem("selectedProjectId");
    if (savedProjectId) {
      setCurrentProjectId(savedProjectId);
    }
  }, [authLoading, authUser, router]);

  // One-time sync on mount in case layout already set selectedProjectId before we subscribed to projectChange
  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = localStorage.getItem("selectedProjectId");
    if (id) setCurrentProjectId(id);
  }, []);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setCurrentProjectId(customEvent.detail ?? "");
    };
    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, []);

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
      refetchConnections().then(() => {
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
  }, [searchParams, refetchConnections, fetchStatsForPlatform, router, toast]);

  // Handle X (Twitter) OAuth callback redirect (same flow as YouTube)
  useEffect(() => {
    const twitterConnected = searchParams.get("twitter_connected");
    if (twitterConnected === "true") {
      toast({
        title: "X (Twitter) connected!",
        description: "Your X (Twitter) account has been successfully connected.",
      });
      refetchConnections().then(() => {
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
  }, [searchParams, refetchConnections, fetchStatsForPlatform, router, toast]);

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
        await refetchConnections();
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
    refetchConnections,
    router,
  ]);

  // Refresh connections when Connect modal opens so Connect/Disconnect state is up to date
  useEffect(() => {
    if (showConnectModal) refetchConnections();
  }, [showConnectModal, refetchConnections]);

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

      await refetchConnections();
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

      const url = `/api/social/stats/${platform}${platform === "twitter" ? "?force=true" : ""}`;
      const response = await apiFetch(url, {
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

      await refetchConnections();
    } catch {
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
            const url = `/api/social/stats/${platform}${platform === "twitter" ? "?force=true" : ""}`;
            const response = await apiFetch(url, {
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

      await refetchConnections();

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
    const list = notificationsQuery.data ?? [];
    const reminders = list.filter(
      (n) => n.type === "deadline_reminder" && n.read !== true,
    );
    setDeadlineReminderNotifications(reminders as typeof deadlineReminderNotifications);
  }, [authUser?.id, notificationsQuery.data]);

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

  // Generate inbox items from kanban data for the dashboard Inbox.
  // We use all active kanban cards here (not just assigned ones) so the Inbox
  // always reflects what you see in "My Cards" when no assignees are set.
  const inboxItemsFromKanban = useMemo(() => {
    const items: InboxItem[] = [];
    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    (kanbanVideos || []).forEach((video) => {
      if (video.is_archived || (video as any).is_completed) return;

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
            subtitle: `Due ${dueDate.toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}`,
            videoId: video.id,
            priority: 2,
          });
        }
      }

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

    return items.sort((a, b) => a.priority - b.priority);
  }, [kanbanVideos]);

  // Merge kanban-based inbox items with deadline reminder notifications for the right column.
  const inboxItemsWithNotifications = useMemo(() => {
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
    return [...inboxItemsFromKanban, ...fromNotifications].sort((a, b) => a.priority - b.priority);
  }, [inboxItemsFromKanban, deadlineReminderNotifications]);

  // Inbox items not yet dismissed by click; badge and list use this so count decreases when user clicks an item.
  // Kanban-derived items should always reappear until the underlying card state changes.
  const visibleInboxItems = useMemo(
    () =>
      inboxItemsWithNotifications.filter((item) =>
        item.id.startsWith("notif-") ? !dismissedInboxIds.has(item.id) : true
      ),
    [inboxItemsWithNotifications, dismissedInboxIds]
  );

  const handleInboxItemClick = useCallback(
    (item: InboxItem) => {
      setDismissedInboxIds((prev) => {
        const next = new Set(prev);
        if (item.id.startsWith("notif-")) {
          next.add(item.id);
        }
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
        actions={
          process.env.NODE_ENV === "development" &&
            !isOwner &&
            isAdminTier
            ? (
              <div className="flex items-center gap-1 text-[11px]">
                {(["owner", "freelancer"] as const).map((view) => (
                  <button
                    key={view}
                    onClick={() => setDebugViewOverride((prev) => (prev === view ? null : view))}
                    className={cn(
                      "px-2 py-1 rounded-md font-medium capitalize transition-colors",
                      debugViewOverride === view
                        ? "bg-gray-900 text-white"
                        : "text-gray-400 hover:text-gray-600 hover:bg-gray-100",
                    )}
                  >
                    {view}
                  </button>
                ))}
              </div>
            )
            : undefined
        }
      />
      <PageContent>
        <DashboardHomeView
          userId={authUser?.id}
          projectId={currentProjectId}
          kanbanVideos={kanbanVideos}
          completedVideos={completedVideos}
          kanbanLoading={kanbanLoading}
          inboxItems={inboxItemsWithNotifications}
          dismissedInboxIds={dismissedInboxIds}
          onInboxItemClick={handleInboxItemClick}
          onRefresh={() => {
            invalidateKanban(currentProjectId);
          }}
        />

        {/* Owner/Admin only — social stats, analytics, platform performance */}
        {hasAdminView && !loading && (
          <div className="space-y-4 mt-4 border-t border-gray-200/60 pt-4">
            {/* Platform Analytics section header */}
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Platform Analytics</h2>
              {hasConnections && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    className="h-8 gap-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs"
                    onClick={() => setShowConnectModal(true)}
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Manage Channels
                  </Button>
                </div>
              )}
            </div>

            {/* Inline stat summary */}
            <div className="flex items-center gap-4 flex-wrap">
              <span><span className="text-sm font-semibold">{formatNumber(totalFollowers)}</span>{" "}<span className="text-xs text-muted-foreground">Followers</span></span>
              <span className="text-xs text-muted-foreground">·</span>
              <span><span className="text-sm font-semibold">{formatNumber(totalVideos)}</span>{" "}<span className="text-xs text-muted-foreground">Content</span></span>
              <span className="text-xs text-muted-foreground">·</span>
              <span><span className="text-sm font-semibold">{formatNumber(totalViews)}</span>{" "}<span className="text-xs text-muted-foreground">Views</span></span>
              <span className="text-xs text-muted-foreground">·</span>
              <span><span className="text-sm font-semibold">{formatNumber(totalEngagements)}</span>{" "}<span className="text-xs text-muted-foreground">Likes</span></span>
            </div>

            {/* Platform Analytics Chart */}
            <PlatformAnalyticsChart
              stats={chartStats}
              allPlatforms={ALL_PLATFORMS}
              connectedPlatforms={connectedPlatforms as SocialPlatform[]}
              onPlatformSelectionChange={handlePlatformSelectionChange}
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
                            <p className="text-xs text-muted-foreground">Contents</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold">
                              {formatNumber(stat?.total_views || 0)}
                            </p>
                            <p className="text-xs text-muted-foreground">Views</p>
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
                            <p className="text-xs text-muted-foreground">
                              Revenue
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Empty State — Connect platforms */}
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
        )}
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
