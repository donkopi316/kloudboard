"use client";

export const dynamic = "force-dynamic";

import { useSearchParams } from "next/navigation";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { SettingsLayout } from "@/components/settings/settings-layout";
import { SettingsSkeleton } from "@/components/skeletons/settings-skeleton";
import { GeneralSection } from "@/components/settings/general-section";
import { MembersSection } from "@/components/settings/members-section";

import { BillingSection } from "@/components/settings/billing-section";

import { PageLayout, PageNavbar, PageContentFullHeight } from "@/components/page-layout";
import { useProject } from "@/hooks/use-project";
import { useProjectDetails, useInvalidateProjectDetails } from "@/hooks/use-project-details";

export default function SettingsPage() {
  const { projectId } = useProject();
  const { data: currentProject, isLoading: projectDetailsLoading } = useProjectDetails(projectId || null);
  const invalidateProjectDetails = useInvalidateProjectDetails();
  const searchParams = useSearchParams();
  const section = searchParams.get("section") || "general";
  const { permissions, can, isOwner } = useProjectPermissionsContext();

  const handleUpdate = () => invalidateProjectDetails(projectId);

  if (!currentProject && !projectDetailsLoading) {
    return null;
  }

  const renderSection = () => {
    if (!currentProject) return null;

    switch (section) {
      case "general":
        return <GeneralSection project={currentProject} onUpdate={handleUpdate} isOwner={isOwner} />;
      case "members":
        return can("team_view_members") ? <MembersSection projectId={currentProject.id} isOwner={isOwner} canInviteMembers={isOwner || (permissions?.can_manage_team ?? false)} /> : null;
      case "billing":
        return can("settings_manage_billing") ? <BillingSection projectId={currentProject.id} /> : null;

      default:
        return <GeneralSection project={currentProject} onUpdate={handleUpdate} isOwner={isOwner} />;
    }
  };

  return (
    <PageLayout>
      <PageNavbar
        title="Settings"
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
