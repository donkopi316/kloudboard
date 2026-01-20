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
import { Loader2, Plus, Pencil, Users, UserCheck, User } from "lucide-react";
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
  onSaved: () => void;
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
        setOpen(false);
        onSaved();
      } else {
        toast({
          title: "Error",
          description: data.error || "Failed to save template",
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
          <button
            type="button"
            className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-[#2463EB] text-white text-base font-semibold px-4 py-2 border-0 shadow-sm hover:bg-[#3B82F6] hover:shadow-md active:bg-[#1D4ED8] transition-all"
          >
            <Plus className="mr-2 h-4 w-4" />
            New Template
          </button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto p-0 bg-[hsl(210deg_20%_98.04%)]">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle className="text-lg font-semibold text-gray-900">{isEditMode ? 'Edit' : 'New'} Template</DialogTitle>
          <DialogDescription className="sr-only">
            {isEditMode ? 'Edit permission template' : 'Create a new permission template'}
          </DialogDescription>
        </DialogHeader>
        
        <div className="px-6 space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="templateName" className="text-sm font-semibold text-[#555567]">Name</Label>
            <Input
              id="templateName"
              placeholder="e.g., Video Editor"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              disabled={loading}
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-[#555567]">User Type</Label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { type: 'admin' as const, icon: Users, label: 'Team Member' },
                { type: 'freelancer' as const, icon: UserCheck, label: 'Freelancer' },
                { type: 'guest' as const, icon: User, label: 'Guest' },
              ].map(({ type, icon: Icon, label }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setUserType(type)}
                  disabled={loading}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border transition-all text-sm shadow-sm ${
                    userType === type
                      ? 'bg-[#eef2fa] text-[#368ff3] border-[#2463eb] hover:bg-[#e0e8f5] active:scale-[0.98] font-medium'
                      : 'bg-white text-gray-900 border-[#E5E7EB] hover:bg-gray-50 hover:border-gray-300 font-normal'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${userType === type ? 'text-[#368ff3]' : 'text-gray-900'}`} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-gray-200 pt-5">
            {isGuest ? (
              <div className="text-center py-8 text-gray-500">
                <p className="text-sm">Guest permissions are view-only and cannot be customized.</p>
              </div>
            ) : (
              <PermissionEditor
                permissions={permissions}
                tier={userType}
                onChange={handlePermissionChange}
                onBulkChange={handleBulkPermissionChange}
                disabled={loading}
              />
            )}
          </div>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-[#E5E7EB] mt-4">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => { resetForm(); setOpen(false); }} 
            disabled={loading}
            className="bg-white border-[#CBD5E1] text-[#1E293B] hover:bg-gray-50 hover:border-[#94A3B8]"
          >
            Cancel
          </Button>
          <Button 
            size="sm" 
            onClick={handleSave} 
            disabled={loading}
            className="bg-[#2463EB] text-white hover:bg-[#1e52d4] active:scale-[0.98] disabled:bg-[#E5E7EB] disabled:text-[#6B7280]"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : isEditMode ? "Save Changes" : "Create Template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
