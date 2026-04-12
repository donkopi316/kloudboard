"use client";

import { Suspense, useEffect, useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useProjectContext } from "@/contexts/project-context";
import { SettingsLayout } from "@/components/settings/settings-layout";
import { SettingsSkeleton } from "@/components/skeletons/settings-skeleton";
import { GeneralSection } from "@/components/settings/general-section";
import { MembersSection } from "@/components/settings/members-section";

import { BillingSection } from "@/components/settings/billing-section";

import { PageLayout, PageNavbar, PageContentFullHeight } from "@/components/page-layout";
import { PageAccessDenied } from "@/components/page-access-denied";
import type { PermissionKey } from "@/lib/permissions/types";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";
import { fetchProjectTeam } from "@/hooks/use-project-team";
import { useProjectDetails, useInvalidateProjectDetails } from "@/hooks/use-project-details";

function SettingsPageContent() {
  const [generalSaveSaving, setGeneralSaveSaving] = useState(false);
  const [generalHasUnsavedChanges, setGeneralHasUnsavedChanges] = useState(false);
  const generalSaveRef = useRef<{ save: () => Promise<void> } | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = searchParams.get("section") || "general";
  const { projectId: ctxProjectId } = useProjectContext();
  const { permissions, loading: permissionsLoading, can, isOwner } = useProjectPermissionsContext();
  const queryClient = useQueryClient();
  const { data: currentProject, isLoading: projectDetailsLoading } = useProjectDetails(ctxProjectId || null);
  const invalidateProjectDetails = useInvalidateProjectDetails();

  const handleUpdate = () => invalidateProjectDetails(ctxProjectId);

  // Start loading team data as soon as project is known so Billing/Members open without a second wait.
  useEffect(() => {
    if (!ctxProjectId) return;
    void queryClient.prefetchQuery({
      queryKey: ["project-team", ctxProjectId],
      queryFn: () => fetchProjectTeam(ctxProjectId),
      staleTime: 5 * 60 * 1000,
    });
  }, [ctxProjectId, queryClient]);

  if (!currentProject && !projectDetailsLoading) {
    return null;
  }

  const noSettingsAccess = Boolean(
    currentProject && !permissionsLoading && !can("page_settings"),
  );

  useEffect(() => {
    if (!noSettingsAccess) return;
    const target = getFirstAccessibleDashboardRoute(
      can as (key: PermissionKey) => boolean,
      currentProject?.id ?? null,
    );
    if (target) {
      router.replace(target);
    }
  }, [noSettingsAccess, can, currentProject, router]);

  if (noSettingsAccess) {
    return null;
  }

  const handleNavbarSave = async () => {
    const ref = generalSaveRef.current;
    if (!ref || !generalHasUnsavedChanges || generalSaveSaving) return;
    setGeneralSaveSaving(true);
    try {
      await ref.save();
    } finally {
      setGeneralSaveSaving(false);
    }
  };

  const renderSection = () => {
    if (!currentProject) return null;

    switch (section) {
      case "general":
        return (
          <GeneralSection
            project={currentProject}
            onUpdate={handleUpdate}
            isOwner={isOwner}
            saveRef={generalSaveRef}
            onHasUnsavedChangesChange={setGeneralHasUnsavedChanges}
          />
        );
      case "members":
        return can("team_view_members") ? <MembersSection projectId={currentProject.id} isOwner={isOwner} canInviteMembers={isOwner || (permissions?.can_manage_team ?? false)} /> : null;
      case "billing":
        return can("settings_manage_billing") ? <BillingSection projectId={currentProject.id} /> : null;

      default:
        return (
          <GeneralSection
            project={currentProject}
            onUpdate={handleUpdate}
            isOwner={isOwner}
            saveRef={generalSaveRef}
            onHasUnsavedChangesChange={setGeneralHasUnsavedChanges}
          />
        );
    }
  };

  const showNavbarSave =
    section === "general" && generalHasUnsavedChanges && isOwner;

  return (
    <PageLayout>
      <PageNavbar
        title="Settings"
        actions={
          showNavbarSave ? (
            <Button
              size="sm"
              variant="dark"
              onClick={handleNavbarSave}
              disabled={generalSaveSaving}
            >
              {generalSaveSaving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save"
              )}
            </Button>
          ) : null
        }
      />

      <PageContentFullHeight>
        {projectDetailsLoading ? (
          <SettingsSkeleton />
        ) : (
          <SettingsLayout currentSection={section} isOwner={isOwner} can={can}>
            {renderSection()}
          </SettingsLayout>
        )}
      </PageContentFullHeight>
    </PageLayout>
  );
}

export default function SettingsPageInner() {
  return (
    <Suspense fallback={<PageLayout><PageNavbar title="Settings" /><PageContentFullHeight><SettingsSkeleton /></PageContentFullHeight></PageLayout>}>
      <SettingsPageContent />
    </Suspense>
  );
}
