"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";

import { lazy, Suspense } from "react";
import { apiFetch, nestHttpErrorMessage } from "@/lib/api-client";
import { useRouter, useSearchParams } from "next/navigation";
import { BarChart3, Home } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

import {
  PageLayout,
  PageNavbar,
  PageContent,
} from "@/components/page-layout";
import { ConnectSocialsModal } from "@/components/dashboard/connect-socials-modal";
import {
  SocialConnection,
  SocialChannelStats,
  SocialPlatform,
  ALL_PLATFORMS,
  PLATFORM_CONFIGS,
  SOCIAL_STATS_REFRESH_PLATFORMS,
} from "@/lib/types/social.types";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useAuth } from "@/contexts/auth-context";
import { DashboardHomeView } from "@/components/dashboard/dashboard-home-view";
import { useKanbanData, useInvalidateKanban } from "@/hooks/use-kanban-data";
import { useSocialConnections } from "@/hooks/use-social-connections";
import { buildChartPlatformStats } from "@/lib/social/build-chart-platform-stats";
import { dispatchSocialChannelStatsUpdated } from "@/lib/social/stats-events";
import { useNotificationsApi } from "@/hooks/use-notifications-api";
import { resolveSocialOAuthErrorToast } from "@/lib/social-oauth-error-toast";
import { openNangoConnect, openYoutubeNangoConnect } from "@/lib/youtube-nango-connect";

const AnalyticsEmbed = lazy(() =>
  import("@/app/(dashboard)/analytics/page").then((mod) => ({ default: mod.AnalyticsEmbed }))
);

/** POST /api/social/stats/:platform — include project so the backend picks the right social_connections row. */
function socialStatsRefreshUrl(platform: SocialPlatform, projectId: string, twitterForce: boolean): string {
  const params = new URLSearchParams();
  if (twitterForce && platform === "twitter") params.set("force", "true");
  const trimmed = projectId.trim();
  if (trimmed) params.set("projectId", trimmed);
  const q = params.toString();
  return `/api/social/stats/${platform}${q ? `?${q}` : ""}`;
}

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
  const [refreshingPlatform, setRefreshingPlatform] = useState<SocialPlatform | null>(
    null,
  );
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [initialFetchDone, setInitialFetchDone] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [deadlineReminderNotifications, setDeadlineReminderNotifications] = useState<
    Array<{ id: string; read?: boolean; title: string; message: string; link?: string; metadata?: { video_id?: string }; created_at: string }>
  >([]);
  const [dismissedInboxIds, setDismissedInboxIds] = useState<Set<string>>(() => new Set());
  /** Server Nango status — null until first fetch (falls back to env). */
  const [youtubeNangoEnabled, setYoutubeNangoEnabled] = useState<boolean | null>(null);
  const [twitterNangoEnabled, setTwitterNangoEnabled] = useState<boolean | null>(null);
  const [tiktokNangoEnabled, setTiktokNangoEnabled] = useState<boolean | null>(null);
  const [instagramNangoEnabled, setInstagramNangoEnabled] = useState<boolean | null>(null);

  const INBOX_DISMISSED_STORAGE_KEY = "kloud-inbox-dismissed";

  const { user: authUser, loading: authLoading } = useAuth();
  const { can, loading: permissionsLoading, isOwner, tier } = useProjectPermissionsContext();
  const isFreelancerTier = (tier as unknown as string) === "freelancer";
  const isAdminTier = (tier as unknown as string) === "admin";

  const canSeeAnalytics =
    !!authUser &&
    (!isFreelancerTier &&
      tier !== "guest" &&
      tier !== null &&
      (isOwner || can("dashboard_view_analytics")));

  const kanbanQuery = useKanbanData(currentProjectId);
  const kanbanStages = kanbanQuery.data?.stages ?? [];
  const kanbanVideos = (kanbanQuery.data?.videos ?? []) as KanbanVideo[];
  const completedVideos = (kanbanQuery.data?.archivedVideos ?? []) as KanbanVideo[];
  const kanbanLoading = kanbanQuery.isLoading;
  const invalidateKanban = useInvalidateKanban();

  const connectionsQuery = useSocialConnections({
    enabled: canSeeAnalytics,
    projectId: currentProjectId,
  });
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
          : (isOwner || can("dashboard_view_analytics"));


  const handleConnect = async (
    platform: SocialPlatform,
    options?: { reconnect?: boolean },
  ) => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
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
            void refetchConnections().catch(() => {
              /* refetch must not block Nango close; errors are non-fatal */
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
            void refetchConnections().catch(() => {
              /* refetch must not block Nango close; errors are non-fatal */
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
            void refetchConnections().catch(() => {
              /* refetch must not block Nango close; errors are non-fatal */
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
            void refetchConnections().catch(() => {
              /* refetch must not block Nango close; errors are non-fatal */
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
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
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
              refetchConnections();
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

  useEffect(() => {
    if (!canSeeAnalytics || !authUser) return;
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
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
  }, [canSeeAnalytics, authUser, supabase]);

  const fetchStatsForPlatform = useCallback(
    async (platform: SocialPlatform) => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return false;

        const response = await apiFetch(socialStatsRefreshUrl(platform, currentProjectId, false), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });

        if (response.ok) dispatchSocialChannelStatsUpdated();
        return response.ok;
      } catch (error) {
        console.error(`Error fetching stats for ${platform}:`, error);
        return false;
      }
    },
    [supabase, currentProjectId],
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
      const errorDescription = searchParams.get("error_description");
      const oauthPlatform = searchParams.get("oauth_platform");
      window.opener.postMessage(
        {
          type: "oauth-result",
          error: decodeURIComponent(error),
          ...(errorDescription
            ? { errorDescription: decodeURIComponent(errorDescription) }
            : {}),
          ...(oauthPlatform
            ? { oauthPlatform: decodeURIComponent(oauthPlatform) }
            : {}),
        },
        window.location.origin
      );
    }
    window.close();
  }, [searchParams]);

  // Handle YouTube OAuth callback redirect
  useEffect(() => {
    const youtubeConnected = searchParams.get("youtube_connected");
    if (youtubeConnected === "true") {
      let reconnect = false;
      try {
        if (typeof sessionStorage !== "undefined") {
          reconnect = sessionStorage.getItem("kloud-oauth-reconnect") === "1";
          sessionStorage.removeItem("kloud-oauth-reconnect");
        }
      } catch {
        /* ignore */
      }
      toast({
        title: reconnect ? "YouTube reconnected!" : "YouTube connected!",
        description: reconnect
          ? "Your YouTube account has been reconnected successfully."
          : "Your YouTube channel has been successfully connected.",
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
      let reconnect = false;
      try {
        if (typeof sessionStorage !== "undefined") {
          reconnect = sessionStorage.getItem("kloud-oauth-reconnect") === "1";
          sessionStorage.removeItem("kloud-oauth-reconnect");
        }
      } catch {
        /* ignore */
      }
      toast({
        title: reconnect ? "X (Twitter) reconnected!" : "X (Twitter) connected!",
        description: reconnect
          ? "Your X (Twitter) account has been reconnected successfully."
          : "Your X (Twitter) account has been successfully connected.",
      });
      refetchConnections().then(() => {
        fetchStatsForPlatform("twitter");
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
    if (twitterConnected === "false" && searchParams.get("error")) {
      const errCode = searchParams.get("error") || "";
      const rawDesc = searchParams.get("error_description");
      let description = rawDesc?.trim() ?? "";
      if (!description) {
        if (errCode === "token_exchange_failed") {
          description =
            "X could not complete sign-in (often redirect_uri mismatch: add your exact backend callback URL in the X Developer Portal, e.g. …/api/social/twitter/callback).";
        } else if (errCode === "invalid_state") {
          description =
            "Sign-in expired or was interrupted. Close any extra windows and tap Reconnect or Connect again.";
        } else if (errCode === "not_configured") {
          description =
            "X connection is not configured on the server (missing TWITTER_CLIENT_ID / TWITTER_CLIENT_SECRET).";
        } else {
          description =
            "Something went wrong connecting your X account. Please try Reconnect or contact support.";
        }
      }
      if (description.length > 320) {
        description = `${description.slice(0, 317)}…`;
      }
      toast({
        title: "X (Twitter) connection failed",
        description,
        variant: "destructive",
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
  }, [searchParams, refetchConnections, fetchStatsForPlatform, router, toast]);

  useEffect(() => {
    // Same-window OAuth (e.g. oauth-closing.html → /dashboard?social_connected=false&error=…)
    if (
      searchParams.get("social_connected") === "false" &&
      searchParams.get("error")
    ) {
      const { title, description } = resolveSocialOAuthErrorToast({
        errorCode: searchParams.get("error") || "",
        errorDescription: searchParams.get("error_description"),
        oauthPlatform: searchParams.get("oauth_platform"),
      });
      toast({
        title,
        description,
        variant: "destructive",
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }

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
      let reconnect = false;
      try {
        if (typeof sessionStorage !== "undefined") {
          reconnect = sessionStorage.getItem("kloud-oauth-reconnect") === "1";
          sessionStorage.removeItem("kloud-oauth-reconnect");
        }
      } catch {
        /* ignore */
      }
      toast({
        title: reconnect ? "Account reconnected!" : "Account connected!",
        description: reconnect
          ? `Your ${displayName} account has been reconnected successfully. Fetching stats...`
          : `Your ${displayName} account has been connected. Fetching stats...`,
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

      const projectQs =
        connection.project_id && String(connection.project_id).trim()
          ? `?projectId=${encodeURIComponent(String(connection.project_id).trim())}`
          : "";
      const response = await apiFetch(
        `/api/social/${platform}/disconnect${projectQs}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        },
      );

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
      dispatchSocialChannelStatsUpdated();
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

      const url = socialStatsRefreshUrl(platform, currentProjectId, platform === "twitter");
      const response = await apiFetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const responseData = (await response.json().catch(() => ({}))) as {
        message?: string | string[];
        twitterPartialMetrics?: boolean;
      };
      console.log(`[Social Refresh] Response ${response.status}:`, responseData);

      if (!response.ok) {
        const rawMsg = responseData?.message;
        const msg = Array.isArray(rawMsg) ? rawMsg.join(" ") : (rawMsg ?? "");
        if (response.status === 401) {
          toast({
            title: `Could not refresh ${displayName}`,
            description:
              msg ||
              "Sign in again, or disconnect and reconnect this channel if the problem continues.",
            variant: "destructive",
          });
        } else if (response.status === 503) {
          toast({
            title: "Service temporarily unavailable",
            description: "Please try again in a moment.",
            variant: "destructive",
          });
        } else if (response.status === 403 && platform === "twitter") {
          toast({
            title: `X (Twitter) stats blocked`,
            description:
              msg ||
              "X denied this request. Check developer console access and credits, then reconnect.",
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
        if (platform === "twitter" && responseData.twitterPartialMetrics) {
          toast({
            title: "X profile updated",
            description:
              "Follower and post counts are still unavailable from X for this app. Check API access in the X developer console, then reconnect.",
            variant: "destructive",
          });
        } else {
          toast({
            title: "Stats updated",
            description: `${displayName} stats refreshed.`,
          });
        }
        dispatchSocialChannelStatsUpdated();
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
    const platformsToRefresh = [
      ...new Set(
        connections
          .filter((c) =>
            SOCIAL_STATS_REFRESH_PLATFORMS.includes(c.platform as SocialPlatform),
          )
          .map((c) => c.platform as SocialPlatform),
      ),
    ];
    const failed: string[] = [];
    const succeeded: string[] = [];
    let xPartialMetrics = false;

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

      if (platformsToRefresh.length === 0) {
        toast({
          title: "Nothing to refresh",
          description: "Connect YouTube, X, TikTok, or Instagram to sync stats.",
        });
        setRefreshingAll(false);
        return;
      }

      await Promise.all(
        platformsToRefresh.map(async (platform) => {
          const label = PLATFORM_CONFIGS[platform]?.name ?? platform;
          try {
            const url = socialStatsRefreshUrl(platform, currentProjectId, platform === "twitter");
            const response = await apiFetch(url, {
              method: "POST",
              headers: { Authorization: `Bearer ${session.access_token}` },
            });
            const data = (await response.json().catch(() => ({}))) as {
              message?: string | string[];
              twitterPartialMetrics?: boolean;
            };
            if (response.ok) {
              if (platform === "twitter" && data.twitterPartialMetrics) xPartialMetrics = true;
              succeeded.push(label);
            } else {
              const m = Array.isArray(data.message) ? data.message.join(" ") : data.message;
              failed.push(m ? `${label}: ${m}` : label);
            }
          } catch {
            failed.push(label);
          }
        }),
      );

      await refetchConnections();

      if (succeeded.length > 0) {
        dispatchSocialChannelStatsUpdated();
      }

      if (failed.length > 0) {
        toast({
          title: failed.length === platformsToRefresh.length ? "Refresh failed" : "Some stats could not be refreshed",
          description:
            failed.length === platformsToRefresh.length
              ? failed.join(" · ")
              : `${failed.join(", ")}`,
          variant: "destructive",
        });
      } else if (succeeded.length > 0) {
        if (xPartialMetrics) {
          toast({
            title: "Stats partially updated",
            description: `${succeeded.join(", ")} refreshed. X follower/post counts may still be unavailable — check API access in the X developer console.`,
            variant: "destructive",
          });
        } else {
          toast({ title: "Stats updated", description: `${succeeded.join(", ")} refreshed.` });
        }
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

  const chartStats = useMemo(
    () =>
      buildChartPlatformStats({
        allHistoricalStats,
        connections,
        latestByConnection: stats,
      }),
    [allHistoricalStats, connections, stats],
  );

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


  const homeTab = searchParams.get("tab") === "analytics" ? "analytics" as const : "overview" as const;

  const homeTabToggle = (
    <div className="flex items-center gap-0.5 rounded-lg bg-gray-100 p-0.5">
      <button
        onClick={() => router.replace("/dashboard", { scroll: false })}
        className={cn(
          "flex items-center gap-1.5 h-7 px-3 rounded-md text-[12px] font-medium transition-all",
          homeTab === "overview"
            ? "bg-white text-gray-900 shadow-sm"
            : "text-gray-500 hover:text-gray-700"
        )}
      >
        <Home className="h-3.5 w-3.5" />
        Overview
      </button>
      <button
        onClick={() => router.replace("/dashboard?tab=analytics", { scroll: false })}
        className={cn(
          "flex items-center gap-1.5 h-7 px-3 rounded-md text-[12px] font-medium transition-all",
          homeTab === "analytics"
            ? "bg-white text-gray-900 shadow-sm"
            : "text-gray-500 hover:text-gray-700"
        )}
      >
        <BarChart3 className="h-3.5 w-3.5" />
        Analytics
      </button>
    </div>
  );

  if (homeTab === "analytics") {
    return (
      <PageLayout>
        <PageNavbar title={homeTabToggle} />
        <Suspense fallback={<div className="flex-1 flex items-center justify-center text-sm text-gray-400">Loading...</div>}>
          <AnalyticsEmbed />
        </Suspense>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar
        title={homeTabToggle}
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
          hasAdminView={hasAdminView}
          chartStats={chartStats}
          connectedPlatforms={connectedPlatforms as SocialPlatform[]}
          socialLoading={loading}
          connections={connections}
          stats={stats}

          onConnectPlatform={() => setShowConnectModal(true)}
        />
      </PageContent>

      <ConnectSocialsModal
        open={showConnectModal}
        onClose={() => setShowConnectModal(false)}
        connections={connections}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
        onRefreshStats={handleRefreshPlatform}
        refreshingStatsPlatform={refreshingPlatform}
        onRefreshAllStats={handleRefreshAll}
        refreshingAllStats={refreshingAll}
      />
    </PageLayout>
  );
}
