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
  ChevronDown,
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
  type SocialTikTokVideo,
} from "@/lib/types/social.types";
import {
  pickLatestChannelStat,
  enrichYoutubeStatForDetails,
  buildYoutubeConnectionDetailRows,
} from "@/lib/social/pick-latest-channel-stat";
import { buildChartPlatformStats } from "@/lib/social/build-chart-platform-stats";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { apiFetch, nestHttpErrorMessage } from "@/lib/api-client";
import { SOCIAL_CHANNEL_STATS_UPDATED_EVENT } from "@/lib/social/stats-events";
import { resolveSocialOAuthErrorToast } from "@/lib/social-oauth-error-toast";
import { openNangoConnect, openYoutubeNangoConnect } from "@/lib/youtube-nango-connect";
import {
  SOCIAL_CHANNEL_STATS_QUERY_TIMEOUT_MS,
  SOCIAL_TIKTOK_VIDEOS_QUERY_TIMEOUT_MS,
  withTimeout,
} from "@/lib/utils/promise-timeout";

function formatPlatformMetricLabel(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatPlatformMetricValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object") return JSON.stringify(v);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) {
    try {
      const d = new Date(v);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
      }
    } catch {
      /* ignore */
    }
  }
  return String(v);
}

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [connections, setConnections] = useState<SocialConnection[]>([]);
  const [stats, setStats] = useState<Record<string, SocialChannelStats>>({});
  const [allHistoricalStats, setAllHistoricalStats] = useState<SocialChannelStats[]>([]);
  const [tiktokVideosByConnection, setTiktokVideosByConnection] = useState<
    Record<string, SocialTikTokVideo[]>
  >({});
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("selectedProjectId") ?? "";
    }
    return "";
  });
  /** Server Nango status — null until first fetch (falls back to env). */
  const [youtubeNangoEnabled, setYoutubeNangoEnabled] = useState<boolean | null>(null);
  const [twitterNangoEnabled, setTwitterNangoEnabled] = useState<boolean | null>(null);
  const [tiktokNangoEnabled, setTiktokNangoEnabled] = useState<boolean | null>(null);
  const [instagramNangoEnabled, setInstagramNangoEnabled] = useState<boolean | null>(null);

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
        let statsData: SocialChannelStats[] = [];
        try {
          const res = await withTimeout(
            supabase
              .from("social_channel_stats")
              .select("*")
              .in("connection_id", connectionIds)
              .order("fetched_at", { ascending: false })
              .limit(8000),
            SOCIAL_CHANNEL_STATS_QUERY_TIMEOUT_MS,
            "social_channel_stats",
          );
          statsData = (res.data ?? []) as SocialChannelStats[];
        } catch (e) {
          console.warn(
            "[analytics] social_channel_stats:",
            e instanceof Error ? e.message : e,
          );
          statsData = [];
        }

        setAllHistoricalStats(statsData);

        const latestStats: Record<string, SocialChannelStats> = {};
        for (const c of connectionsData) {
          const list = statsData.filter((s) => s.connection_id === c.id);
          const picked = pickLatestChannelStat(list, c.platform as SocialPlatform);
          if (picked) latestStats[c.id] = picked;
        }
        setStats(latestStats);

        const tiktokConnIds = connectionsData
          .filter((c: SocialConnection) => c.platform === "tiktok")
          .map((c: SocialConnection) => c.id);
        if (tiktokConnIds.length > 0) {
          let ttRows: SocialTikTokVideo[] = [];
          try {
            const res = await withTimeout(
              supabase
                .from("social_tiktok_videos")
                .select("*")
                .in("connection_id", tiktokConnIds),
              SOCIAL_TIKTOK_VIDEOS_QUERY_TIMEOUT_MS,
              "social_tiktok_videos",
            );
            ttRows = (res.data ?? []) as SocialTikTokVideo[];
          } catch (e) {
            console.warn(
              "[analytics] social_tiktok_videos:",
              e instanceof Error ? e.message : e,
            );
            ttRows = [];
          }
          const grouped: Record<string, SocialTikTokVideo[]> = {};
          for (const row of ttRows) {
            if (!grouped[row.connection_id]) grouped[row.connection_id] = [];
            grouped[row.connection_id].push(row);
          }
          for (const id of Object.keys(grouped)) {
            grouped[id].sort((a, b) => (b.view_count ?? 0) - (a.view_count ?? 0));
            grouped[id] = grouped[id].slice(0, 20);
          }
          setTiktokVideosByConnection(grouped);
        } else {
          setTiktokVideosByConnection({});
        }
      } else {
        setAllHistoricalStats([]);
        setStats({});
        setTiktokVideosByConnection({});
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
    let cancelled = false;
    void (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const [ytRes, twRes, ttRes, igRes] = await Promise.all([
        apiFetch("/api/social/youtube/nango/status", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }),
        apiFetch("/api/social/twitter/nango/status", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }),
        apiFetch("/api/social/tiktok/nango/status", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }),
        apiFetch("/api/social/instagram/nango/status", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }),
      ]);
      const ytJson = (await ytRes.json().catch(() => ({}))) as { enabled?: boolean };
      const twJson = (await twRes.json().catch(() => ({}))) as { enabled?: boolean };
      const ttJson = (await ttRes.json().catch(() => ({}))) as { enabled?: boolean };
      const igJson = (await igRes.json().catch(() => ({}))) as { enabled?: boolean };
      if (cancelled) return;
      if (ytRes.ok && typeof ytJson.enabled === "boolean") {
        setYoutubeNangoEnabled(ytJson.enabled);
      } else {
        setYoutubeNangoEnabled(process.env.NEXT_PUBLIC_YOUTUBE_USE_NANGO === "true");
      }
      if (twRes.ok && typeof twJson.enabled === "boolean") {
        setTwitterNangoEnabled(twJson.enabled);
      } else {
        setTwitterNangoEnabled(process.env.NEXT_PUBLIC_TWITTER_USE_NANGO === "true");
      }
      if (ttRes.ok && typeof ttJson.enabled === "boolean") {
        setTiktokNangoEnabled(ttJson.enabled);
      } else {
        setTiktokNangoEnabled(process.env.NEXT_PUBLIC_TIKTOK_USE_NANGO === "true");
      }
      if (igRes.ok && typeof igJson.enabled === "boolean") {
        setInstagramNangoEnabled(igJson.enabled);
      } else {
        setInstagramNangoEnabled(process.env.NEXT_PUBLIC_INSTAGRAM_USE_NANGO === "true");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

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

      const useYoutubeNango =
        youtubeNangoEnabled !== null
          ? youtubeNangoEnabled
          : process.env.NEXT_PUBLIC_YOUTUBE_USE_NANGO === "true";
      if (platform === "youtube" && useYoutubeNango) {
        const sessionRes = await apiFetch("/api/social/youtube/nango/connect-session", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId: currentProjectId.trim() || undefined,
          }),
        });
        const sessionJson = await sessionRes.json().catch(() => ({}));
        if (!sessionRes.ok || !(sessionJson as { sessionToken?: string })?.sessionToken) {
          const msg =
            nestHttpErrorMessage(sessionJson) ??
            "Could not start Nango session. Ensure the server has YOUTUBE_USE_NANGO=true and Nango credentials.";
          toast({
            title: "Could not start YouTube connection",
            description: msg,
            variant: "destructive",
          });
          return;
        }
        openYoutubeNangoConnect((sessionJson as { sessionToken: string }).sessionToken, {
          onConnect: async ({ connectionId, providerConfigKey }) => {
            const completeRes = await apiFetch("/api/social/youtube/nango/complete", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                connectionId,
                providerConfigKey,
                projectId: currentProjectId.trim() || undefined,
              }),
            });
            const completeJson = await completeRes.json().catch(() => ({}));
            if (!completeRes.ok) {
              const cmsg =
                nestHttpErrorMessage(completeJson) ?? "Could not save the connection.";
              toast({
                title: "YouTube connection failed",
                description: cmsg,
                variant: "destructive",
              });
              return;
            }
            toast({
              title: options?.reconnect ? "Account reconnected!" : "Account connected!",
              description: options?.reconnect
                ? "Your YouTube account has been reconnected successfully."
                : "Your YouTube account has been connected.",
            });
            void loadConnections(currentProjectId || undefined).catch(() => {
              /* must not block; loadConnections can time out stats internally */
            });
          },
          onError: (message) => {
            toast({
              title: "YouTube connection failed",
              description: message,
              variant: "destructive",
            });
          },
        });
        return;
      }

      const useTwitterNango =
        twitterNangoEnabled !== null
          ? twitterNangoEnabled
          : process.env.NEXT_PUBLIC_TWITTER_USE_NANGO === "true";
      if (platform === "twitter" && useTwitterNango) {
        const sessionRes = await apiFetch("/api/social/twitter/nango/connect-session", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId: currentProjectId.trim() || undefined,
          }),
        });
        const sessionJson = await sessionRes.json().catch(() => ({}));
        if (!sessionRes.ok || !(sessionJson as { sessionToken?: string })?.sessionToken) {
          const msg =
            nestHttpErrorMessage(sessionJson) ??
            "Could not start Nango session. Ensure the server has TWITTER_USE_NANGO=true and Nango credentials.";
          toast({
            title: "Could not start X connection",
            description: msg,
            variant: "destructive",
          });
          return;
        }
        openNangoConnect((sessionJson as { sessionToken: string }).sessionToken, {
          onConnect: async ({ connectionId, providerConfigKey }) => {
            const completeRes = await apiFetch("/api/social/twitter/nango/complete", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                connectionId,
                providerConfigKey,
                projectId: currentProjectId.trim() || undefined,
              }),
            });
            const completeJson = await completeRes.json().catch(() => ({}));
            if (!completeRes.ok) {
              const cmsg =
                nestHttpErrorMessage(completeJson) ?? "Could not save the connection.";
              toast({
                title: "X connection failed",
                description: cmsg,
                variant: "destructive",
              });
              return;
            }
            toast({
              title: options?.reconnect ? "Account reconnected!" : "Account connected!",
              description: options?.reconnect
                ? "Your X account has been reconnected successfully."
                : "Your X account has been connected.",
            });
            void loadConnections(currentProjectId || undefined).catch(() => {
              /* must not block; loadConnections can time out stats internally */
            });
          },
          onError: (message) => {
            toast({
              title: "X connection failed",
              description: message,
              variant: "destructive",
            });
          },
        });
        return;
      }

      const useTiktokNango =
        tiktokNangoEnabled !== null
          ? tiktokNangoEnabled
          : process.env.NEXT_PUBLIC_TIKTOK_USE_NANGO === "true";
      if (platform === "tiktok" && useTiktokNango) {
        const sessionRes = await apiFetch("/api/social/tiktok/nango/connect-session", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId: currentProjectId.trim() || undefined,
          }),
        });
        const sessionJson = await sessionRes.json().catch(() => ({}));
        if (!sessionRes.ok || !(sessionJson as { sessionToken?: string })?.sessionToken) {
          const msg =
            nestHttpErrorMessage(sessionJson) ??
            "Could not start Nango session. Ensure the server has TIKTOK_USE_NANGO=true and Nango credentials.";
          toast({
            title: "Could not start TikTok connection",
            description: msg,
            variant: "destructive",
          });
          return;
        }
        openNangoConnect((sessionJson as { sessionToken: string }).sessionToken, {
          onConnect: async ({ connectionId, providerConfigKey }) => {
            const completeRes = await apiFetch("/api/social/tiktok/nango/complete", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                connectionId,
                providerConfigKey,
                projectId: currentProjectId.trim() || undefined,
              }),
            });
            const completeJson = await completeRes.json().catch(() => ({}));
            if (!completeRes.ok) {
              const cmsg =
                nestHttpErrorMessage(completeJson) ?? "Could not save the connection.";
              toast({
                title: "TikTok connection failed",
                description: cmsg,
                variant: "destructive",
              });
              return;
            }
            toast({
              title: options?.reconnect ? "Account reconnected!" : "Account connected!",
              description: options?.reconnect
                ? "Your TikTok account has been reconnected successfully."
                : "Your TikTok account has been connected.",
            });
            void loadConnections(currentProjectId || undefined).catch(() => {
              /* must not block; loadConnections can time out stats internally */
            });
          },
          onError: (message) => {
            toast({
              title: "TikTok connection failed",
              description: message,
              variant: "destructive",
            });
          },
        });
        return;
      }

      const useInstagramNango =
        instagramNangoEnabled !== null
          ? instagramNangoEnabled
          : process.env.NEXT_PUBLIC_INSTAGRAM_USE_NANGO === "true";
      if (platform === "instagram" && useInstagramNango) {
        const sessionRes = await apiFetch("/api/social/instagram/nango/connect-session", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId: currentProjectId.trim() || undefined,
          }),
        });
        const sessionJson = await sessionRes.json().catch(() => ({}));
        if (!sessionRes.ok || !(sessionJson as { sessionToken?: string })?.sessionToken) {
          const msg =
            nestHttpErrorMessage(sessionJson) ??
            "Could not start Nango session. Ensure the server has INSTAGRAM_USE_NANGO=true and Nango credentials.";
          toast({
            title: "Could not start Instagram connection",
            description: msg,
            variant: "destructive",
          });
          return;
        }
        openNangoConnect((sessionJson as { sessionToken: string }).sessionToken, {
          onConnect: async ({ connectionId, providerConfigKey }) => {
            const completeRes = await apiFetch("/api/social/instagram/nango/complete", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                connectionId,
                providerConfigKey,
                projectId: currentProjectId.trim() || undefined,
              }),
            });
            const completeJson = await completeRes.json().catch(() => ({}));
            if (!completeRes.ok) {
              const cmsg =
                nestHttpErrorMessage(completeJson) ?? "Could not save the connection.";
              toast({
                title: "Instagram connection failed",
                description: cmsg,
                variant: "destructive",
              });
              return;
            }
            toast({
              title: options?.reconnect ? "Account reconnected!" : "Account connected!",
              description: options?.reconnect
                ? "Your Instagram account has been reconnected successfully."
                : "Your Instagram account has been connected.",
            });
            void loadConnections(currentProjectId || undefined).catch(() => {
              /* must not block; loadConnections can time out stats internally */
            });
          },
          onError: (message) => {
            toast({
              title: "Instagram connection failed",
              description: message,
              variant: "destructive",
            });
          },
        });
        return;
      }

      const authQs = currentProjectId.trim()
        ? `?projectId=${encodeURIComponent(currentProjectId.trim())}`
        : "";
      const response = await apiFetch(`/api/social/${platform}/auth${authQs}`, {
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

      const projectQs =
        connection.project_id && String(connection.project_id).trim()
          ? `?projectId=${encodeURIComponent(String(connection.project_id).trim())}`
          : "";
      const response = await apiFetch(
        `/api/social/${platform}/disconnect${projectQs}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${session.access_token}` },
        },
      );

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
  const connectedPlatforms = useMemo(
    () => connections.map((c) => c.platform),
    [connections],
  );

  // Active metric and time period
  const [activeMetric, setActiveMetric] = useState<ChartMetric>("followers");
  const [activeTimePeriod, setActiveTimePeriod] = useState<TimePeriod>("30d");
  const [selectedPlatformsForStats, setSelectedPlatformsForStats] = useState<SocialPlatform[]>([]);

  useEffect(() => {
    if (selectedPlatformsForStats.length === 0 && connectedPlatforms.length > 0) {
      setSelectedPlatformsForStats([...connectedPlatforms] as SocialPlatform[]);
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

  const chartStats = useMemo(
    () =>
      buildChartPlatformStats({
        allHistoricalStats,
        connections,
        latestByConnection: stats,
      }),
    [allHistoricalStats, connections, stats],
  );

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
            socialConnections={connections}
            latestStatsByConnection={stats}
            onPlatformSelectionChange={handlePlatformSelectionChange}
            onTimePeriodChange={handleTimePeriodChange}
            initialMetric={activeMetric}
            onMetricChange={setActiveMetric}
          />

          {/* Platform Details */}
          {hasConnections && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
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
                  const platform = connection.platform as SocialPlatform;
                  const baseStat = stats[connection.id];
                  const stat =
                    platform === "youtube"
                      ? enrichYoutubeStatForDetails(
                          baseStat,
                          allHistoricalStats.filter((s) => s.connection_id === connection.id),
                        )
                      : baseStat;
                  const pm = stat?.platform_metrics;
                  const pmEntries =
                    pm && typeof pm === "object"
                      ? Object.entries(pm as Record<string, unknown>).filter(
                          ([k]) => k !== "source",
                        )
                      : [];
                  const youtubeConnectionRows =
                    platform === "youtube" && pmEntries.length === 0
                      ? buildYoutubeConnectionDetailRows(connection, baseStat)
                      : [];
                  const ttVideos = tiktokVideosByConnection[connection.id] ?? [];
                  const revenueTooltip =
                    platform === "tiktok"
                      ? "Our estimate (not provided by TikTok at account level)"
                      : "Our estimate (not provided by X)";
                  return (
                    <details
                      key={connection.id}
                      className="group border-0 [&_summary::-webkit-details-marker]:hidden"
                    >
                      <summary className="px-6 py-4 flex items-center justify-between cursor-pointer list-none hover:bg-gray-50 transition-colors">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="p-2.5 bg-white rounded-xl shadow-sm border border-gray-100 shrink-0">
                            {platformIcons[platform]}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {connection.platform_username || platformNames[platform]}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {platformNames[platform]}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-6 sm:gap-8 shrink-0">
                          <div className="text-right hidden sm:block">
                            <p className="text-sm font-semibold">
                              {formatNumber(stat?.subscribers_count || 0)}
                            </p>
                            <p className="text-xs text-muted-foreground">Followers</p>
                          </div>
                          <div className="text-right hidden md:block">
                            <p className="text-sm font-semibold">
                              {formatNumber(stat?.total_videos || 0)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {PLATFORM_CONFIGS[platform]?.contentLabel || "Posts"}
                            </p>
                          </div>
                          <div className="text-right hidden lg:block">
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
                                  <p>{revenueTooltip}</p>
                                </TooltipContent>
                              </Tooltip>
                            ) : (
                              <p className="text-sm font-semibold">
                                {formatRevenue(stat?.estimated_revenue || 0)}
                              </p>
                            )}
                            <p className="text-xs text-muted-foreground">Revenue</p>
                          </div>
                          <ChevronDown className="h-4 w-4 text-gray-400 shrink-0 transition-transform group-open:rotate-180" />
                        </div>
                      </summary>
                      <div className="px-6 pb-4 pt-0 space-y-4 border-t border-gray-50 bg-gray-50/40">
                        {connection.connection_error && platform === "twitter" ? (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                            <p className="font-medium text-amber-900">X API notice</p>
                            <p className="mt-1 text-amber-900/90">{connection.connection_error}</p>
                            <p className="mt-2 text-amber-800/80">
                              Free tiers often block follower/post metrics. Upgrade the app in the X
                              developer portal or reconnect after enabling access.
                            </p>
                          </div>
                        ) : null}
                        {pmEntries.length > 0 ? (
                          <div>
                            <p className="text-xs font-medium text-gray-500 mb-2">
                              Native metrics (from the platform API)
                            </p>
                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                              {pmEntries.map(([k, v]) => (
                                <div key={k} className="flex justify-between gap-4 border-b border-gray-100/80 pb-1.5 last:border-0">
                                  <dt className="text-muted-foreground shrink-0">
                                    {formatPlatformMetricLabel(k)}
                                  </dt>
                                  <dd className="text-gray-900 text-right max-w-[70%] wrap-break-word">
                                    {formatPlatformMetricValue(v)}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          </div>
                        ) : null}
                        {pmEntries.length === 0 && youtubeConnectionRows.length > 0 ? (
                          <div>
                            <p className="text-xs font-medium text-gray-500 mb-2">
                              Your linked YouTube account
                            </p>
                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                              {youtubeConnectionRows.map((row, idx) => (
                                <div
                                  key={`yt-detail-${idx}-${row.label}`}
                                  className="flex justify-between gap-4 border-b border-gray-100/80 pb-1.5 last:border-0"
                                >
                                  <dt className="text-muted-foreground shrink-0">{row.label}</dt>
                                  <dd className="text-gray-900 text-right max-w-[70%] wrap-break-word break-all">
                                    {row.href ? (
                                      <a
                                        href={row.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-blue-600 hover:underline font-medium"
                                      >
                                        {row.value}
                                      </a>
                                    ) : (
                                      row.value
                                    )}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                            <p className="text-[11px] text-muted-foreground mt-3 leading-relaxed">
                              Follower and video counts update after a successful sync with YouTube.
                              If numbers stay at zero, refresh stats from the dashboard or check API
                              access in Google Cloud.
                            </p>
                          </div>
                        ) : null}
                        {pmEntries.length === 0 &&
                        youtubeConnectionRows.length === 0 &&
                        platform === "youtube" ? (
                          <p className="text-xs text-muted-foreground">
                            No channel details on file yet. Connect YouTube and run a stats refresh to
                            load metrics.
                          </p>
                        ) : null}
                        {platform === "tiktok" && ttVideos.length > 0 ? (
                          <div>
                            <p className="text-xs font-medium text-gray-500 mb-2">
                              Recent videos (by views)
                            </p>
                            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                              {ttVideos.map((v) => (
                                <div
                                  key={v.video_id}
                                  className="flex items-start gap-3 rounded-lg border border-gray-100 bg-white p-2 text-xs"
                                >
                                  {v.cover_url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={v.cover_url}
                                      alt=""
                                      className="h-12 w-9 rounded object-cover shrink-0"
                                    />
                                  ) : null}
                                  <div className="min-w-0 flex-1">
                                    <p className="font-medium text-gray-900 line-clamp-2">
                                      {v.title || "Video"}
                                    </p>
                                    <p className="text-muted-foreground mt-0.5">
                                      {formatNumber(v.view_count)} views · {formatNumber(v.like_count)}{" "}
                                      likes
                                    </p>
                                    {v.share_url ? (
                                      <a
                                        href={v.share_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[11px] text-blue-600 hover:underline mt-1 inline-flex items-center gap-0.5"
                                      >
                                        Open on TikTok
                                        <ArrowUpRight className="h-3 w-3" />
                                      </a>
                                    ) : null}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </details>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty State */}
          {!hasConnections && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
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
