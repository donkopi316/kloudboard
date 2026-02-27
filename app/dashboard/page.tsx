"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { DashboardTabs } from "@/components/dashboard/dashboard-tabs";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";
import type { PermissionKey } from "@/lib/permissions/types";

import {
  PageLayout,
  PageNavbar,
  PageContent,
} from "@/components/page-layout";
import { PageAccessDenied } from "@/components/page-access-denied";
import {
  StatsCardsSkeleton,
  PlatformsTableSkeleton,
} from "@/components/skeletons/dashboard-skeleton";

export default function DashboardPage() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [showOnboardingSuccess] = useState(
    () => searchParams.get("onboardingComplete") === "1"
  );
  const { can, loading: permissionsLoading } = useProjectPermissions(currentProjectId);

  useEffect(() => {
    setCurrentProjectId(localStorage.getItem("selectedProjectId"));
    const onProjectChange = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      setCurrentProjectId(customEvent.detail ?? null);
    };
    window.addEventListener("projectChange", onProjectChange);
    return () => window.removeEventListener("projectChange", onProjectChange);
  }, []);

  // Clear onboardingComplete from URL after landing; signal sidebar to show "Bank Information Connected"
  useEffect(() => {
    if (pathname === "/dashboard" && searchParams.get("onboardingComplete") === "1") {
      try {
        sessionStorage.setItem("sidebar_show_bank_connected", "1");
      } catch {}
      router.replace("/dashboard", { scroll: false });
    }
  }, [pathname, searchParams, router]);

  // When user has no access to dashboard, redirect to first accessible sidebar page (e.g. Chat)
  const noDashboardAccess =
    pathname === "/dashboard" &&
    Boolean(currentProjectId && !permissionsLoading && !can("page_dashboard"));

  useEffect(() => {
    if (!noDashboardAccess) return;
    const target = getFirstAccessibleDashboardRoute(
      can as (key: PermissionKey) => boolean,
      currentProjectId,
    );
    if (target && target !== pathname) {
      router.replace(target);
    }
  }, [noDashboardAccess, can, currentProjectId, pathname, router]);

  if (noDashboardAccess) {
    const fallbackRoute = getFirstAccessibleDashboardRoute(
      can as (key: PermissionKey) => boolean,
      currentProjectId,
    );
    // Redirecting to an allowed page; avoid flashing access denied
    if (fallbackRoute && fallbackRoute !== pathname) return null;
    return <PageAccessDenied showOnboardingSuccess={showOnboardingSuccess} />;
  }

  // /dashboard → show HomeView (stats + chart + Inbox). Other routes use their own pages.
  const tabSegments =
    pathname === "/dashboard" ? [] : pathname.replace(/^\/dashboard\/?/, "").split("/").filter(Boolean);

  return (
    <Suspense
      fallback={
        <PageLayout>
          <PageNavbar title="Dashboard" />
          <PageContent>
            <div className="space-y-6">
              <StatsCardsSkeleton />
              <PlatformsTableSkeleton />
            </div>
          </PageContent>
        </PageLayout>
      }
    >
      <DashboardTabs tabSegments={tabSegments} />
    </Suspense>
  );
}
