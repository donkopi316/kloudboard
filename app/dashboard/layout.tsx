"use client";

import { useEffect, useState, createContext, useContext, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/dashboard-layout";
import { ProfileOnboardingModal } from "@/components/profile-onboarding-modal";
import { BetaGate } from "@/components/auth/beta-gate";
import { usePresence } from "@/hooks/use-presence";
import { UploadProvider } from "@/contexts/upload-context";
import { tokenCall } from "@/lib/axios";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { ActiveChatChannelProvider } from "@/contexts/active-chat-channel-context";
import { unlockAudioForPlayback } from "@/lib/notifications/notification-helpers";

// Lazy-load non-critical UI to improve first load; behavior and props unchanged
const OnboardingModal = dynamic(
  () => import("@/components/onboarding-modal").then((m) => ({ default: m.OnboardingModal })),
  { ssr: false }
);

const GlobalUploadPanel = dynamic(
  () => import("@/components/drive/global-upload-panel").then((m) => ({ default: m.GlobalUploadPanel })),
  { ssr: false }
);

const SupportBubble = dynamic(
  () => import("@/components/support-bubble").then((m) => ({ default: m.SupportBubble })),
  { ssr: false }
);

const ChatInboxToastListener = dynamic(
  () => import("@/components/chat/chat-inbox-toast-listener").then((m) => ({ default: m.ChatInboxToastListener })),
  { ssr: false }
);

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
}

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

function DashboardLayoutInner({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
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
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showProfileOnboarding, setShowProfileOnboarding] = useState(false);
  const [isFirstProject, setIsFirstProject] = useState(true);
  const [betaStatus, setBetaStatus] = useState<
    "loading" | "allowed" | "blocked"
  >("loading");
  const router = useRouter();
  const isLoadingRef = useRef(false);

  useEffect(() => {
    async function loadData() {
      if (isLoadingRef.current) {
        return;
      }

      isLoadingRef.current = true;

      try {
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
          return;
        }

        // Profile onboarding check: only new users with explicit false see it
        // TODO: revert to `user.profile_onboarding_completed === false`
        if (true) {
          setShowProfileOnboarding(true);
          setLoading(false);
          return;
        }

        const { data: projectsResponse } = await tokenCall.get("/projects");
        const projectsData =
          projectsResponse?.data?.projects || projectsResponse?.projects || [];

        if (projectsData) {
          setProjects(projectsData);
          setIsFirstProject(projectsData.length === 0);

          if (projectsData.length === 0) {
            setShowOnboarding(true);
          } else {
            const savedProjectId = localStorage.getItem("selectedProjectId");
            const initialProjectId =
              savedProjectId &&
                projectsData.some((p: { id: string }) => p.id === savedProjectId)
                ? savedProjectId
                : projectsData[0].id;

            setCurrentProjectId(initialProjectId);
            localStorage.setItem("selectedProjectId", initialProjectId);
          }
        }

        setLoading(false);
      } catch (error) {
        router.push("/login");
        return;
      } finally {
        isLoadingRef.current = false;
      }
    }

    if (!authLoading) {
      loadData();
    }
  }, [router, authLoading, user]);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
    };

    const handleCreateProject = () => {
      setIsFirstProject(false);
      setShowOnboarding(true);
    };

    window.addEventListener("projectChange", handleProjectChange);
    window.addEventListener("createProject", handleCreateProject);
    return () => {
      window.removeEventListener("projectChange", handleProjectChange);
      window.removeEventListener("createProject", handleCreateProject);
    };
  }, []);

  const { isOnline, getUserPresence } = usePresence(currentProjectId, user?.id || "");

  // Do not render children until auth has resolved — otherwise pages see authUser=null and redirect to login before session is restored
  if (authLoading) {
    return (
      <PresenceContext.Provider value={{ isOnline: () => false, getUserPresence: () => undefined }}>
        <UploadProvider>
          <DashboardLayout
            userEmail=""
            projects={[]}
            currentProjectId=""
          >
            <div className="flex min-h-[60vh] items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          </DashboardLayout>
        </UploadProvider>
      </PresenceContext.Provider>
    );
  }

  const handleOnboardingComplete = async (projectId: string) => {
    try {
      const { data: projectsResponse } = await tokenCall.get("/projects");
      const projectsData =
        projectsResponse?.data?.projects || projectsResponse?.projects || [];

      if (projectsData) {
        setProjects(projectsData);
        setCurrentProjectId(projectId);
        localStorage.setItem("selectedProjectId", projectId);

        window.dispatchEvent(
          new CustomEvent("projectChange", { detail: projectId }),
        );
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

  const handleProfileOnboardingComplete = async () => {
    setShowProfileOnboarding(false);

    try {
      const { data: projectsResponse } = await tokenCall.get("/projects");
      const projectsData =
        projectsResponse?.data?.projects || projectsResponse?.projects || [];

      if (projectsData) {
        setProjects(projectsData);
        setIsFirstProject(projectsData.length === 0);

        if (projectsData.length === 0) {
          setShowOnboarding(true);
        } else {
          const savedProjectId = localStorage.getItem("selectedProjectId");
          const initialProjectId =
            savedProjectId &&
              projectsData.some((p: { id: string }) => p.id === savedProjectId)
              ? savedProjectId
              : projectsData[0].id;

          setCurrentProjectId(initialProjectId);
          localStorage.setItem("selectedProjectId", initialProjectId);
        }
      }
    } catch (error) {
      console.error("Error after profile onboarding:", error);
    }
  };

  return (
    <PresenceContext.Provider value={{ isOnline, getUserPresence }}>
      <UploadProvider>
        <ActiveChatChannelProvider>
          <BetaGate userEmail={user?.email}>
            <DashboardLayout
              userEmail={user?.email || ""}
              projects={projects}
              currentProjectId={currentProjectId}
            >
              {children}
            </DashboardLayout>

            {betaStatus === "allowed" && showProfileOnboarding && (
              <ProfileOnboardingModal
                open={showProfileOnboarding}
                onComplete={handleProfileOnboardingComplete}
              />
            )}

            {betaStatus === "allowed" && !showProfileOnboarding && (
              <OnboardingModal
                open={showOnboarding}
                onClose={isFirstProject ? undefined : handleOnboardingClose}
                onComplete={handleOnboardingComplete}
                isFirstProject={isFirstProject}
              />
            )}
          </BetaGate>

          <GlobalUploadPanel />

          <SupportBubble />

          {betaStatus === "allowed" && <ChatInboxToastListener />}
        </ActiveChatChannelProvider>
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
