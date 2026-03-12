"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { Button } from "@/components/ui/button";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { useAuth } from "@/contexts/auth-context";
import { EconomyAdminView } from "@/components/economy/economy-admin-view";
import { EconomyFreelancerView } from "@/components/economy/economy-freelancer-view";
import { EconomyViewToggle, type EconomyView } from "@/components/economy/economy-view-toggle";
import { Loader2 } from "lucide-react";

export default function EconomyPage() {
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<EconomyView>("admin");

  const router = useRouter();
  const { can, loading: permissionsLoading } = useProjectPermissions(currentProjectId);
  const { user: authUser } = useAuth();

  const hasAdminView = can("economy_view_overview");
  const hasWalletView = can("economy_view_wallet");

  // Sync active view with available permissions
  useEffect(() => {
    if (permissionsLoading) return;
    if (!hasAdminView && hasWalletView) {
      setActiveView("wallet");
    } else if (hasAdminView && !hasWalletView) {
      setActiveView("admin");
    }
  }, [hasAdminView, hasWalletView, permissionsLoading]);

  useEffect(() => {
    if (!authUser) {
      router.push("/login");
      return;
    }

    const savedProjectId = localStorage.getItem("selectedProjectId");
    if (savedProjectId) {
      setCurrentProjectId(savedProjectId);
    }
    setLoading(false);
  }, [authUser, router]);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setCurrentProjectId(customEvent.detail);
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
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
            <p className="text-muted-foreground mb-4">Select or create a project to manage finances.</p>
            <Button onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}>
              Create Project
            </Button>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  if (!hasAdminView && !hasWalletView) {
    return (
      <PageLayout>
        <PageNavbar title="Economy" />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
            <p className="text-muted-foreground">You don&apos;t have permission to view this page.</p>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  const showToggle = hasAdminView && hasWalletView;
  const pageTitle = hasAdminView ? "Economy" : "My Earnings";

  return (
    <PageLayout>
      <PageNavbar
        title={pageTitle}
        actions={
          showToggle ? (
            <EconomyViewToggle activeView={activeView} onChange={setActiveView} />
          ) : undefined
        }
      />
      <PageContent scrollable={false}>
        {activeView === "admin" && hasAdminView ? (
          <EconomyAdminView projectId={currentProjectId} can={can} />
        ) : (
          <EconomyFreelancerView projectId={currentProjectId} can={can} />
        )}
      </PageContent>
    </PageLayout>
  );
}
