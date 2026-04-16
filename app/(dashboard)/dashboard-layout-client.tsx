"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter, usePathname } from "next/navigation";
import { BoardPageLoadingShell } from "@/components/skeletons/board-page-loading-shell";
import { DashboardMainContentSkeleton } from "@/components/skeletons/dashboard-main-content-skeleton";
import { getBoardRouteLoadingVariant, useBoard } from "@/hooks/use-board";
import { useProjectDetails } from "@/hooks/use-project-details";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/dashboard-layout";
import { usePresence } from "@/hooks/use-presence";
import { UploadProvider } from "@/contexts/upload-context";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { useProjectsQuery, type Project } from "@/hooks/use-projects";
import { ActiveChatChannelProvider } from "@/contexts/active-chat-channel-context";
import { VoiceChannelProvider, useVoiceChannel } from "@/contexts/voice-channel-context";
import { DMCallProvider, useDMCall } from "@/contexts/dm-call-context";
import { IncomingCallModal } from "@/components/chat/incoming-call-modal";
import { OutgoingCallOverlay } from "@/components/chat/outgoing-call-overlay";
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
import { useTeamMembers, useTeamData } from "@/hooks/use-team-members";
import { useTemplates } from "@/hooks/use-templates";
import { useKanbanData } from "@/hooks/use-kanban-data";
import { useSocialConnections } from "@/hooks/use-social-connections";
import { useAccountProfile } from "@/hooks/use-account-profile";
import { useDriveFiles, usePrefetchDriveSections } from "@/hooks/use-drive-files";
import { useProjectTeamFull } from "@/hooks/use-project-team";
import { prefetchChatChannels } from "@/lib/chat/prefetch-channels";
import { useCalendarData } from "@/hooks/use-calendar-data";
import {
  subDays,
  addDays,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  startOfDay,
  endOfDay,
} from "date-fns";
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


const ChatInboxToastListener = dynamic(
  () =>
    import("@/components/chat/chat-inbox-toast-listener").then((m) => ({
      default: m.ChatInboxToastListener,
    })),
  { ssr: false },
);

import { PresenceContext, usePresenceContext } from "@/contexts/presence-context";
export { usePresenceContext };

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

function DMCallOverlays({ projectId }: { projectId: string }) {
  const { callState, activeCall, callerName, recipientName, acceptCall, declineCall, cancelCall } = useDMCall();
  const { connectedChannelId, leaveChannel } = useVoiceChannel();
  const { data: teamMembers = [] } = useProjectTeamFull(projectId);

  // Resolve caller name from team members if not set
  const resolvedCallerName = callerName || (() => {
    if (!activeCall?.caller_id) return "Unknown";
    const m = teamMembers.find((t: any) => t.user_id === activeCall.caller_id);
    return m?.full_name || m?.email?.split("@")[0] || "Unknown";
  })();

  const resolvedCallerAvatar = activeCall?.caller_id
    ? teamMembers.find((t: any) => t.user_id === activeCall.caller_id)?.avatar_url || undefined
    : undefined;

  const resolvedRecipientAvatar = activeCall?.recipient_id
    ? teamMembers.find((t: any) => t.user_id === activeCall.recipient_id)?.avatar_url || undefined
    : undefined;

  if (callState === "ringing-incoming") {
    return (
      <IncomingCallModal
        callerName={resolvedCallerName}
        callerAvatar={resolvedCallerAvatar}
        onAccept={async () => { if (connectedChannelId) await leaveChannel(); acceptCall(projectId); }}
        onDecline={() => declineCall(projectId)}
      />
    );
  }

  if (callState === "ringing-outgoing") {
    return (
      <OutgoingCallOverlay
        recipientName={recipientName || "Unknown"}
        recipientAvatar={resolvedRecipientAvatar}
        onCancel={() => cancelCall(projectId)}
      />
    );
  }

  return null;
}

interface DashboardLayoutInnerProps {
  children: React.ReactNode;
  initialProjects?: Project[] | null;
}

function DashboardLayoutInner({ children, initialProjects }: DashboardLayoutInnerProps) {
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
  } = useProjectsQuery(user?.id ?? null, initialProjects);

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

  // Redirect to login if not authenticated.
  // Also redirect immediately (without waiting for auth to finish) if there are
  // no Supabase session cookies — avoids flashing the branded loading screen.
  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
      return;
    }
    if (authLoading && !user) {
      const hasSessionCookie = document.cookie.split(";").some((c) => c.trim().startsWith("sb-"));
      if (!hasSessionCookie) {
        router.push("/login");
      }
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

  // Preload heavy JS chunks so dynamic imports resolve instantly on navigation
  useEffect(() => {
    void import("@/components/videos/kanban-board");
    void import("@/components/chat/chat-layout");
    void import("@/components/board/board-dashboard");
  }, []);

  // --- Data prefetching strategy ---
  // Phase 1 (immediate): dashboard page data + shared essentials
  // Phase 2 (after 2s): everything else for instant tab switches
  const { can: layoutCan } = useProjectPermissions(currentProjectId || null);
  useTeamMembers(currentProjectId);
  useBoard(currentProjectId || undefined);
  useProjectDetails(currentProjectId || null);
  const savedBoardId = useMemo(() => {
    if (!currentProjectId || typeof window === "undefined") return undefined;
    const isDashboard = localStorage.getItem(`boardView_${currentProjectId}`) === "dashboard";
    if (isDashboard) return undefined;
    return localStorage.getItem(`selectedBoardId_${currentProjectId}`) || undefined;
  }, [currentProjectId]);
  useKanbanData(currentProjectId || "", {
    enabled: !!currentProjectId,
    boardId: savedBoardId,
  });
  useSocialConnections({
    projectId: currentProjectId || undefined,
    enabled: !!currentProjectId,
  });
  useAccountProfile();

  // Phase 2: defer remaining prefetches until after first paint (requestIdleCallback)
  const [deferredReady, setDeferredReady] = useState(false);
  useEffect(() => {
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(() => setDeferredReady(true));
      return () => cancelIdleCallback(id);
    }
    // Fallback: next frame
    const raf = requestAnimationFrame(() => setDeferredReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useTeamData(deferredReady ? currentProjectId : null);
  useTemplates(deferredReady ? currentProjectId : null);
  useDriveFiles(deferredReady ? currentProjectId || null : null);
  usePrefetchDriveSections(deferredReady ? currentProjectId || null : null);
  useProjectTeamFull(currentProjectId || null);

  // Prefetch chat channels into the in-memory cache (Phase 1 — warm the
  // cache early so the chat page doesn't show an empty list for seconds).
  useEffect(() => {
    if (currentProjectId && user?.id) {
      void prefetchChatChannels(currentProjectId, user.id);
    }
  }, [currentProjectId, user?.id]);

  // Calendar prefetch (deferred)
  const calendarCanViewEconomy = layoutCan("page_economy") && layoutCan("economy_view_overview");
  const calendarDateRange = useMemo(() => {
    const now = new Date();
    const savedView = typeof window !== "undefined"
      ? localStorage.getItem("calendarView") ?? "month"
      : "month";
    let rangeStart: Date;
    let rangeEnd: Date;
    switch (savedView) {
      case "week":
        rangeStart = subDays(startOfWeek(now), 7);
        rangeEnd = addDays(endOfWeek(now), 7);
        break;
      case "day":
        rangeStart = subDays(startOfDay(now), 7);
        rangeEnd = addDays(endOfDay(now), 7);
        break;
      case "month":
      default:
        rangeStart = subDays(startOfMonth(now), 7);
        rangeEnd = addDays(endOfMonth(now), 7);
        break;
    }
    return { from: rangeStart.toISOString(), to: rangeEnd.toISOString() };
  }, []);
  const calendarDefaultFilters = useMemo(() => ({
    videos: true,
    meetings: true,
    reminders: true,
    expenses: false,
    subscriptions: true,
  }), []);
  useCalendarData(deferredReady ? currentProjectId || null : null, calendarDefaultFilters, calendarCanViewEconomy, calendarDateRange);

  const loading =
    authLoading ||
    (!!user && projectsLoading && projects.length === 0) ||
    (!!user && !projectsLoading && hasProjects && !projectIdResolved);

  const { isOnline, getUserPresence } = usePresence(currentProjectId, user?.id || "");

  if (authLoading || (!authLoading && !user)) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#fafbfc]">
        <div className="flex flex-col items-center gap-5">
          <img
            src="/logo.png"
            alt="kloudboard"
            width={48}
            height={48}
            className="animate-[breathe_2s_ease-in-out_infinite]"
          />
          <div className="h-1 w-32 rounded-full bg-gray-200 overflow-hidden">
            <div className="h-full w-full rounded-full bg-[#2563EB] animate-[loading-bar_1.5s_ease-in-out_infinite]" />
          </div>
        </div>
        <style>{`
          @keyframes breathe {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.7; transform: scale(0.95); }
          }
          @keyframes loading-bar {
            0% { transform: translateX(-100%); }
            50% { transform: translateX(0%); }
            100% { transform: translateX(100%); }
          }
        `}</style>
      </div>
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
          <VoiceChannelProvider projectId={currentProjectId}>
          <DMCallProvider projectId={currentProjectId} userId={user ? getCurrentUserId(user) : null}>
            <DMCallOverlays projectId={currentProjectId} />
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

                <ChatInboxToastListener />
              </PermissionsGate>
            </ProjectProvider>
          </DMCallProvider>
          </VoiceChannelProvider>
          </ActiveChatChannelProvider>
        </TasksProvider>
      </UploadProvider>
    </PresenceContext.Provider>
  );
}

interface DashboardLayoutWithAuthProps {
  children: React.ReactNode;
  initialUser?: any | null;
  initialProjects?: Project[] | null;
}

export default function DashboardLayoutWithAuth({
  children,
  initialUser,
  initialProjects,
}: DashboardLayoutWithAuthProps) {
  return (
    <AuthProvider initialUser={initialUser}>
      <DashboardLayoutInner initialProjects={initialProjects}>
        {children}
      </DashboardLayoutInner>
    </AuthProvider>
  );
}
