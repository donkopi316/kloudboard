"use client";

import { useState, useEffect, useCallback } from "react";

import { apiFetch } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Loader2, Trash2, Users, UserCheck, User, Shield } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TemplateManagementDialog } from "@/components/team/template-management-dialog";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface RolesSectionProps {
  projectId: string;
}

export function RolesSection({ projectId }: RolesSectionProps) {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const { toast } = useToast();
  const supabase = createClient();

  const getAuthHeaders = useCallback(async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      let currentSession = session;

      if (
        currentSession?.expires_at &&
        currentSession.expires_at <= Math.floor(Date.now() / 1000) + 60
      ) {
        const { data, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError) {
          console.error("Error refreshing session:", refreshError);
        } else {
          currentSession = data.session ?? currentSession;
        }
      }

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (currentSession?.access_token) {
        headers.Authorization = `Bearer ${currentSession.access_token}`;
      } else if (error) {
        console.error("Error getting session:", error);
      }
      return headers;
    } catch (error) {
      console.error("Error in getAuthHeaders:", error);
      return { "Content-Type": "application/json" };
    }
  }, [supabase]);

  const loadTemplates = useCallback(async (updated?: { role: string; permissions: unknown }) => {
    if (updated) {
      setTemplates((prev) =>
        prev.map((r) =>
          r.role === updated.role ? { ...r, permissions: updated.permissions } : r
        )
      );
      return;
    }
    setLoading(true);
    try {
      const headers = await getAuthHeaders();

      const response = await apiFetch(
        `/api/projects/${projectId}/permissions?_=${Date.now()}`,
        {
          headers,
          credentials: "include",
          cache: "no-store",
        }
      );

      if (response.ok) {
        const data = await response.json();
        const templateData = (data.roles || []).filter(
          (r: any) => r.role !== "Owner" && r.permissions?.is_template === true
        );
        setTemplates(templateData);
      } else {
        const errorData = await response.json().catch(() => ({ error: "Unknown error" }));
        console.error("Failed to load templates:", response.status, response.statusText, errorData);
        if (response.status === 401) {
          toast({
            title: "Authentication error",
            description: "Please refresh the page and try again",
            variant: "destructive",
          });
        }
      }
    } catch (error) {
      console.error("Error loading templates:", error);
      toast({
        title: "Error",
        description: "Failed to load permission templates",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [projectId, getAuthHeaders, toast]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  async function executeDeleteTemplate(templateName: string) {
    setDeletingId(templateName);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/projects/${projectId}/permissions/${encodeURIComponent(templateName)}`,
        {
          method: "DELETE",
          headers,
          credentials: "include",
        }
      );

      if (response.ok) {
        toast({ title: "Template deleted" });
        loadTemplates();
      } else {
        const data = await response.json();
        toast({ title: "Error", description: data.error, variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Error", description: "Failed to delete", variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  }

  const getTierIcon = (tier: string) => {
    switch (tier) {
      case 'member': return <Users className="h-4 w-4 text-gray-400" />;
      case 'guest': return <User className="h-4 w-4 text-gray-400" />;
      default: return <Users className="h-4 w-4 text-gray-400" />;
    }
  };

  const getTierLabel = (tier: string) => {
    switch (tier) {
      case 'member': return 'Member';
      case 'guest': return 'Guest';
      default: return 'Member';
    }
  };

  const getPermissionCount = (permissions: any) => {
    if (!permissions) return 0;
    return Object.entries(permissions).filter(([key, value]) => value === true && key.startsWith('can_')).length;
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
          <div className="h-8 w-8 rounded-xl bg-gray-100 flex items-center justify-center">
            <Shield className="h-4 w-4 text-foreground" />
          </div>
          <Skeleton className="h-5 w-40" />
        </div>
        <div className="p-6 space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
        <div className="px-6 py-5 flex items-center justify-between border-b border-gray-100">
          <h3 className="text-base font-semibold flex items-center gap-3">
            <div className="h-8 w-8 rounded-xl bg-gray-100 flex items-center justify-center">
              <Shield className="h-4 w-4 text-foreground" />
            </div>
            Permission Templates
          </h3>
          <TemplateManagementDialog projectId={projectId} onSaved={loadTemplates} />
        </div>

        {templates.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-sm text-gray-500 mb-4">No templates yet</p>
            <TemplateManagementDialog projectId={projectId} onSaved={loadTemplates} />
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {templates.map((template) => {
              const tier = template.permissions?.role_tier || 'member';
              const permCount = getPermissionCount(template.permissions);
              return (
                <div key={template.role} className="flex items-center hover:bg-gray-50 transition-all">
                  <div className="flex-1 flex items-center gap-3 px-4 py-3">
                    {getTierIcon(tier)}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{template.role}</p>
                      <p className="text-xs text-gray-500">{getTierLabel(tier)} · {permCount} permissions</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 px-4">
                    <TemplateManagementDialog
                      projectId={projectId}
                      mode="edit"
                      existingTemplate={template}
                      onSaved={loadTemplates}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setDeleteTarget(template.role)}
                      disabled={deletingId === template.role}
                    >
                      {deletingId === template.role ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4 text-gray-400 hover:text-red-500" />
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template</AlertDialogTitle>
            <AlertDialogDescription>
              Delete template &ldquo;{deleteTarget}&rdquo;? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                if (deleteTarget) {
                  executeDeleteTemplate(deleteTarget);
                }
                setDeleteTarget(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
