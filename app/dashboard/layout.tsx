"use client";

import { useEffect, useState, createContext, useContext, useRef } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/dashboard-layout";
import { OnboardingModal } from "@/components/onboarding-modal";
import { ProfileOnboardingModal } from "@/components/profile-onboarding-modal";
import { BetaGate } from "@/components/auth/beta-gate";
import { usePresence } from "@/hooks/use-presence";
import { UploadProvider } from "@/contexts/upload-context";
import { GlobalUploadPanel } from "@/components/drive/global-upload-panel";
import { SupportBubble } from "@/components/support-bubble";
import { OnboardingChecklistWidget } from "@/components/onboarding-checklist";
import { tokenCall } from "@/lib/axios";
import { AuthProvider, useAuth } from "@/contexts/auth-context";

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
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showProfileOnboarding, setShowProfileOnboarding] = useState(false);
  const [isInvitedUser, setIsInvitedUser] = useState(false);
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

        // BetaGate component handles the beta UI overlay,
        // so we just set betaStatus to allowed here
        setBetaStatus("allowed");

        // Detect pending invitation but DON'T redirect yet —
        // profile onboarding must complete first
        const pendingInvitation = localStorage.getItem("pendingInvitation");
        const hasPendingInvite = !!pendingInvitation;

        // Fetch projects to detect invited users
        const { data: projectsResponse } = await tokenCall.get("/projects");
        const projectsData =
          projectsResponse?.data?.projects || projectsResponse?.projects || [];

        // Profile onboarding check
        if (user.profile_onboarding_completed === false) {
          // User is invited if they have a pending invite OR already have projects
          const invited = hasPendingInvite || projectsData.length > 0;
          setIsInvitedUser(invited);
          setShowProfileOnboarding(true);

          // Store projects so they're available after profile onboarding
          if (projectsData.length > 0) {
            setProjects(projectsData);
            setIsFirstProject(false);
          }

          setLoading(false);
          return;
        }

        // Profile onboarding already completed —
        // if there's a pending invite, redirect to accept it now
        if (pendingInvitation) {
          localStorage.removeItem("pendingInvitation");
          router.push(`/invite/${pendingInvitation}`);
          return;
        }

        // Proceed to project setup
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

  // Render the app shell immediately - pages handle their own skeleton loading
  if (authLoading) {
    return (
      <PresenceContext.Provider value={{ isOnline: () => false, getUserPresence: () => undefined }}>
        <UploadProvider>
          <DashboardLayout
            userEmail=""
            projects={[]}
            currentProjectId=""
          >
            {children}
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

  const handleProfileOnboardingComplete = async (projectId?: string) => {
    setShowProfileOnboarding(false);

    // Direct signup: project was already created in the merged flow
    if (projectId) {
      try {
        const { data: projectsResponse } = await tokenCall.get("/projects");
        const projectsData =
          projectsResponse?.data?.projects || projectsResponse?.projects || [];

        if (projectsData) {
          setProjects(projectsData);
          setCurrentProjectId(projectId);
          setIsFirstProject(false);
          localStorage.setItem("selectedProjectId", projectId);

          window.dispatchEvent(
            new CustomEvent("projectChange", { detail: projectId }),
          );
        }
      } catch (error) {
        console.error("Error after profile onboarding:", error);
      }
      return;
    }

    // Invited user: redirect to accept invitation
    const pendingInvitation = localStorage.getItem("pendingInvitation");
    if (pendingInvitation) {
      localStorage.removeItem("pendingInvitation");
      router.push(`/invite/${pendingInvitation}`);
      return;
    }

    // Fallback: check for existing projects
    try {
      const { data: projectsResponse } = await tokenCall.get("/projects");
      const projectsData =
        projectsResponse?.data?.projects || projectsResponse?.projects || [];

      if (projectsData) {
        setProjects(projectsData);
        setIsFirstProject(projectsData.length === 0);

        if (projectsData.length > 0) {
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
              isInvitedUser={isInvitedUser}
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

        {betaStatus === "allowed" && !showProfileOnboarding && !showOnboarding && currentProjectId && (
          <OnboardingChecklistWidget
            projectId={currentProjectId}
            isOwner={isFirstProject === false || projects.length > 0}
          />
        )}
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
