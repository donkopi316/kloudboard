"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { PayoutsSkeleton } from "@/components/skeletons/payouts-skeleton";
import { Button } from "@/components/ui/button";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { UpcomingPayouts } from "@/components/economy/upcoming-payouts";
import { useAuth } from "@/contexts/auth-context";

export default function PayoutsPage() {
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const router = useRouter();
  const { can, loading: permissionsLoading } = useProjectPermissions(currentProjectId);
  const { user: authUser } = useAuth();

  useEffect(() => {
    async function init() {
      if (!authUser) {
        router.push("/login");
        return;
      }

      const savedProjectId = localStorage.getItem("selectedProjectId");
      if (savedProjectId) {
        setCurrentProjectId(savedProjectId);
      }
      setLoading(false);
    }

    init();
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
        <PageNavbar title="Payouts" />
        <PageContent>
          <div className="max-w-3xl mx-auto">
            <PayoutsSkeleton />
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  if (!currentProjectId) {
    return (
      <PageLayout>
        <PageNavbar title="Payouts" />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">No Project Selected</h2>
            <p className="text-muted-foreground mb-4">Select or create a project to manage payouts.</p>
            <Button onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}>
              Create Project
            </Button>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar title="Payouts" />
      <PageContent>
        <div className="max-w-3xl mx-auto">
          <UpcomingPayouts projectId={currentProjectId} />
        </div>
      </PageContent>
    </PageLayout>
  );
}
