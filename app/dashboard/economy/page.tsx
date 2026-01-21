"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { useEconomyData } from "@/hooks/use-economy-data";
import { Loader2, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageLayout, PageNavbar, PageContentFullHeight } from "@/components/page-layout";
import { EconomyDashboardSection, TimeFilter } from "@/components/economy/economy-dashboard-section";

export default function EconomyPage() {
  const [user, setUser] = useState<any>(null);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [initialLoading, setInitialLoading] = useState(true);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("this_month");

  const router = useRouter();
  const supabase = createClient();
  const { can, loading: permissionsLoading } = useProjectPermissions(currentProjectId);

  const {
    income,
    expenses,
    overview,
    loading: dataLoading,
  } = useEconomyData(currentProjectId, timeFilter);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          router.push('/auth');
          return;
        }

        setUser(session.user);

        const savedProjectId = localStorage.getItem("selectedProjectId");
        if (savedProjectId) {
          setCurrentProjectId(savedProjectId);
        }
      } catch (error) {
        console.error('Error fetching user/project data:', error);
      } finally {
        setInitialLoading(false);
      }
    };

    fetchData();

    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
    };

    window.addEventListener('projectChanged', handleProjectChange);

    return () => {
      window.removeEventListener('projectChanged', handleProjectChange);
    };
  }, [router, supabase]);

  if (initialLoading || permissionsLoading) {
    return (
      <PageLayout>
        <PageContentFullHeight className="flex items-center justify-center">
          <div className="flex items-center gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-[#2563eb]" />
            <span>Loading...</span>
          </div>
        </PageContentFullHeight>
      </PageLayout>
    );
  }

  const canViewEconomy = can('economy_view_overview') || 
                         can('economy_view_income') || 
                         can('economy_view_expenses');

  if (!currentProjectId) {
    return (
      <PageLayout>
        <PageNavbar title="Economy" />
        <PageContentFullHeight>
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            <div className="max-w-md">
              <div className="mb-6">
                <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center">
                  <div className="h-10 w-10 text-gray-400">💰</div>
                </div>
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">
                Welcome to Economy
              </h2>
              <p className="text-gray-600 mb-6">
                Select a project or create your first project to start managing your economy.
              </p>
              <Button 
                size="lg"
                onClick={() => window.dispatchEvent(new CustomEvent('createProject'))}
                className="gap-2"
              >
                Create Your First Project
              </Button>
            </div>
          </div>
        </PageContentFullHeight>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar title="Economy - Overview" />
      <PageContentFullHeight>
        <div className="flex-1 overflow-y-auto">
          <EconomyDashboardSection
            overview={overview}
            income={income}
            expenses={expenses}
            timeFilter={timeFilter}
            onTimeFilterChange={setTimeFilter}
          />
        </div>
      </PageContentFullHeight>
    </PageLayout>
  );
}
