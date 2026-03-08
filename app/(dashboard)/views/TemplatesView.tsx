"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Loader2, Plus, Pencil, Trash2, FileText } from "lucide-react";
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
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight">No Project Selected</h2>
          <p className="text-sm text-muted-foreground">
            Select a project from the dropdown to manage templates.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-8 min-h-full">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Templates</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Reusable checklists for your video workflow.
            </p>
          </div>
          <Button variant="dark" onClick={() => setCreateModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Template
          </Button>
        </div>

        <Separator />

        {/* Content */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : templates.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <FileText className="h-10 w-10 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold">No templates yet</h3>
              <p className="text-sm text-muted-foreground text-center mt-1 mb-6">
                Create your first template to streamline your workflow.
              </p>
              <Button variant="dark" onClick={() => setCreateModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Create Template
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((template) => (
              <Card key={template.id}>
                <CardHeader>
                  <CardTitle>{template.name}</CardTitle>
                  {template.description && (
                    <CardDescription>{template.description}</CardDescription>
                  )}
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>{template.checklist_items?.length || 0} checklist items</span>
                    <span>Used {template.use_count || 0} times</span>
                  </div>
                </CardContent>
                <CardFooter className="gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => setEditingTemplate(template)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteTemplate(template)}
                    className="text-muted-foreground hover:text-destructive shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardFooter>
              </Card>
            ))}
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
