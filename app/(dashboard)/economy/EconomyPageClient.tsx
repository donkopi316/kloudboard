"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { Button } from "@/components/ui/button";
import {
  PageLayout,
  PageNavbar,
  PageContent,
} from "@/components/page-layout";
import { useAuth } from "@/contexts/auth-context";
import {
  EconomyViewToggle,
  type EconomyView,
} from "@/components/economy/economy-view-toggle";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

interface EconomyPageClientProps {
  initialProjectId?: string | null;
}

const EconomyAdminView = dynamic(
  () =>
    import("@/components/economy/economy-admin-view").then((m) => ({
      default: m.EconomyAdminView,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    ),
  },
);

const EconomyFreelancerView = dynamic(
  () =>
    import("@/components/economy/economy-freelancer-view").then((m) => ({
      default: m.EconomyFreelancerView,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    ),
  },
);

export default function EconomyPageClient({
  initialProjectId,
}: EconomyPageClientProps) {
  const [currentProjectId, setCurrentProjectId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return (
        localStorage.getItem("selectedProjectId") ||
        initialProjectId ||
        ""
      );
    }
    return initialProjectId || "";
  });
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<EconomyView>("admin");

  const router = useRouter();
  const { can, loading: permissionsLoading, tier } =
    useProjectPermissions(currentProjectId);
  const { user: authUser } = useAuth();

  // Align with sidebar: page is accessible with either Economy or My Earnings (page_wallet)
  const canAccessPage = can("page_economy") || can("page_wallet");
  const hasAdminView = can("economy_view_overview");
  const hasWalletView =
    can("economy_view_wallet") || (can("page_wallet") && !hasAdminView);
  const isFreelancerTier = (tier as unknown as string) === "freelancer";

  // Sync active view with available permissions. Freelancers always land on My Earnings.
  useEffect(() => {
    if (permissionsLoading) return;
    if (!hasAdminView && hasWalletView) {
      setActiveView("wallet");
    } else if (hasAdminView && !hasWalletView) {
      setActiveView("admin");
    } else if (isFreelancerTier && hasWalletView) {
      setActiveView("wallet");
    }
  }, [hasAdminView, hasWalletView, permissionsLoading, isFreelancerTier]);

  useEffect(() => {
    if (!authUser) {
      router.push("/login");
      return;
    }

    const savedProjectId =
      localStorage.getItem("selectedProjectId") || initialProjectId || "";
    if (savedProjectId) {
      setCurrentProjectId(savedProjectId);
      setLoading(false);
      return;
    }

    // No project in localStorage (e.g. first visit or race with layout): fetch projects and pick first so My Earnings can load
    let cancelled = false;
    apiFetch("/api/projects", { credentials: "include" })
      .then((res) => {
        if (cancelled || !res.ok) return res.json().catch(() => ({}));
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const list = data?.data?.projects ?? data?.projects ?? [];
        if (Array.isArray(list) && list.length > 0) {
          const firstId = list[0].id;
          setCurrentProjectId(firstId);
          try {
            localStorage.setItem("selectedProjectId", firstId);
          } catch {
            // ignore
          }
          window.dispatchEvent(
            new CustomEvent("projectChange", { detail: firstId }),
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authUser, router, initialProjectId]);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setCurrentProjectId(customEvent.detail);
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () =>
      window.removeEventListener("projectChange", handleProjectChange);
  }, []);

  if (loading || permissionsLoading) {
    return (
      <PageLayout>
        <PageNavbar title="Economy" />
        <PageContent className="flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </PageContent>
      </PageLayout>
    );
  }

  if (!currentProjectId) {
    return (
      <PageLayout>
        <PageNavbar title="Economy" />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">No Project Selected</h2>
            <p className="text-muted-foreground mb-4">
              Select or create a project to manage finances.
            </p>
            <Button
              onClick={() =>
                window.dispatchEvent(new CustomEvent("createProject"))
              }
            >
              Create Project
            </Button>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  if (!canAccessPage) {
    return (
      <PageLayout>
        <PageNavbar title="Economy" />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
            <p className="text-muted-foreground">
              You don&apos;t have permission to view this page.
            </p>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  // Freelancers only see My Earnings (no Overview tab); admins with both see the toggle.
  // Owners always see the admin Economy view only (no My Earnings toggle).
  const showToggle =
    hasAdminView && hasWalletView && !isFreelancerTier && tier !== "owner";
  const pageTitle =
    isFreelancerTier || !hasAdminView ? "My Earnings" : "Economy";

  return (
    <PageLayout>
      <PageNavbar
        title={pageTitle}
        actions={
          showToggle ? (
            <EconomyViewToggle
              activeView={activeView}
              onChange={setActiveView}
            />
          ) : undefined
        }
      />
      <PageContent>
        {activeView === "admin" && hasAdminView ? (
          <EconomyAdminView projectId={currentProjectId} can={can} />
        ) : (
          <EconomyFreelancerView projectId={currentProjectId} can={can} />
        )}
      </PageContent>
    </PageLayout>
  );
}

