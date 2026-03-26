"use client";

import { useEffect, useState, createContext, useContext, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter, usePathname } from "next/navigation";
import { DashboardLayout } from "@/components/dashboard-layout";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { BetaGate } from "@/components/auth/beta-gate";
import { usePresence } from "@/hooks/use-presence";
import { apiFetch } from "@/lib/api-client";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { ActiveChatChannelProvider } from "@/contexts/active-chat-channel-context";
import { TasksProvider } from "@/contexts/tasks-context";
import { getCurrentUserId } from "@/lib/utils";
import { unlockAudioForPlayback } from "@/lib/notifications/notification-helpers";
import { useProjectsQuery } from "@/hooks/use-projects";
import { initPerformanceMetrics } from "@/lib/performance-metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  getIndependentProjectCreationEligibility,
  INDEPENDENT_PROJECT_FORBIDDEN_DESCRIPTION,
  INDEPENDENT_PROJECT_FORBIDDEN_TITLE,
} from "@/lib/project-creation-eligibility";

// Lazy-load non-critical UI to improve first load; behavior and props unchanged
const OnboardingModal = dynamic(
  () =>
    import("@/components/onboarding-modal").then((m) => ({
      default: m.OnboardingModal,
    })),
  { ssr: false },
);

const OnboardingChecklistWidget = dynamic(
  () =>
    import("@/components/onboarding-checklist").then((m) => ({
      default: m.OnboardingChecklistWidget,
    })),
  { ssr: false },
);

const SupportBubble = dynamic(
  () =>
    import("@/components/support-bubble").then((m) => ({
      default: m.SupportBubble,
    })),
  { ssr: false },
);

const ChatInboxToastListener = dynamic(
  () =>
    import("@/components/chat/chat-inbox-toast-listener").then((m) => ({
      default: m.ChatInboxToastListener,
    })),
  { ssr: false },
);

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
}

interface PresenceContextType {
  isOnline: (userId: string) => boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

const PresenceContext = createContext<PresenceContextType>({
  isOnline: () => false,
  getUserPresence: () => undefined,
});

export const usePresenceContext = () => useContext(PresenceContext);

interface DashboardLayoutInnerProps {
  children: React.ReactNode;
  initialProjects?: Array<{ id: string; name?: string;[key: string]: unknown }> | null;
  initialProjectId?: string | null;
}

function DashboardLayoutInner({ children, initialProjects, initialProjectId }: DashboardLayoutInnerProps) {
  const { user, loading: authLoading } = useAuth();
  const [projects, setProjects] = useState<any[]>(initialProjects ?? []);
  const audioUnlockedRef = useRef(false);

  useEffect(() => {
    if (audioUnlockedRef.current) return;
    const unlock = () => {
      if (audioUnlockedRef.current) return;
      audioUnlockedRef.current = true;
      unlockAudioForPlayback();
      document.removeEventListener("click", unlock);
      document.removeEventListener("touchstart", unlock);
      document.removeEventListener("keydown", unlock);
    };
    document.addEventListener("click", unlock, { once: true, capture: true });
    document.addEventListener("touchstart", unlock, { once: true, capture: true });
    document.addEventListener("keydown", unlock, { once: true, capture: true });
    return () => {
      document.removeEventListener("click", unlock);
      document.removeEventListener("touchstart", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, []);
  const [currentProjectId, setCurrentProjectId] = useState<string>(() => {
    if (initialProjectId && initialProjects?.some((p) => p.id === initialProjectId))
      return initialProjectId;
    return initialProjects?.[0]?.id ?? "";
  });
  const [loading, setLoading] = useState(() => !(initialProjects && initialProjects.length > 0));
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isFirstProject, setIsFirstProject] = useState(true);
  const [betaStatus, setBetaStatus] = useState<"loading" | "allowed" | "blocked">(
    "loading",
  );
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const isLoadingRef = useRef(false);
  const postJoinProjectsRefetchSentRef = useRef(false);
  const { tier, loading: permissionsLoading } = useProjectPermissionsContext();
  const isFreelancerTier = (tier as unknown as string) === "freelancer";
  const projectsQuery = useProjectsQuery(user?.id ?? null, initialProjects ?? null);

  // Freelancers: show the dashboard home (My Cards, Inbox, etc.) as the first page when they enter the app.
  // Do not redirect when they explicitly navigate to allowed pages (e.g. My Earnings at /economy).
  useEffect(() => {
    if (authLoading || permissionsLoading || !currentProjectId) return;
    if (!isFreelancerTier) return;
    if (!pathname.startsWith("/dashboard")) return;
    if (typeof window === "undefined") return;
    const key = "freelancer_landing_done";
    if (pathname === "/dashboard") {
      sessionStorage.setItem(key, "1");
      return;
    }
    // Allow freelancers to stay on My Earnings and other explicit nav targets
    if (pathname === "/economy") return;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    router.replace("/dashboard");
  }, [
    authLoading,
    permissionsLoading,
    currentProjectId,
    isFreelancerTier,
    pathname,
    router,
  ]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login");
      return;
    }

    if (
      !user?.user_metadata?.betaData ||
      user.user_metadata.betaData.notified !== true
    ) {
      setBetaStatus("blocked");
      setLoading(false);
      return;
    }

    setBetaStatus("allowed");

    const pendingInvitation = localStorage.getItem("pendingInvitation");
    if (pendingInvitation) {
      localStorage.removeItem("pendingInvitation");
      router.push(`/invite/${pendingInvitation}`);
    }
  }, [authLoading, router, user]);

  useEffect(() => {
    if (!projectsQuery.data) return;
    const projectsData = projectsQuery.data;

    setProjects(projectsData);
    setIsFirstProject(projectsData.length === 0);

    // Do not show "Create New Project" when the user just accepted an invite; cache may still be empty until refetch.
    const joinedViaInvite =
      typeof sessionStorage !== "undefined" &&
      sessionStorage.getItem("joinedProjectViaInvite") === "1";
    if (projectsData.length === 0) {
      if (joinedViaInvite) {
        if (!postJoinProjectsRefetchSentRef.current) {
          postJoinProjectsRefetchSentRef.current = true;
          void projectsQuery.refetch();
        } else if (!projectsQuery.isFetching) {
          try {
            sessionStorage.removeItem("joinedProjectViaInvite");
          } catch {
            // ignore
          }
          postJoinProjectsRefetchSentRef.current = false;
          setShowOnboarding(true);
        }
        setLoading(false);
        return;
      }
      postJoinProjectsRefetchSentRef.current = false;
      setShowOnboarding(true);
      return;
    }

    postJoinProjectsRefetchSentRef.current = false;
    try {
      sessionStorage.removeItem("joinedProjectViaInvite");
    } catch {
      // ignore
    }

    setShowOnboarding(false);

    const savedProjectId =
      initialProjectId &&
        projectsData.some((p: { id: string }) => p.id === initialProjectId)
        ? initialProjectId
        : localStorage.getItem("selectedProjectId");
    const resolvedProjectId =
      savedProjectId &&
        projectsData.some((p: { id: string }) => p.id === savedProjectId)
        ? savedProjectId
        : projectsData[0].id;

    setCurrentProjectId(resolvedProjectId);
    localStorage.setItem("selectedProjectId", resolvedProjectId);
    window.dispatchEvent(
      new CustomEvent("projectChange", { detail: resolvedProjectId }),
    );
    try {
      document.cookie = `selectedProjectId=${encodeURIComponent(
        resolvedProjectId,
      )}; path=/; SameSite=Lax`;
    } catch {
      // ignore cookie errors
    }
    setLoading(false);
  }, [projectsQuery.data, projectsQuery.isFetching, projectsQuery.refetch, initialProjectId]);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
      try {
        document.cookie = `selectedProjectId=${encodeURIComponent(
          newProjectId,
        )}; path=/; SameSite=Lax`;
      } catch {
        // ignore cookie errors
      }
    };

    const handleCreateProject = () => {
      void (async () => {
        const userId = getCurrentUserId(user);
        if (!userId) return;
        const supabase = createClient();
        const eligibility = await getIndependentProjectCreationEligibility(supabase, userId);
        if (!eligibility.allowed) {
          if (eligibility.reason === "member_only") {
            toast({
              title: INDEPENDENT_PROJECT_FORBIDDEN_TITLE,
              description: INDEPENDENT_PROJECT_FORBIDDEN_DESCRIPTION,
              variant: "destructive",
            });
          } else {
            toast({
              title: "Error",
              description: eligibility.message ?? "Could not verify workspace permissions.",
              variant: "destructive",
            });
          }
          return;
        }
        setIsFirstProject(false);
        setShowOnboarding(true);
      })();
    };

    window.addEventListener("projectChange", handleProjectChange);
    window.addEventListener("createProject", handleCreateProject);
    return () => {
      window.removeEventListener("projectChange", handleProjectChange);
      window.removeEventListener("createProject", handleCreateProject);
    };
  }, [user, toast]);

  const { isOnline, getUserPresence } = usePresence(
    currentProjectId,
    user?.id || "",
  );

  useEffect(() => {
    initPerformanceMetrics();
  }, []);

  // Do not render children until auth has resolved — otherwise pages see authUser=null and redirect to login before session is restored
  if (authLoading) {
    return (
      <PresenceContext.Provider
        value={{ isOnline: () => false, getUserPresence: () => undefined }}
      >
        <DashboardLayout
          userEmail=""
          userName=""
          userAvatarUrl=""
          projects={[]}
          currentProjectId=""
        >
          <div className="flex-1 p-6 space-y-6">
            <div className="space-y-2">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-4 w-48" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-24 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-64 rounded-xl" />
          </div>
        </DashboardLayout>
      </PresenceContext.Provider>
    );
  }

  const handleOnboardingComplete = async (projectId: string) => {
    try {
      const res = await apiFetch("/api/projects");
      if (res.ok) {
        const json = (await res.json()) as { projects?: unknown[] } | unknown[];
        const projectsData = Array.isArray(json) ? json : (json as { projects?: unknown[] })?.projects ?? [];
        if (projectsData.length) {
          setProjects(projectsData);
          setCurrentProjectId(projectId);
          localStorage.setItem("selectedProjectId", projectId);

          window.dispatchEvent(
            new CustomEvent("projectChange", { detail: projectId }),
          );
        }
      }
    } catch (error) {
      console.error("Error handling onboarding complete:", error);
    }

    setShowOnboarding(false);
  };

  const handleOnboardingClose = () => {
    if (!isFirstProject) {
      setShowOnboarding(false);
    }
  };

  return (
    <PresenceContext.Provider value={{ isOnline, getUserPresence }}>
      <TasksProvider
        currentUserId={user ? getCurrentUserId(user) : undefined}
      >
        <ActiveChatChannelProvider>
          <BetaGate userEmail={user?.email}>
            <DashboardLayout
              userEmail={user?.email || ""}
              userName={user?.user_metadata?.full_name || ""}
              userAvatarUrl={user?.user_metadata?.avatar_url || ""}
              projects={projects}
              currentProjectId={currentProjectId}
            >
              {children}
            </DashboardLayout>

            {/* Onboarding */}
            {betaStatus === "allowed" && (
              <OnboardingModal
                open={showOnboarding}
                onClose={isFirstProject ? undefined : handleOnboardingClose}
                onComplete={handleOnboardingComplete}
                isFirstProject={isFirstProject}
              />
            )}
          </BetaGate>

          <SupportBubble />

          {betaStatus === "allowed" && (
            <OnboardingChecklistWidget
              projectId={currentProjectId || ""}
              isOwner={
                isFirstProject ||
                projects.length === 0 ||
                !projects.some(
                  (p: { user_id?: string }) =>
                    p.user_id && user?.id && p.user_id !== user.id,
                )
              }
            />
          )}
          {betaStatus === "allowed" && <ChatInboxToastListener />}
        </ActiveChatChannelProvider>
      </TasksProvider>
    </PresenceContext.Provider>
  );
}

interface DashboardLayoutClientProps {
  children: React.ReactNode;
  initialUser?: any | null;
  initialProjects?: Array<{ id: string; name?: string;[key: string]: unknown }> | null;
  initialProjectId?: string | null;
}

export default function DashboardLayoutClient({
  children,
  initialUser,
  initialProjects,
  initialProjectId,
}: DashboardLayoutClientProps) {
  return (
    <AuthProvider initialUser={initialUser}>
      <DashboardLayoutInner
        initialProjects={initialProjects}
        initialProjectId={initialProjectId}
      >
        {children}
      </DashboardLayoutInner>
    </AuthProvider>
  );
}

