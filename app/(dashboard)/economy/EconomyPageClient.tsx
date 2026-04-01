"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { Button } from "@/components/ui/button";
import {
  PageLayout,
  PageNavbar,
  PageContent,
} from "@/components/page-layout";
import { useProjectContext } from "@/contexts/project-context";
import {
  EconomyViewToggle,
  type EconomyView,
} from "@/components/economy/economy-view-toggle";
import { EconomySkeleton } from "@/components/skeletons/economy-skeleton";

const EconomyAdminView = dynamic(
  () =>
    import("@/components/economy/economy-admin-view").then((m) => ({
      default: m.EconomyAdminView,
    })),
  { ssr: false, loading: () => <EconomySkeleton /> },
);

const EconomyFreelancerView = dynamic(
  () =>
    import("@/components/economy/economy-freelancer-view").then((m) => ({
      default: m.EconomyFreelancerView,
    })),
  { ssr: false, loading: () => <EconomySkeleton /> },
);

export default function EconomyPageClient() {
  const { projectId: currentProjectId } = useProjectContext();
  const [activeView, setActiveView] = useState<EconomyView>("admin");

  const { can, loading: permissionsLoading, tier } =
    useProjectPermissionsContext();

  const canAccessPage = can("page_economy") || can("page_wallet");
  const hasAdminView = can("economy_view_overview");
  const hasWalletView =
    can("economy_view_wallet") || (can("page_wallet") && !hasAdminView);
  const isFreelancerTier = (tier as unknown as string) === "freelancer";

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

  if (permissionsLoading) {
    return (
      <PageLayout>
        <PageNavbar title="Economy" />
        <PageContent>
          <EconomySkeleton />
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

