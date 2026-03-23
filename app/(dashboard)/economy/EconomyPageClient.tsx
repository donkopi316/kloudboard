"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useProjectContext } from "@/contexts/project-context";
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
  const { projectId: currentProjectId } = useProjectContext();
  const [loading, setLoading] = useState(false);
  const [activeView, setActiveView] = useState<EconomyView>("admin");

  const router = useRouter();
  const { can, loading: permissionsLoading, tier, isOwner, permissions } =
    useProjectPermissionsContext();
  const { user: authUser } = useAuth();

  const isTeamMemberTier = (tier as unknown as string) === "admin";
  const isTeamMemberByRole =
    typeof permissions?.role === "string" &&
    permissions.role.toLowerCase().includes("team member");
  const isTeamMember = !isOwner && (isTeamMemberTier || isTeamMemberByRole);

  // Align with sidebar: page is accessible with either Economy or My Earnings (page_wallet)
  const canAccessPage =
    can("page_economy") || can("page_wallet") || isTeamMember;
  const hasAdminView = can("economy_view_overview");
  const hasWalletView =
    can("economy_view_wallet") ||
    (can("page_wallet") && !hasAdminView) ||
    isTeamMember;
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
    }
  }, [authUser, router]);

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

