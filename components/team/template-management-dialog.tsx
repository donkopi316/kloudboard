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
import { Loader2, Plus, Pencil, Users, UserCheck, User, SlidersHorizontal } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ProjectPermissions } from "@/lib/types/team.types";
import { PermissionEditor, DEFAULT_CHANNEL_PERMS } from "@/components/permissions";
import {
  PermissionKey,
  RoleTier,
  Permissions,
  getDefaultPermissions,
  fromDbPermissions,
  toDbPermissions,
} from "@/lib/permissions";
import { createClient } from "@/lib/supabase/client";

export type TemplateSavedPayload = { role: string; permissions: ProjectPermissions };

interface TemplateManagementDialogProps {
  projectId: string;
  onSaved: (updated?: TemplateSavedPayload) => void | Promise<void>;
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
  const [userType, setUserType] = useState<'member' | 'guest'>('member');
  const [loading, setLoading] = useState(false);
  const [permissions, setPermissions] = useState<Partial<Permissions>>(() =>
    getDefaultPermissions('member')
  );
  const [channels, setChannels] = useState<{ id: string; name: string; type: string }[]>([]);
  const [channelPermissions, setChannelPermissions] = useState<Record<string, Record<string, boolean>>>({});
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string>("");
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

  const loadChannels = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("chat_channels")
        .select("id, name, type")
        .eq("project_id", projectId)
        .in("type", ["general", "channel"])
        .order("created_at");

      if (error) {
        console.error("Error loading channels:", error);
        return;
      }

      const channelList = data || [];
      setChannels(channelList);
      return channelList;
    } catch (error) {
      console.error("Error loading channels:", error);
    }
  }, [supabase, projectId]);

  useEffect(() => {
    if (open && projectId) {
      loadChannels().then((channelList) => {
        let chPerms: Record<string, Record<string, boolean>> = {};
        if (existingTemplate && isEditMode) {
          // Load channel_permissions from stored template
          const stored = (existingTemplate.permissions as any)?.channel_permissions as Record<string, Record<string, boolean>> | undefined;
          if (stored && channelList) {
            channelList.forEach(ch => {
              if (stored[ch.id]) {
                chPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS, ...stored[ch.id] };
              } else {
                chPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS };
              }
            });
          } else if (channelList) {
            channelList.forEach(ch => { chPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
          }
        } else if (channelList) {
          channelList.forEach(ch => { chPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
        }
        setChannelPermissions(chPerms);

        // Capture initial snapshot for unsaved changes detection
        const initName = (existingTemplate && isEditMode) ? existingTemplate.role : "";
        const initType = (existingTemplate && isEditMode)
          ? ((existingTemplate.permissions as any).role_tier || 'member')
          : 'member';
        const initPerms = (existingTemplate && isEditMode)
          ? fromDbPermissions(existingTemplate.permissions as any)
          : getDefaultPermissions('member');
        setInitialSnapshot(JSON.stringify({ templateName: initName, userType: initType, permissions: initPerms, channelPermissions: chPerms }));
      });
    }
  }, [open, projectId, loadChannels, existingTemplate, isEditMode]);

  useEffect(() => {
    if (open && projectId) {
      loadChannels().then((channelList) => {
        let chPerms: Record<string, Record<string, boolean>> = {};
        if (existingTemplate && isEditMode) {
          // Load channel_permissions from stored template
          const stored = (existingTemplate.permissions as any)?.channel_permissions as Record<string, Record<string, boolean>> | undefined;
          if (stored && channelList) {
            channelList.forEach(ch => {
              if (stored[ch.id]) {
                chPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS, ...stored[ch.id] };
              } else {
                chPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS };
              }
            });
          } else if (channelList) {
            channelList.forEach(ch => { chPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
          }
        } else if (channelList) {
          channelList.forEach(ch => { chPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
        }
        setChannelPermissions(chPerms);

        // Capture initial snapshot for unsaved changes detection
        const initName = (existingTemplate && isEditMode) ? existingTemplate.role : "";
        const initType = (existingTemplate && isEditMode)
          ? ((existingTemplate.permissions as any).role_tier || 'freelancer')
          : 'freelancer';
        const initPerms = (existingTemplate && isEditMode)
          ? fromDbPermissions(existingTemplate.permissions as any)
          : getDefaultPermissions('freelancer');
        setInitialSnapshot(JSON.stringify({ templateName: initName, userType: initType, permissions: initPerms, channelPermissions: chPerms }));
      });
    }
  }, [open, projectId, loadChannels, existingTemplate, isEditMode]);

  useEffect(() => {
    if (open && existingTemplate && isEditMode) {
      setTemplateName(existingTemplate.role);
      const newPerms = fromDbPermissions(existingTemplate.permissions as any);
      setPermissions(newPerms);
      setUserType((existingTemplate.permissions as any).role_tier || 'member');
    }
  }, [open, existingTemplate, isEditMode]);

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
      // Restore channel_permissions from template
      const stored = (existingTemplate.permissions as any)?.channel_permissions as Record<string, Record<string, boolean>> | undefined;
      if (stored) {
        const merged: Record<string, Record<string, boolean>> = {};
        channels.forEach(ch => {
          if (stored[ch.id]) {
            merged[ch.id] = { ...DEFAULT_CHANNEL_PERMS, ...stored[ch.id] };
          } else {
            merged[ch.id] = { ...DEFAULT_CHANNEL_PERMS };
          }
        });
        setChannelPermissions(merged);
      }
      // Restore channel_permissions from template
      const stored = (existingTemplate.permissions as any)?.channel_permissions as Record<string, Record<string, boolean>> | undefined;
      if (stored) {
        const merged: Record<string, Record<string, boolean>> = {};
        channels.forEach(ch => {
          if (stored[ch.id]) {
            merged[ch.id] = { ...DEFAULT_CHANNEL_PERMS, ...stored[ch.id] };
          } else {
            merged[ch.id] = { ...DEFAULT_CHANNEL_PERMS };
          }
        });
        setChannelPermissions(merged);
      }
    } else {
      setTemplateName("");
      setUserType('member');
      setPermissions(getDefaultPermissions('member'));
      const defaultPerms: Record<string, Record<string, boolean>> = {};
      channels.forEach(ch => { defaultPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
      setChannelPermissions(defaultPerms);
    }
  }

  function handlePermissionChange(key: PermissionKey, value: boolean) {
    setPermissions(prev => ({ ...prev, [key]: value }));
  }

  function handleBulkPermissionChange(updates: Partial<Permissions>) {
    setPermissions(prev => ({ ...prev, ...updates }));
  }

  function handleChannelToggle(channelId: string, enabled: boolean) {
    setChannelPermissions(prev => {
      if (enabled) {
        return { ...prev, [channelId]: { ...DEFAULT_CHANNEL_PERMS } };
      } else {
        const next = { ...prev };
        delete next[channelId];
        return next;
      }
    });
  }

  function handleChannelPermChange(channelId: string, permKey: string, value: boolean) {
    setChannelPermissions(prev => ({
      ...prev,
      [channelId]: { ...prev[channelId], [permKey]: value },
    }));
  }

  function handleBulkChannelToggle(enabled: boolean) {
    if (enabled) {
      const allPerms: Record<string, Record<string, boolean>> = {};
      channels.forEach(ch => { allPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
      setChannelPermissions(allPerms);
    } else {
      setChannelPermissions({});
    }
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
          permissions: { ...dbPermissions, channel_permissions: channelPermissions },
        }),
      });

      const data = await response.json();

      if (response.ok) {
        toast({
          title: isEditMode ? "Template updated" : "Template created",
          description: `"${templateName}" has been ${isEditMode ? 'updated' : 'saved'} successfully`,
        });
        resetForm();
        if (isEditMode && existingTemplate && data.permissions) {
          await Promise.resolve(onSaved({ role: existingTemplate.role, permissions: data.permissions }));
        } else {
          await Promise.resolve(onSaved());
        }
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

  const currentSnapshot = JSON.stringify({ templateName, userType, permissions, channelPermissions });
  const hasUnsavedChanges = initialSnapshot !== "" && currentSnapshot !== initialSnapshot;

  function handleCloseDialog() {
    if (hasUnsavedChanges) {
      setShowUnsavedWarning(true);
    } else {
      resetForm();
      setOpen(false);
    }
  }

  function handleDiscardChanges() {
    setShowUnsavedWarning(false);
    resetForm();
    setOpen(false);
  }

  const isGuest = userType === 'guest';

  return (
    <Dialog open={open} onOpenChange={(newOpen) => {
      if (!newOpen) {
        handleCloseDialog();
      } else {
        setOpen(true);
      }
    }}>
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
                  { type: 'member' as const, icon: Users, label: 'Member' },
                ].map(({ type, icon: Icon, label }) => {
                  const isActive = userType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setUserType(type)}
                      disabled={loading}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-sm transition-all ${isActive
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
                channels={channels}
                channelPermissions={channelPermissions}
                onChannelToggle={handleChannelToggle}
                onChannelPermChange={handleChannelPermChange}
                onBulkChannelToggle={handleBulkChannelToggle}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-between shrink-0">
          {hasUnsavedChanges ? (
            <p className="text-xs text-amber-600 font-medium">Unsaved changes</p>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCloseDialog}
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
        </div>
      </DialogContent>

      <AlertDialog open={showUnsavedWarning} onOpenChange={setShowUnsavedWarning}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You have unsaved changes</AlertDialogTitle>
            <AlertDialogDescription>
              Your changes will be lost if you don&apos;t save them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowUnsavedWarning(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDiscardChanges}
              className="bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
