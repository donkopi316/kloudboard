"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Plus,
  RefreshCw,
  Settings,
  Users,
  Video,
  Eye,
  Heart,
  ArrowUpRight,
  AlertCircle,
  Clock,
  CheckSquare,
  MessageSquare,
  Inbox,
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
  PageLayout,
  PageNavbar,
  PageContent,
} from "@/components/page-layout";
import { ConnectSocialsModal } from "@/components/dashboard/connect-socials-modal";
import { PlatformAnalyticsChart } from "@/components/dashboard/platform-analytics-chart";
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
import { KanbanStage } from "@/lib/types/video.types";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { useAuth } from "@/contexts/auth-context";
import { FreelancerHomeView } from "@/components/dashboard/freelancer-home-view";

interface KanbanVideo {
  id: string;
  title: string;
  status: string;
  is_completed?: boolean;
  is_archived?: boolean;
  due_date?: string;
  checklist_stats?: { total: number; completed: number };
  comment_count?: number;
  assignees?: Array<{
    user_id: string;
    user?: { email: string; full_name?: string; avatar_url?: string };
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

// Mock data for testing the UI
const generateMockConnections = (): SocialConnection[] => [
  {
    id: "mock-yt-1",
    user_id: "mock-user",
    platform: "youtube",
    access_token: null,
    refresh_token: null,
    token_expires_at: null,
    platform_user_id: "UC_mock",
    platform_username: "CreatorStudio",
    platform_display_name: "Creator Studio",
    platform_avatar_url: null,
    channel_url: "https://youtube.com/@CreatorStudio",
    is_connected: true,
    last_sync_at: new Date().toISOString(),
    connection_error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "mock-ig-1",
    user_id: "mock-user",
    platform: "instagram",
    access_token: null,
    refresh_token: null,
    token_expires_at: null,
    platform_user_id: "mock_ig",
    platform_username: "creator.studio",
    platform_display_name: "Creator Studio",
    platform_avatar_url: null,
    channel_url: "https://instagram.com/creator.studio",
    is_connected: true,
    last_sync_at: new Date().toISOString(),
    connection_error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "mock-tt-1",
    user_id: "mock-user",
    platform: "tiktok",
    access_token: null,
    refresh_token: null,
    token_expires_at: null,
    platform_user_id: "mock_tt",
    platform_username: "creatorstudio",
    platform_display_name: "Creator Studio",
    platform_avatar_url: null,
    channel_url: "https://tiktok.com/@creatorstudio",
    is_connected: true,
    last_sync_at: new Date().toISOString(),
    connection_error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const generateMockStats = (): Record<string, SocialChannelStats> => ({
  "mock-yt-1": {
    id: "mock-stat-yt",
    connection_id: "mock-yt-1",
    subscribers_count: 1250000,
    total_views: 85000000,
    total_watch_hours: 4200000,
    total_videos: 342,
    estimated_revenue: 125000,
    ad_revenue: 118000,
    likes_count: 2800000,
    comments_count: 450000,
    shares_count: 180000,
    period_start: null,
    period_end: null,
    fetched_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  },
  "mock-ig-1": {
    id: "mock-stat-ig",
    connection_id: "mock-ig-1",
    subscribers_count: 850000,
    total_views: 45000000,
    total_watch_hours: 0,
    total_videos: 520,
    estimated_revenue: 0,
    ad_revenue: 0,
    likes_count: 5200000,
    comments_count: 320000,
    shares_count: 95000,
    period_start: null,
    period_end: null,
    fetched_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  },
  "mock-tt-1": {
    id: "mock-stat-tt",
    connection_id: "mock-tt-1",
    subscribers_count: 2100000,
    total_views: 180000000,
    total_watch_hours: 0,
    total_videos: 890,
    estimated_revenue: 0,
    ad_revenue: 0,
    likes_count: 12000000,
    comments_count: 890000,
    shares_count: 2100000,
    period_start: null,
    period_end: null,
    fetched_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  },
});

const generateMockHistoricalStats = (): SocialChannelStats[] => {
  const stats: SocialChannelStats[] = [];
  const now = new Date();

  // Generate 12 months of historical data for each platform
  const platforms = [
    { connectionId: "mock-yt-1", baseFollowers: 1000000, baseViews: 70000000, baseLikes: 2000000, watchHours: 3500000 },
    { connectionId: "mock-ig-1", baseFollowers: 700000, baseViews: 35000000, baseLikes: 4000000, watchHours: 0 },
    { connectionId: "mock-tt-1", baseFollowers: 1500000, baseViews: 140000000, baseLikes: 9000000, watchHours: 0 },
  ];

  platforms.forEach(({ connectionId, baseFollowers, baseViews, baseLikes, watchHours }) => {
    for (let i = 11; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const growth = 1 + (11 - i) * 0.02; // 2% growth per month
      const randomVariation = 0.95 + Math.random() * 0.1; // +/- 5% random variation

      stats.push({
        id: `mock-hist-${connectionId}-${i}`,
        connection_id: connectionId,
        subscribers_count: Math.round(baseFollowers * growth * randomVariation),
        total_views: Math.round((baseViews / 12) * randomVariation),
        total_watch_hours: Math.round((watchHours / 12) * randomVariation),
        total_videos: Math.round(30 * randomVariation),
        estimated_revenue: connectionId === "mock-yt-1" ? Math.round(10000 * randomVariation) : 0,
        ad_revenue: connectionId === "mock-yt-1" ? Math.round(9500 * randomVariation) : 0,
        likes_count: Math.round((baseLikes / 12) * randomVariation),
        comments_count: Math.round((baseLikes / 12) * 0.15 * randomVariation),
        shares_count: Math.round((baseLikes / 12) * 0.05 * randomVariation),
        period_start: date.toISOString(),
        period_end: new Date(date.getFullYear(), date.getMonth() + 1, 0).toISOString(),
        fetched_at: date.toISOString(),
        created_at: date.toISOString(),
      });
    }
  });

  return stats;
};

const generateMockKanbanVideos = (): KanbanVideo[] => {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
  const inTwoDays = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const inFiveDays = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);

  return [
    {
      id: "mock-video-1",
      title: "How to Build a Million Dollar Brand",
      status: "In Review",
      due_date: yesterday.toISOString(),
      checklist_stats: { total: 8, completed: 5 },
      comment_count: 3,
    },
    {
      id: "mock-video-2",
      title: "My Morning Routine 2024",
      status: "Editing",
      due_date: twoDaysAgo.toISOString(),
      checklist_stats: { total: 6, completed: 2 },
      comment_count: 1,
    },
    {
      id: "mock-video-3",
      title: "Reacting to Your Comments",
      status: "In Review",
      due_date: inTwoDays.toISOString(),
      checklist_stats: { total: 5, completed: 5 },
      comment_count: 0,
    },
    {
      id: "mock-video-4",
      title: "The Secret to Growing on YouTube",
      status: "Scripting",
      due_date: inFiveDays.toISOString(),
      checklist_stats: { total: 10, completed: 3 },
      comment_count: 2,
    },
    {
      id: "mock-video-5",
      title: "Behind the Scenes: Studio Tour",
      status: "Filming",
      checklist_stats: { total: 4, completed: 1 },
      comment_count: 0,
    },
    {
      id: "mock-video-6",
      title: "Q&A: Answering 100 Questions",
      status: "In Review",
      due_date: inTwoDays.toISOString(),
      checklist_stats: { total: 7, completed: 7 },
      comment_count: 5,
    },
  ];
};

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
  const [kanbanStages, setKanbanStages] = useState<KanbanStage[]>([]);
  const [kanbanVideos, setKanbanVideos] = useState<KanbanVideo[]>([]);
  const [completedVideos, setCompletedVideos] = useState<KanbanVideo[]>([]);
  const [kanbanLoading, setKanbanLoading] = useState(false);
  // Per-project cache so switching back to a project (e.g. Mapaji) shows data instantly
  const kanbanCacheRef = useRef<Record<string, { stages: KanbanStage[]; videos: KanbanVideo[]; completedVideos: KanbanVideo[] }>>({});
  const [deadlineReminderNotifications, setDeadlineReminderNotifications] = useState<
    Array<{ id: string; read?: boolean; title: string; message: string; link?: string; metadata?: { video_id?: string }; created_at: string }>
  >([]);
  const [dismissedInboxIds, setDismissedInboxIds] = useState<Set<string>>(() => new Set());

  const INBOX_DISMISSED_STORAGE_KEY = "kloud-inbox-dismissed";

  const { user: authUser } = useAuth();
  const { can, loading: permissionsLoading, isOwner } = useProjectPermissions(currentProjectId);
  const isFreelancer = !isOwner && can("economy_view_wallet") && !can("economy_view_overview");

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
              loadConnections();
            }
          }
        };
        window.addEventListener("message", handleMessage);
        const poll = setInterval(() => {
          if (popup.closed) {
            clearInterval(poll);
            window.removeEventListener("message", handleMessage);
            loadConnections();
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

  // Check for mock mode
  const useMockData = searchParams.get("mock") === "true";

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
      // Use mock data if mock parameter is set
      if (useMockData) {
        setConnections(generateMockConnections());
        setStats(generateMockStats());
        setAllHistoricalStats(generateMockHistoricalStats());
        setKanbanVideos(generateMockKanbanVideos());
        setLoading(false);
        return;
      }

      if (!authUser) {
        router.push("/login");
        return;
      }

      try {
        const savedProjectId = localStorage.getItem("selectedProjectId");
        if (savedProjectId) {
          setCurrentProjectId(savedProjectId);
        }

        await Promise.all([
          savedProjectId ? loadKanbanData(savedProjectId) : Promise.resolve(),
          loadConnections(),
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
      setCurrentProjectId(customEvent.detail);
      loadKanbanData(customEvent.detail);
    };
    window.addEventListener("projectChanged", handleProjectChange);

    return () => {
      window.removeEventListener("projectChanged", handleProjectChange);
    };
  }, [router, authUser, loadConnections, loadKanbanData, useMockData]);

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
      loadConnections().then(() => {
        fetchStatsForPlatform("youtube");
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
    if (youtubeConnected === "false" && searchParams.get("error")) {
      const err = searchParams.get("error") || "";
      const isMigrationRequired = err === "migration_required";
      toast({
        title: "YouTube connection failed",
        description: isMigrationRequired
          ? "Database setup required. Run the migration in Supabase Dashboard → SQL Editor: supabase-migrations/create-social-connections.sql"
          : String(err),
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
      loadConnections().then(() => {
        fetchStatsForPlatform("twitter");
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
    loading,
    connections,
    fetchStatsForPlatform,
    loadConnections,
    router,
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
        const errData = await response.json().catch(() => ({})) as { message?: string };
        const msg = errData?.message ?? "";
        const displayName = platform === "youtube" ? "YouTube" : platform === "twitter" ? "X" : platform;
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
        toast({
          title: "Stats updated",
          description: `${platform === "youtube" ? "YouTube" : platform === "twitter" ? "X" : platform} stats refreshed.`,
        });
      }

      await loadConnections();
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

      await loadConnections();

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
        period_date: (stat as { period_date?: string }).period_date,
        period_start: stat.period_start ?? stat.fetched_at ?? undefined,
      };
    })
    .filter((s): s is NonNullable<typeof s> => s != null);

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
      router.push(`/dashboard/board?video=${item.videoId}`);
    },
    [router, persistDismissedInboxIds]
  );

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num.toLocaleString();
  };

  if (isFreelancer && !permissionsLoading && !loading) {
    return (
      <PageLayout>
        <PageNavbar title="Dashboard" />
        <PageContent>
          <FreelancerHomeView
            userId={authUser?.id}
            projectId={currentProjectId}
            kanbanVideos={kanbanVideos}
            completedVideos={completedVideos}
            kanbanLoading={kanbanLoading}
          />
        </PageContent>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar title="Dashboard" />
      <PageContent className="py-4">
        <div className="space-y-4">
          {/* Main Grid: Stats + Chart + Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-stretch">
            {/* Left Column - Stats + Chart (3/4 width) */}
            <div className="lg:col-span-3 space-y-4 flex flex-col min-h-0">
              {/* Overview Stats - 4 Cards */}
              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[...Array(4)].map((_, i) => (
                    <div
                      key={i}
                      className="bg-white rounded-xl p-6 shadow-sm border border-gray-200 animate-pulse"
                    >
                      <div className="h-4 bg-gray-200 rounded w-24 mb-3"></div>
                      <div className="h-8 bg-gray-200 rounded w-20"></div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                          Total Followers
                        </p>
                        <p className="text-2xl font-bold text-foreground">
                          {formatNumber(totalFollowers)}
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <Users size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                          Total Content
                        </p>
                        <p className="text-2xl font-bold text-foreground">
                          {formatNumber(totalVideos)}
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <Video size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                          Total Views
                        </p>
                        <p className="text-2xl font-bold text-foreground">
                          {formatNumber(totalViews)}
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <Eye size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                          Likes
                        </p>
                        <p className="text-2xl font-bold text-foreground">
                          {formatNumber(totalEngagements)}
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <Heart size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Platform Analytics Chart */}
              <div className="flex-1">
                {loading ? (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden h-full">
                    <div className="px-6 py-5 border-b border-gray-100">
                      <div className="h-5 bg-gray-200 rounded w-40 animate-pulse"></div>
                    </div>
                    <div className="p-6">
                      <div className="h-[280px] bg-gray-100 rounded animate-pulse"></div>
                    </div>
                  </div>
                ) : (
                  <PlatformAnalyticsChart
                    stats={chartStats}
                    allPlatforms={ALL_PLATFORMS}
                    connectedPlatforms={connectedPlatforms as SocialPlatform[]}
                    onPlatformSelectionChange={handlePlatformSelectionChange}
                  />
                )}
              </div>
            </div>

            {/* Right Column - Inbox (1/4 width) */}
            <div className="relative">
              {loading || kanbanLoading ? (
                <div className="lg:absolute lg:inset-0 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                  <div className="px-5 py-4 border-b border-gray-100">
                    <div className="h-4 bg-gray-200 rounded w-20 animate-pulse"></div>
                  </div>
                  <div className="p-4 flex-1">
                    <div className="space-y-3">
                      {[...Array(5)].map((_, i) => (
                        <div key={i} className="h-12 bg-gray-100 rounded animate-pulse"></div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="lg:absolute lg:inset-0 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                  <div className="px-5 py-4 border-b border-gray-100 shrink-0">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Inbox className="h-4 w-4 text-gray-500" />
                        <h3 className="text-sm font-semibold">Inbox</h3>
                      </div>
                      {visibleInboxItems.length > 0 ? (
                        <span className="text-xs font-medium text-white bg-[#2563EB] px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                          {visibleInboxItems.length}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto min-h-0">
                    {visibleInboxItems.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full py-8 px-4">
                        <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                          <CheckSquare className="h-5 w-5 text-gray-400" />
                        </div>
                        <p className="text-sm font-medium text-gray-900 mb-1">All caught up!</p>
                        <p className="text-xs text-gray-500 text-center">
                          No pending items need your attention
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {visibleInboxItems.slice(0, 10).map((item) => (
                          <div
                            key={item.id}
                            className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                            onClick={() => handleInboxItemClick(item)}
                          >
                            <div className="flex items-start gap-3">
                              <div className="mt-0.5 h-7 w-7 rounded-lg flex items-center justify-center shrink-0 bg-blue-50">
                                {item.type === "overdue" && <AlertCircle className="h-3.5 w-3.5 text-[#2563EB]" />}
                                {item.type === "due_soon" && <Clock className="h-3.5 w-3.5 text-[#2563EB]" />}
                                {item.type === "deadline_reminder" && <Clock className="h-3.5 w-3.5 text-[#2563EB]" />}
                                {item.type === "incomplete_checklist" && <CheckSquare className="h-3.5 w-3.5 text-[#2563EB]" />}
                                {item.type === "needs_review" && <Eye className="h-3.5 w-3.5 text-[#2563EB]" />}
                                {item.type === "new_comment" && <MessageSquare className="h-3.5 w-3.5 text-[#2563EB]" />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-900 truncate">
                                  {item.title}
                                </p>
                                <p className="text-xs text-gray-500 truncate">
                                  {item.subtitle}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Platform Details Section */}
          {!loading && hasConnections && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="px-6 py-5 flex items-center justify-between border-b border-gray-100">
                <h3 className="text-base font-semibold flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                    <ArrowUpRight size={16} className="text-muted-foreground" />
                  </div>
                  Platform Performance
                </h3>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRefreshAll}
                    disabled={refreshingAll}
                    className="h-9 gap-2 rounded-xl hover:bg-accent"
                  >
                    <RefreshCw
                      className={cn("h-4 w-4", refreshingAll && "animate-spin")}
                    />
                    Refresh
                  </Button>
                  <Button
                    size="sm"
                    className="h-9 gap-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white"
                    onClick={() => setShowConnectModal(true)}
                  >
                    <Settings className="h-4 w-4" />
                    Manage Channels
                  </Button>
                </div>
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

          {/* Empty State */}
          {!loading && !hasConnections && (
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
