"use client";

export const dynamic = "force-dynamic";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { SettingsLayout } from "@/components/settings/settings-layout";
import { SettingsSkeleton } from "@/components/skeletons/settings-skeleton";
import { GeneralSection } from "@/components/settings/general-section";
import { MembersSection } from "@/components/settings/members-section";
import { RolesSection } from "@/components/settings/roles-section";
import { BillingSection } from "@/components/settings/billing-section";

import { PageLayout, PageNavbar, PageContentFullHeight } from "@/components/page-layout";
import { useAuth } from "@/contexts/auth-context";

function SettingsPageContent() {
  const [currentProject, setCurrentProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const supabase = createClient();
  const searchParams = useSearchParams();
  const section = searchParams.get("section") || "general";
  const { user: authUser, loading: authLoading } = useAuth();
  const { permissions, loading: permissionsLoading } = useProjectPermissions(currentProject?.id || "");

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

  const isOwner = permissions?.is_owner || false;

  const renderSection = () => {
    if (!currentProject) return null;

    switch (section) {
      case "general":
        return <GeneralSection project={currentProject} onUpdate={loadProjectData} isOwner={isOwner} />;
      case "members":
        return isOwner ? <MembersSection projectId={currentProject.id} isOwner={isOwner} /> : null;
      case "roles":
        return isOwner ? <RolesSection projectId={currentProject.id} /> : null;
      case "billing":
        return isOwner ? <BillingSection projectId={currentProject.id} /> : null;

      default:
        return <GeneralSection project={currentProject} onUpdate={loadProjectData} isOwner={isOwner} />;
    }
  };

  return (
    <PageLayout>
      <PageNavbar
        title="Settings"
      />

      <PageContentFullHeight>
        {authLoading || loading || permissionsLoading ? (
          <SettingsSkeleton />
        ) : (
          <SettingsLayout currentSection={section} isOwner={isOwner}>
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
