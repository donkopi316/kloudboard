"use client";

import { useEffect, useState, createContext, useContext, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter, usePathname } from "next/navigation";
import { BoardPageLoadingShell } from "@/components/skeletons/board-page-loading-shell";
import { DashboardMainContentSkeleton } from "@/components/skeletons/dashboard-main-content-skeleton";
import { getBoardRouteLoadingVariant } from "@/hooks/use-board";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/dashboard-layout";
import { usePresence } from "@/hooks/use-presence";
import { UploadProvider } from "@/contexts/upload-context";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { useProjectsQuery } from "@/hooks/use-projects";
import { ActiveChatChannelProvider } from "@/contexts/active-chat-channel-context";
import { TasksProvider } from "@/contexts/tasks-context";
import { getCurrentUserId } from "@/lib/utils";
import { unlockAudioForPlayback } from "@/lib/notifications/notification-helpers";
import { ProjectProvider } from "@/contexts/project-context";
import {
  useProjectPermissions,
  ProjectPermissionsProvider,
} from "@/hooks/use-project-permissions";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  getIndependentProjectCreationEligibility,
  INDEPENDENT_PROJECT_FORBIDDEN_DESCRIPTION,
  INDEPENDENT_PROJECT_FORBIDDEN_TITLE,
} from "@/lib/project-creation-eligibility";

const OnboardingModal = dynamic(
  () => import("@/components/onboarding-modal").then((m) => ({ default: m.OnboardingModal })),
  { ssr: false }
);

const GlobalUploadPanel = dynamic(
  () =>
    import("@/components/drive/global-upload-panel").then((m) => ({
      default: m.GlobalUploadPanel,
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

const OnboardingChecklistWidget = dynamic(
  () =>
    import("@/components/onboarding-checklist").then((m) => ({
      default: m.OnboardingChecklistWidget,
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
  availability?: Record<string, { enabled: boolean; start: string; end: string }>;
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

/** Board route: match page skeleton so layout gate does not flash a spinner before BoardPageLoadingShell. */
function DashboardMainLoading({
  isBoardRoute,
  boardShellVariant,
}: {
  isBoardRoute: boolean;
  boardShellVariant: "kanban" | "dashboard";
}) {
  if (isBoardRoute) {
    return <BoardPageLoadingShell variant={boardShellVariant} />;
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DashboardMainContentSkeleton />
    </div>
  );
}

function readSavedProjectIdFromStorage(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem("selectedProjectId") ?? "";
  } catch {
    return "";
  }
}

function PermissionsGate({
  projectId,
  children,
}: {
  projectId: string;
  children: React.ReactNode;
}) {
  const permsResult = useProjectPermissions(projectId || null);

  return (
    <ProjectPermissionsProvider value={permsResult}>
      {children}
    </ProjectPermissionsProvider>
  );
}

function DashboardLayoutInner({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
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
  const [currentProjectId, setCurrentProjectId] = useState<string>(readSavedProjectIdFromStorage);
  const pathname = usePathname();
  const isBoardRoute = pathname === "/board";
  const boardShellVariant = useMemo(
    () => getBoardRouteLoadingVariant(currentProjectId || undefined),
    [currentProjectId],
  );
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isFirstProject, setIsFirstProject] = useState(true);
  const router = useRouter();
  const { toast } = useToast();
  const pendingInviteCheckDoneRef = useRef(false);
  const postJoinProjectsRefetchSentRef = useRef(false);
  const queryClient = useQueryClient();

  // Use React Query for projects — cached across navigations, instant on re-mount
  const {
    data: projectsData,
    isLoading: projectsLoading,
    isFetching: projectsFetching,
  } = useProjectsQuery(user?.id ?? null);

  const projects = (projectsData ?? []).map((p: any) => ({
    id: String(p.id),
    name: (p.name ?? "Untitled") as string,
    user_id: p.user_id,
    logo_url: p.logo_url ?? null,
  }));
  const hasProjects = projects.length > 0;
  const projectIdResolved =
    !hasProjects ||
    Boolean(
      currentProjectId &&
        projects.some((p: { id: string }) => p.id === currentProjectId),
    );
  const loading =
    authLoading ||
    (!!user && projectsLoading && projects.length === 0) ||
    (!!user && !projectsLoading && hasProjects && !projectIdResolved);

  // Derive currentProjectId and onboarding state from projects data.
  // Must re-run when the project list updates (e.g. after accepting an invite); a one-shot ref
  // would leave "Create your first project" open while React Query still had a stale empty cache.
  // Depend on `projectsData`, not mapped `projects`, to avoid re-running every render (new array ref from .map).
  useEffect(() => {
    if (!user || projectsLoading) return;

    if (!pendingInviteCheckDoneRef.current) {
      const pendingInvitation = localStorage.getItem("pendingInvitation");
      if (pendingInvitation) {
        pendingInviteCheckDoneRef.current = true;
        localStorage.removeItem("pendingInvitation");
        router.push(`/invite/${pendingInvitation}`);
        return;
      }
      pendingInviteCheckDoneRef.current = true;
    }

    const list = (projectsData ?? []).map((p: any) => ({
      id: String(p.id),
      name: (p.name ?? "Untitled") as string,
      user_id: p.user_id,
      logo_url: p.logo_url ?? null,
    }));

    const hasProfile = !!user?.user_metadata?.full_name;
    setIsFirstProject(list.length === 0 && !hasProfile);

    if (list.length === 0) {
      const joinedViaInvite =
        typeof sessionStorage !== "undefined" &&
        sessionStorage.getItem("joinedProjectViaInvite") === "1";
      if (joinedViaInvite) {
        if (!postJoinProjectsRefetchSentRef.current) {
          postJoinProjectsRefetchSentRef.current = true;
          void queryClient.invalidateQueries({ queryKey: ["projects"] });
        } else if (!projectsFetching) {
          try {
            sessionStorage.removeItem("joinedProjectViaInvite");
          } catch {
            // ignore
          }
          postJoinProjectsRefetchSentRef.current = false;
          setShowOnboarding(true);
        }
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

    const savedProjectId = localStorage.getItem("selectedProjectId");
    const initialProjectId =
      savedProjectId &&
        list.some((p: { id: string }) => p.id === savedProjectId)
        ? savedProjectId
        : list[0].id;

    setCurrentProjectId(initialProjectId);
    localStorage.setItem("selectedProjectId", initialProjectId);
  }, [user, projectsLoading, projectsFetching, projectsData, router, queryClient]);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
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

  const { isOnline, getUserPresence } = usePresence(currentProjectId, user?.id || "");

  if (authLoading) {
    return (
      <PresenceContext.Provider value={{ isOnline: () => false, getUserPresence: () => undefined }}>
        <UploadProvider>
          <DashboardLayout
            userEmail=""
            userName=""
            projects={[]}
            currentProjectId=""
          >
            <DashboardMainLoading
              isBoardRoute={isBoardRoute}
              boardShellVariant={boardShellVariant}
            />
          </DashboardLayout>
        </UploadProvider>
      </PresenceContext.Provider>
    );
  }

  const handleOnboardingComplete = async (projectId: string) => {
    const wasFirstProject = isFirstProject;

    try {
      // Invalidate and refetch the projects query so React Query cache is up to date
      await queryClient.invalidateQueries({ queryKey: ["projects"] });

      setCurrentProjectId(projectId);
      localStorage.setItem("selectedProjectId", projectId);

      window.dispatchEvent(
        new CustomEvent("projectChange", { detail: projectId }),
      );
    } catch (error) {
      console.error("Error handling onboarding complete:", error);
    }

    setShowOnboarding(false);

    if (wasFirstProject) {
      try { localStorage.removeItem("showDiscordHighlight"); } catch { }
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("showDiscordModal"));
      }, 800);
    }
  };

  const handleOnboardingClose = () => {
    if (!isFirstProject && projects.length > 0) {
      setShowOnboarding(false);
    }
  };

  return (
    <PresenceContext.Provider value={{ isOnline, getUserPresence }}>
      <UploadProvider>
        <TasksProvider currentUserId={user ? getCurrentUserId(user) : undefined}>
          <ActiveChatChannelProvider>
            <ProjectProvider
              initialProjectId={currentProjectId}
              initialProjects={projects}
            >
              <PermissionsGate projectId={currentProjectId}>
                <DashboardLayout
                  userEmail={user?.email || ""}
                  userName={user?.user_metadata?.full_name || ""}
                  projects={projects}
                  currentProjectId={currentProjectId}
                >
                  {loading ? (
                    <DashboardMainLoading
                      isBoardRoute={isBoardRoute}
                      boardShellVariant={boardShellVariant}
                    />
                  ) : (
                    children
                  )}
                </DashboardLayout>

                <OnboardingModal
                  open={showOnboarding}
                  onClose={isFirstProject ? undefined : handleOnboardingClose}
                  onComplete={handleOnboardingComplete}
                  isFirstProject={isFirstProject}
                />

                <GlobalUploadPanel />

                <SupportBubble />

                <OnboardingChecklistWidget
                  projectId={currentProjectId || ""}
                  isOwner={
                    isFirstProject ||
                    projects.length === 0 ||
                    !projects.some((p: { user_id?: string }) => p.user_id && user?.id && p.user_id !== user.id)
                  }
                />
                <ChatInboxToastListener />
              </PermissionsGate>
            </ProjectProvider>
          </ActiveChatChannelProvider>
        </TasksProvider>
      </UploadProvider>
    </PresenceContext.Provider>
  );
}

export default function DashboardLayoutWithAuth({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <DashboardLayoutInner>{children}</DashboardLayoutInner>
    </AuthProvider>
  );
}
