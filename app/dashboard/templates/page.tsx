"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Plus, Edit2, Trash2, FileText, FolderPlus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { CreateTemplateModal } from "@/components/templates/create-template-modal";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { TemplatesSkeleton } from "@/components/skeletons/templates-skeleton";
import { useAuth } from "@/contexts/auth-context";
import { useBoard } from "@/hooks/use-board";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { PageAccessDenied } from "@/components/page-access-denied";
import type { PermissionKey } from "@/lib/permissions/types";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";

export default function TemplatesPage() {
  const [projectId, setProjectId] = useState<string>("");
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { user: authUser, loading: authLoading } = useAuth();
  const { currentBoard } = useBoard(projectId || undefined);
  const { can, loading: permissionsLoading } = useProjectPermissions(projectId || null);

  useEffect(() => {
    async function loadData() {
      if (!authUser?.id) {
        if (!authLoading) {
          router.push("/login");
        }
        return;
      }

      const savedProjectId = localStorage.getItem("selectedProjectId");
      if (savedProjectId) {
        setProjectId(savedProjectId);
        fetchTemplates(savedProjectId);
      }

      setLoading(false);
    }

    if (!authLoading) {
      loadData();
    }
  }, [authUser, authLoading, router, supabase]);

  useEffect(() => {
    const handleProjectChange = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setProjectId(newProjectId);
      if (newProjectId) {
        fetchTemplates(newProjectId);
      }
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => {
      window.removeEventListener("projectChange", handleProjectChange);
    };
  }, []);

  const fetchTemplates = async (projId: string) => {
    try {
      const { getAccessToken } = await import("@/lib/utils/token");
      let token: string | null = getAccessToken();

      if (!token) {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.access_token && !error) {
            token = session.access_token;
          }
        } catch (error) {
          console.warn('[Templates Page] Failed to get session:', error);
        }
      }

      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await apiFetch(`/api/projects/${projId}/templates`, {
        credentials: "include",
        headers,
      });

      if (!response.ok) {
        console.error('[Templates Page] Failed to fetch templates:', response.status, response.statusText);
        if (response.status === 401) {
          try {
            const { data: { session }, error } = await supabase.auth.getSession();
            if (session?.access_token && !error) {
              const retryHeaders: HeadersInit = {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session.access_token}`,
              };
              const retryResponse = await apiFetch(`/api/projects/${projId}/templates`, {
                credentials: "include",
                headers: retryHeaders,
              });
              if (retryResponse.ok) {
                const retryData = await retryResponse.json();
                setTemplates(retryData.templates || []);
                return;
              }
            }
          } catch (retryError) {
            console.error('[Templates Page] Retry failed:', retryError);
          }
        }
        return;
      }

      const data = await response.json();
      setTemplates(data.templates || []);
    } catch (error) {
      console.error("Error fetching templates:", error);
    }
  };

  const handleBackToBoard = () => router.push("/dashboard/board");

  if (!authUser?.id) {
    return null;
  }

  const noTemplatesAccess = Boolean(
    projectId && !permissionsLoading && !can("page_templates"),
  );

  useEffect(() => {
    if (!noTemplatesAccess) return;
    const target = getFirstAccessibleDashboardRoute(
      can as (key: PermissionKey) => boolean,
      projectId || null,
    );
    if (target) {
      router.replace(target);
    }
  }, [noTemplatesAccess, can, projectId, router]);

  if (noTemplatesAccess) {
    return null;
  }

  if (!projectId && !loading) {
    return (
      <PageLayout>
        <PageNavbar
          title={
            <div className="flex items-center gap-1">
              <button
                onClick={handleBackToBoard}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                Board
              </button>
              <span className="text-gray-300 mx-0.5">/</span>
              <span>Templates</span>
            </div>
          }
        />
        <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: '10vh' }}>
          <div className="text-center max-w-sm">
            <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
              <FileText className="h-7 w-7 text-gray-400" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">No project selected</h2>
            <p className="text-sm text-gray-500 mb-6">
              Create a project to start managing templates.
            </p>
            <Button
              onClick={() => {
                window.dispatchEvent(new CustomEvent('createProject'));
              }}
              className="bg-gray-900 text-white hover:bg-gray-800"
            >
              <FolderPlus className="h-4 w-4 mr-2" />
              Create project
            </Button>
          </div>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar
        title={
          <div className="flex items-center gap-1">
            <button
              onClick={handleBackToBoard}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              Board
            </button>
            {currentBoard && (
              <>
                <span className="text-gray-300 mx-0.5">/</span>
                <button
                  onClick={handleBackToBoard}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {currentBoard.name}
                </button>
              </>
            )}
            <span className="text-gray-300 mx-0.5">/</span>
            <span>Templates</span>
          </div>
        }
        actions={
          can("templates_create") && (
            <Button
              onClick={() => setCreateModalOpen(true)}
              size="sm"
              className="h-7 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
            >
              <Plus className="h-3 w-3" />
              New Template
            </Button>
          )
        }
      />

      <PageContent>
        {loading ? (
          <TemplatesSkeleton />
        ) : templates.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: '10vh' }}>
            <div className="text-center max-w-sm">
              <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
                <FileText className="h-7 w-7 text-gray-400" />
              </div>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">No templates yet</h2>
              <p className="text-sm text-gray-500 mb-6">
                {can("templates_create")
                  ? "Create your first template to streamline your workflow."
                  : "No templates have been created yet."}
              </p>
              {can("templates_create") && (
                <Button
                  onClick={() => setCreateModalOpen(true)}
                  className="bg-gray-900 text-white hover:bg-gray-800"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create template
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="p-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {templates.map((template) => (
                <Card key={template.id} className="bg-white border-gray-200 hover:border-gray-300 hover:shadow-md transition-all">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-[15px] font-medium text-gray-900">{template.name}</CardTitle>
                        {template.description && (
                          <CardDescription className="mt-1 text-[13px]">
                            {template.description}
                          </CardDescription>
                        )}
                      </div>
                      {template.color && (
                        <div
                          className="w-3 h-3 rounded-full shrink-0 ml-2"
                          style={{ backgroundColor: template.color }}
                        />
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[12px] text-gray-500">
                        <span>
                          {template.checklist_items?.length || 0} checklist items
                        </span>
                        <span>
                          Used {template.use_count || 0} times
                        </span>
                      </div>
                      <div className="flex gap-2 pt-1">
                        {can("templates_edit") && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 h-8 text-[12px]"
                            onClick={() => setEditingTemplate(template)}
                          >
                            <Edit2 className="h-3.5 w-3.5 mr-1.5" />
                            Edit
                          </Button>
                        )}
                        {can("templates_delete") && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0 text-gray-400 hover:text-red-500 hover:border-red-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </PageContent>

      <CreateTemplateModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        projectId={projectId}
        onSuccess={() => fetchTemplates(projectId)}
      />

      <CreateTemplateModal
        open={!!editingTemplate}
        onOpenChange={(open) => !open && setEditingTemplate(null)}
        projectId={projectId}
        template={editingTemplate}
        onSuccess={() => {
          fetchTemplates(projectId);
          setEditingTemplate(null);
        }}
      />
    </PageLayout>
  );
}
