"use client";

export const dynamic = "force-dynamic";

import { Suspense, useEffect, useState, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { SettingsLayout } from "@/components/settings/settings-layout";
import { SettingsSkeleton } from "@/components/skeletons/settings-skeleton";
import { GeneralSection } from "@/components/settings/general-section";
import { MembersSection } from "@/components/settings/members-section";

import { BillingSection } from "@/components/settings/billing-section";

import { PageLayout, PageNavbar, PageContentFullHeight } from "@/components/page-layout";
import { PageAccessDenied } from "@/components/page-access-denied";
import { useAuth } from "@/contexts/auth-context";
import type { PermissionKey } from "@/lib/permissions/types";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";

function SettingsPageContent() {
  const [currentProject, setCurrentProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [generalSaveSaving, setGeneralSaveSaving] = useState(false);
  const [generalHasUnsavedChanges, setGeneralHasUnsavedChanges] = useState(false);
  const hasLoadedRef = useRef(false);
  const generalSaveRef = useRef<{ save: () => Promise<void> } | null>(null);
  const router = useRouter();
  const supabase = createClient();
  const searchParams = useSearchParams();
  const section = searchParams.get("section") || "general";
  const { user: authUser, loading: authLoading } = useAuth();
  const { permissions, loading: permissionsLoading, can, isOwner } = useProjectPermissions(currentProject?.id || "");

  const loadProjectData = useCallback(async () => {
    const savedProjectId = localStorage.getItem("selectedProjectId");
    if (!savedProjectId) {
      router.push("/dashboard");
      return;
    }

    const { data } = await supabase
      .from("projects")
      .select("*")
      .eq("id", savedProjectId)
      .single();

    if (data) {
      setCurrentProject(data);
    }
    setLoading(false);
  }, [router, supabase]);

  useEffect(() => {
    async function init() {
      if (!authUser?.id) {
        if (!authLoading) {
          router.push("/login");
        }
        return;
      }
      if (hasLoadedRef.current) {
        return;
      }
      hasLoadedRef.current = true;
      await loadProjectData();
    }
    if (!authLoading) {
      init();
    }
  }, [authUser, authLoading, router, loadProjectData]);

  useEffect(() => {
    const handleProjectChange = () => loadProjectData();
    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, [loadProjectData]);

  if (!currentProject && !loading) {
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
            onUpdate={loadProjectData}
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
            onUpdate={loadProjectData}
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
        {authLoading || loading || permissionsLoading ? (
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

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageLayout><PageNavbar title="Settings" /><PageContentFullHeight><SettingsSkeleton /></PageContentFullHeight></PageLayout>}>
      <SettingsPageContent />
    </Suspense>
  );
}
