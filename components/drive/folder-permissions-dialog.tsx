"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Users,
  Trash2,
  Loader2,
  UserPlus,
  Globe,
} from "lucide-react";

type PermissionLevel = "view" | "edit" | "upload" | "delete" | "manage";

interface PermissionFlags {
  view: boolean;
  edit: boolean;
  upload: boolean;
  delete: boolean;
  manage: boolean;
}

interface FolderPermission {
  id: string;
  folder_id: string;
  user_id: string | null;
  permission_level: PermissionLevel;
  inherit_to_children: boolean;
  user?: {
    user_id: string;
    full_name: string | null;
    email: string | null;
    avatar_url: string | null;
  };
}

interface ProjectMember {
  user_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  role: string;
}

interface FolderPermissionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  folderId: string;
  folderName: string;
  /** Called when a permission is successfully added (e.g. so the UI can switch Share → Unshare). */
  onPermissionAdded?: () => void;
}

const levelToFlags = (level: PermissionLevel): PermissionFlags => {
  switch (level) {
    case "manage": return { view: true, edit: true, upload: true, delete: true, manage: true };
    case "delete": return { view: true, edit: true, upload: true, delete: true, manage: false };
    case "upload": return { view: true, edit: true, upload: true, delete: false, manage: false };
    case "edit": return { view: true, edit: true, upload: false, delete: false, manage: false };
    case "view": return { view: true, edit: false, upload: false, delete: false, manage: false };
    default: return { view: true, edit: false, upload: false, delete: false, manage: false };
  }
};

const flagsToLevel = (flags: PermissionFlags): PermissionLevel => {
  if (flags.manage) return "manage";
  if (flags.delete) return "delete";
  if (flags.upload) return "upload";
  if (flags.edit) return "edit";
  return "view";
};

const getPermissionLabel = (flags: PermissionFlags): string => {
  if (flags.manage) return "Full Control";
  const perms: string[] = [];
  if (flags.view) perms.push("View");
  if (flags.edit) perms.push("Edit");
  if (flags.upload) perms.push("Upload");
  if (flags.delete) perms.push("Delete");
  return perms.join(", ") || "View";
};

export function FolderPermissionsDialog({
  open,
  onOpenChange,
  projectId,
  folderId,
  folderName,
  onPermissionAdded,
}: FolderPermissionsDialogProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [permissions, setPermissions] = useState<FolderPermission[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [selectedMember, setSelectedMember] = useState<string>("");
  const [selectedPermissions, setSelectedPermissions] = useState<PermissionFlags>({
    view: true,
    edit: false,
    upload: false,
    delete: false,
    manage: false,
  });
  const [inheritToChildren, setInheritToChildren] = useState(true);

  useEffect(() => {
    if (open) {
      fetchPermissions();
      fetchProjectMembers();
    }
  }, [open, folderId]);

  const fetchPermissions = async () => {
    try {
      setLoading(true);
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/folders/${folderId}/permissions`
      );
      if (response.ok) {
        const data = await response.json();
        setPermissions(data.permissions || []);
      } else {
        const errBody = await response.json().catch(() => ({}));
        const msg =
          (errBody as { error?: string }).error ||
          `Could not load permissions (${response.status})`;
        console.error("[folder permissions] GET failed:", response.status, errBody);
        setPermissions([]);
        toast({
          title: "Could not load sharing settings",
          description: msg,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error fetching permissions:", error);
      setPermissions([]);
      toast({
        title: "Could not load sharing settings",
        description: error instanceof Error ? error.message : "Network error",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchProjectMembers = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/team`);
      if (response.ok) {
        const data = await response.json();
        setProjectMembers(data.members || []);
      }
    } catch (error) {
      console.error("Error fetching members:", error);
    }
  };

  const addPermission = async () => {
    if (!selectedMember && selectedMember !== "all") return;

    setSaving(true);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/folders/${folderId}/permissions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: selectedMember === "all" ? null : selectedMember,
            permission_level: flagsToLevel(selectedPermissions),
            inherit_to_children: inheritToChildren,
          }),
        }
      );

      const data = await response.json().catch(() => ({}));
      const payload = data as { error?: string; success?: boolean };
      const errMsg = payload.error;
      const ok = response.ok && !errMsg && payload.success !== false;

      if (ok) {
        toast({ title: "Permission added" });
        onPermissionAdded?.();
        fetchPermissions();
        setSelectedMember("");
        setSelectedPermissions({ view: true, edit: false, upload: false, delete: false, manage: false });
      } else {
        toast({
          title: errMsg || "Failed to add permission",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({ title: "Failed to add permission", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const updatePermission = async (permissionId: string, newFlags: PermissionFlags) => {
    const permission = permissions.find(p => p.id === permissionId);
    if (!permission) return;

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/folders/${folderId}/permissions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: permission.user_id,
            permission_level: flagsToLevel(newFlags),
            inherit_to_children: permission.inherit_to_children,
          }),
        }
      );

      const data = await response.json().catch(() => ({}));
      const payload = data as { error?: string; success?: boolean };
      const errMsg = payload.error;
      const ok = response.ok && !errMsg && payload.success !== false;

      if (ok) {
        setPermissions(prev =>
          prev.map(p => (p.id === permissionId ? { ...p, permission_level: flagsToLevel(newFlags) } : p))
        );
      } else {
        toast({
          title: errMsg || "Failed to update permission",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({ title: "Failed to update permission", variant: "destructive" });
    }
  };

  const removePermission = async (permissionId: string) => {
    try {
      const params = new URLSearchParams();
      params.set("permissionId", permissionId);

      const response = await apiFetch(
        `/api/projects/${projectId}/drive/folders/${folderId}/permissions?${params}`,
        { method: "DELETE" }
      );

      const data = await response.json().catch(() => ({}));
      const payload = data as { error?: string; success?: boolean };
      const errMsg = payload.error;
      const ok = response.ok && !errMsg && payload.success !== false;

      if (ok) {
        setPermissions(prev => prev.filter(p => p.id !== permissionId));
        toast({ title: "Permission removed" });
      } else {
        toast({
          title: errMsg || "Failed to remove permission",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({ title: "Failed to remove permission", variant: "destructive" });
    }
  };

  const togglePermission = (key: keyof PermissionFlags) => {
    setSelectedPermissions(prev => {
      const newFlags = { ...prev };

      if (key === "manage") {
        if (!prev.manage) {
          return { view: true, edit: true, upload: true, delete: true, manage: true };
        } else {
          return { view: true, edit: false, upload: false, delete: false, manage: false };
        }
      }

      newFlags[key] = !prev[key];
      newFlags.view = true;
      if (newFlags.view && newFlags.edit && newFlags.upload && newFlags.delete) {
        newFlags.manage = true;
      } else {
        newFlags.manage = false;
      }
      return newFlags;
    });
  };

  const availableMembers = projectMembers.filter(
    member => member.user_id && member.role !== 'owner'
  );

  const membersWithoutPermissions = availableMembers.filter(
    member => !permissions.some(p => p.user_id === member.user_id)
  );

  const hasDefaultPermission = permissions.some(p => p.user_id === null);

  const selectionPendingAdd =
    Boolean(selectedMember) &&
    (selectedMember === "all" ||
      membersWithoutPermissions.some(m => m.user_id === selectedMember));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" aria-describedby="folder-share-description">
        <DialogHeader>
          <DialogTitle>Share "{folderName}"</DialogTitle>
          <DialogDescription id="folder-share-description">
            Choose who can access this folder besides owners. Pick someone below, adjust their permissions,
            then click Add — they appear under People with access once saved. Owners always have full access.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pr-3">
          <div className="space-y-3 py-3 bg-muted/50 rounded-lg">
            <Label className="text-sm font-medium">Add people</Label>

            <Select value={selectedMember} onValueChange={setSelectedMember}>
              <SelectTrigger>
                <SelectValue placeholder="Select a member..." />
              </SelectTrigger>
              <SelectContent>
                {!hasDefaultPermission && (
                  <SelectItem value="all">
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4" />
                      All project members
                    </div>
                  </SelectItem>
                )}
                {membersWithoutPermissions.map((member) => (
                  <SelectItem key={member.user_id} value={member.user_id}>
                    <div className="flex items-center gap-2">
                      <Avatar className="h-5 w-5">
                        <AvatarImage src={member.avatar_url || undefined} />
                        <AvatarFallback className="text-[10px]">
                          {(member.full_name || member.email || "?")[0].toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span>{member.full_name || member.email?.split("@")[0]}</span>
                      <span className="text-xs text-muted-foreground">
                        ({member.role === 'member' ? 'Member' : member.role === 'guest' ? 'Guest' : member.role})
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {selectionPendingAdd && (
              <p className="text-xs text-muted-foreground">
                Not saved yet — click Add to grant access and list them below.
              </p>
            )}

            {selectedMember && (
              <div className="space-y-2 pt-2">
                <Label className="text-xs text-muted-foreground">Permissions</Label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={selectedPermissions.view}
                      disabled
                    />
                    View
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={selectedPermissions.edit}
                      onCheckedChange={() => togglePermission("edit")}
                    />
                    Edit
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={selectedPermissions.upload}
                      onCheckedChange={() => togglePermission("upload")}
                    />
                    Upload
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={selectedPermissions.delete}
                      onCheckedChange={() => togglePermission("delete")}
                    />
                    Delete
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer col-span-2 pt-1 border-t">
                    <Checkbox
                      checked={selectedPermissions.manage}
                      onCheckedChange={() => togglePermission("manage")}
                    />
                    Full Control (all permissions)
                  </label>
                </div>
              </div>
            )}

            {selectedMember && (
              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2">
                  <Switch
                    id="inherit"
                    checked={inheritToChildren}
                    onCheckedChange={setInheritToChildren}
                  />
                  <Label htmlFor="inherit" className="text-xs text-muted-foreground">
                    Apply to subfolders
                  </Label>
                </div>
                <Button onClick={addPermission} disabled={saving} size="sm">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4 mr-2" />}
                  Add
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">People with access</Label>

            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : permissions.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground text-sm">
                <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
                No folder-specific shares saved yet. Owners always have access.
                <br />
                Add someone above, then click Add — they appear here once saved.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {permissions.map((permission) => {
                  const flags = levelToFlags(permission.permission_level);
                  return (
                    <div
                      key={permission.id}
                      className="flex items-center justify-between p-3 rounded-lg border bg-background"
                    >
                      <div className="flex items-center gap-3">
                        {permission.user_id ? (
                          <>
                            <Avatar className="h-8 w-8">
                              <AvatarImage src={permission.user?.avatar_url || undefined} />
                              <AvatarFallback>
                                {(permission.user?.full_name || permission.user?.email || "?")[0].toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-sm font-medium">
                                {permission.user?.full_name || permission.user?.email?.split("@")[0]}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {getPermissionLabel(flags)}
                                {permission.inherit_to_children && " • Subfolders"}
                              </p>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                              <Globe className="h-4 w-4 text-muted-foreground" />
                            </div>
                            <div>
                              <p className="text-sm font-medium">All project members</p>
                              <p className="text-xs text-muted-foreground">
                                {getPermissionLabel(flags)}
                              </p>
                            </div>
                          </>
                        )}
                      </div>

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => removePermission(permission.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
