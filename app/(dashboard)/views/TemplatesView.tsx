"use client";

export const dynamic = "force-dynamic";

import { useState } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter } from "next/navigation";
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
import { Plus, Pencil, Trash2, FileText } from "lucide-react";
import { TemplatesSkeleton } from "@/components/skeletons/templates-skeleton";
import { useToast } from "@/hooks/use-toast";
import { CreateTemplateModal } from "@/components/templates/create-template-modal";
import { useAuth } from "@/contexts/auth-context";
import { useTemplates, useInvalidateTemplates } from "@/hooks/use-templates";
import { useProject } from "@/hooks/use-project";

export default function TemplatesPage() {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const router = useRouter();
  const { toast } = useToast();
  const { user: authUser, loading: authLoading } = useAuth();
  const { projectId } = useProject();
  const { data: templates = [], isLoading: loading } = useTemplates(projectId);
  const invalidateTemplates = useInvalidateTemplates();

  const handleDeleteTemplate = async (template: { id: string; name: string }) => {
    if (!projectId) return;
    if (!confirm(`Delete template "${template.name}"? This cannot be undone.`)) return;

    try {
      const response = await apiFetch(`/api/projects/${projectId}/templates/${template.id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete template");
      }
      toast({ title: "Template deleted" });
      invalidateTemplates(projectId);
    } catch (error) {
      console.error("Error deleting template:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete template",
        variant: "destructive",
      });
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
          <TemplatesSkeleton />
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
        onSuccess={() => invalidateTemplates(projectId)}
      />

      <CreateTemplateModal
        open={!!editingTemplate}
        onOpenChange={(open) => !open && setEditingTemplate(null)}
        projectId={projectId}
        template={editingTemplate}
        onSuccess={() => {
          invalidateTemplates(projectId);
          setEditingTemplate(null);
        }}
      />
    </div>
  );
}
