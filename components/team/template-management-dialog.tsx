"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Plus, Pencil, Users, UserCheck, User, SlidersHorizontal } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ProjectPermissions } from "@/lib/types/team.types";
import { PermissionEditor } from "@/components/permissions";
import {
  PermissionKey,
  RoleTier,
  Permissions,
  getDefaultPermissions,
  fromDbPermissions,
  toDbPermissions,
} from "@/lib/permissions";
import { createClient } from "@/lib/supabase/client";

interface TemplateManagementDialogProps {
  projectId: string;
  onSaved: () => void | Promise<void>;
  existingTemplate?: {
    role: string;
    permissions: ProjectPermissions;
  };
  mode?: 'create' | 'edit';
}

export function TemplateManagementDialog({
  projectId,
  onSaved,
  existingTemplate,
  mode = 'create'
}: TemplateManagementDialogProps) {
  const [open, setOpen] = useState(false);
  const isEditMode = mode === 'edit';
  const [templateName, setTemplateName] = useState("");
  const [userType, setUserType] = useState<'admin' | 'freelancer' | 'guest'>('freelancer');
  const [loading, setLoading] = useState(false);
  const [permissions, setPermissions] = useState<Partial<Permissions>>(() =>
    getDefaultPermissions('freelancer')
  );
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

  useEffect(() => {
    if (existingTemplate && isEditMode) {
      setTemplateName(existingTemplate.role);
      const newPerms = fromDbPermissions(existingTemplate.permissions as any);
      setPermissions(newPerms);
      setUserType((existingTemplate.permissions as any).role_tier || 'freelancer');
    }
  }, [existingTemplate, isEditMode]);

  useEffect(() => {
    if (!isEditMode) {
      setPermissions(getDefaultPermissions(userType));
    }
  }, [userType, isEditMode]);

  function resetForm() {
    if (isEditMode && existingTemplate) {
      setTemplateName(existingTemplate.role);
      const newPerms = fromDbPermissions(existingTemplate.permissions as any);
      setPermissions(newPerms);
    } else {
      setTemplateName("");
      setUserType('freelancer');
      setPermissions(getDefaultPermissions('freelancer'));
    }
  }

  function handlePermissionChange(key: PermissionKey, value: boolean) {
    setPermissions(prev => ({ ...prev, [key]: value }));
  }

  function handleBulkPermissionChange(updates: Partial<Permissions>) {
    setPermissions(prev => ({ ...prev, ...updates }));
  }

  async function handleSave() {
    if (!templateName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a template name",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const url = isEditMode
        ? `/api/projects/${projectId}/permissions/${encodeURIComponent(existingTemplate?.role || '')}`
        : `/api/projects/${projectId}/permissions`;

      const dbPermissions = toDbPermissions(permissions, userType);
      const headers = await getAuthHeaders();

      const response = await fetch(url, {
        method: isEditMode ? "PATCH" : "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          role: templateName.trim(),
          role_tier: userType,
          permissions: dbPermissions,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        toast({
          title: isEditMode ? "Template updated" : "Template created",
          description: `"${templateName}" has been ${isEditMode ? 'updated' : 'saved'} successfully`,
        });
        resetForm();
        await Promise.resolve(onSaved());
        setOpen(false);
      } else {
        const description = data.details
          ? `${data.error || "Failed to save template"}: ${data.details}`
          : (data.error || "Failed to save template");
        toast({
          title: "Error",
          description,
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An error occurred",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  const isGuest = userType === 'guest';

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {isEditMode ? (
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <Pencil className="h-4 w-4" />
          </Button>
        ) : (
          <Button variant="dark" size="sm" className="gap-2">
            <Plus className="h-4 w-4" />
            New Template
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl max-h-[85vh] flex flex-col">
        <DialogTitle className="sr-only">{isEditMode ? 'Edit' : 'New'} Template</DialogTitle>
        <DialogDescription className="sr-only">
          {isEditMode ? 'Edit permission template' : 'Create a new permission template'}
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB] shrink-0">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">{isEditMode ? 'Edit' : 'New'} Template</h2>
            <p className="text-sm text-gray-500">
              {isEditMode ? 'Update template permissions' : 'Create a reusable permission preset'}
            </p>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="px-5 py-4 space-y-5">
            {/* Template Name */}
            <div className="space-y-2">
              <Label htmlFor="templateName" className="text-xs font-medium text-muted-foreground">
                Template Name
              </Label>
              <Input
                id="templateName"
                placeholder="e.g., Video Editor"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                disabled={loading}
                className="h-10 border-[#E4E7EB] rounded-xl"
              />
            </div>

            {/* User Type Selector */}
            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground">Base Role</Label>
              <div className="p-1 bg-gray-100 rounded-xl flex gap-0.5">
                {[
                  { type: 'admin' as const, icon: Users, label: 'Team Member' },
                  { type: 'freelancer' as const, icon: UserCheck, label: 'Freelancer' },
                ].map(({ type, icon: Icon, label }) => {
                  const isActive = userType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setUserType(type)}
                      disabled={loading}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-sm transition-all ${
                        isActive
                          ? 'bg-white shadow-sm font-medium text-gray-900'
                          : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-gray-900' : 'text-gray-400'}`} />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Permissions */}
            <div className="border-t border-[#E4E7EB] pt-4">
              <PermissionEditor
                permissions={permissions}
                tier={userType}
                onChange={handlePermissionChange}
                onBulkChange={handleBulkPermissionChange}
                disabled={loading}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { resetForm(); setOpen(false); }}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            variant="dark"
            size="sm"
            onClick={handleSave}
            disabled={loading}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            {isEditMode ? "Save Changes" : "Create Template"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
