"use client";

import { useEffect, useState, createContext, useContext, useRef } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/dashboard-layout";
import { CloudLoader } from "@/components/ui/cloud-loader";
import { OnboardingModal } from "@/components/onboarding-modal";
import { BetaGate } from "@/components/auth/beta-gate";
import { usePresence } from "@/hooks/use-presence";
import { UploadProvider } from "@/contexts/upload-context";
import { GlobalUploadPanel } from "@/components/drive/global-upload-panel";
import { SupportBubble } from "@/components/support-bubble";
import { tokenCall } from "@/lib/axios";
import { AuthProvider, useAuth } from "@/contexts/auth-context";

interface PresenceContextType {
  isOnline: (userId: string) => boolean;
}

const PresenceContext = createContext<PresenceContextType>({
  isOnline: () => false,
});

export const usePresenceContext = () => useContext(PresenceContext);

function DashboardLayoutInner({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isFirstProject, setIsFirstProject] = useState(true);
  const [betaStatus, setBetaStatus] = useState<
    "loading" | "allowed" | "blocked"
  >("loading");
  const router = useRouter();
  const isLoadingRef = useRef(false);
  const hasLoadedSuccessfullyRef = useRef(false);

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

        await new Promise((resolve) => setTimeout(resolve, 300));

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
        hasLoadedSuccessfullyRef.current = true;
      } catch (error) {
        router.push("/login");
        return;
      } finally {
        isLoadingRef.current = false;
      }
    }

    if (!authLoading) {
      if (!user) {
        router.push("/login");
        return;
      }
      // Run loadData only once after auth is ready. Prevents re-fetch when effect re-runs
      // (e.g. dependency change) so switching tabs doesn't trigger a full refresh.
      if (!hasLoadedSuccessfullyRef.current) {
        loadData();
      }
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

  const { isOnline } = usePresence(currentProjectId, user?.id || "");

  if (loading || authLoading) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-background">
        <CloudLoader />
      </div>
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

  return (
    <PresenceContext.Provider value={{ isOnline }}>
      <UploadProvider>
        <BetaGate userEmail={user?.email}>
          <DashboardLayout
            userEmail={user?.email || ""}
            projects={projects}
            currentProjectId={currentProjectId}
          >
            {children}
          </DashboardLayout>

          {}
          {betaStatus === "allowed" && (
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
