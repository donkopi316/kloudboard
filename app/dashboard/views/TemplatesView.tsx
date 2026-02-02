"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Plus, Edit2, Trash2, List } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { CreateTemplateModal } from "@/components/templates/create-template-modal";
import { useAuth } from "@/contexts/auth-context";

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

  const handleDeleteTemplate = async (template: { id: string; name: string }) => {
    if (!projectId) return;
    if (!confirm(`Delete template "${template.name}"? This cannot be undone.`)) return;

    try {
      const { getAccessToken } = await import("@/lib/utils/token");
      let token: string | null = getAccessToken();
      if (!token) {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.access_token && !error) token = session.access_token;
        } catch (_) {}
      }
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await apiFetch(`/api/projects/${projectId}/templates/${template.id}`, {
        method: "DELETE",
        credentials: "include",
        headers,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete template");
      }
      toast({ title: "Template deleted" });
      fetchTemplates(projectId);
    } catch (error) {
      console.error("Error deleting template:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete template",
        variant: "destructive",
      });
    }
  };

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

  if (!authUser?.id) {
    return null;
  }

  if (!projectId && !loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-2">No Project Selected</h2>
          <p className="text-muted-foreground">
            Please select a project from the dropdown to manage templates
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-8 bg-gray-50/50 min-h-full">
      <div className="w-full space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-[#1F2937]">Templates</h1>
          </div>
          <Button
            onClick={() => setCreateModalOpen(true)}
            className="h-[36px] px-4 bg-[#2463eb] text-white font-medium !rounded-[5px] shadow-none hover:bg-[#1e52d4] hover:shadow-none active:scale-[0.98]"
          >
            <Plus className="h-4 w-4 mr-2" />
            New Template
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-[#2563eb]" />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {templates.length === 0 ? (
              <Card className="col-span-full bg-white border border-[#E5E7EB] shadow-sm rounded-lg">
                <CardContent className="flex flex-col items-center justify-center p-12">
                  <List className="h-12 w-12 text-[#6B7280] mb-4" />
                  <h3 className="text-lg font-semibold mb-2 text-[#374151]">No templates yet</h3>
                  <p className="text-sm text-[#6B7280] text-center mb-4">
                    Create your first template to streamline your workflow
                  </p>
                  <Button
                    onClick={() => setCreateModalOpen(true)}
                    className="h-[36px] px-4 bg-[#2463eb] text-white font-medium !rounded-[5px] shadow-none hover:bg-[#1e52d4] hover:shadow-none active:scale-[0.98]"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Create Template
                  </Button>
                </CardContent>
              </Card>
            ) : (
              templates.map((template) => (
                <Card key={template.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-lg">{template.name}</CardTitle>
                        {template.description && (
                          <CardDescription className="mt-1">
                            {template.description}
                          </CardDescription>
                        )}
                      </div>
                      {template.color && (
                        <div
                          className="w-4 h-4 rounded-full shrink-0 ml-2"
                          style={{ backgroundColor: template.color }}
                        />
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">
                          {template.checklist_items?.length || 0} checklist items
                        </span>
                        <span className="text-muted-foreground">
                          Used {template.use_count || 0} times
                        </span>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="flex-1"
                          onClick={() => setEditingTemplate(template)}
                        >
                          <Edit2 className="h-4 w-4 mr-2" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteTemplate(template)}
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        )}
      </div>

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
    </div>
  );
}
