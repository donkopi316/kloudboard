"use client";

import { useState, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { apiFetch, getAuthHeaders } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Camera, X, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/auth-context";
interface GeneralSectionProps {
  project: any;
  onUpdate: () => void;
  isOwner: boolean;
  /** Optional ref the parent can use to trigger save (e.g. from navbar Save button). */
  saveRef?: React.MutableRefObject<{ save: () => Promise<void> } | null>;
  /** Called when hasUnsavedChanges changes so parent can show navbar Save button. */
  onHasUnsavedChangesChange?: (hasUnsaved: boolean) => void;
}

export function GeneralSection({
  project,
  onUpdate,
  isOwner,
  saveRef,
  onHasUnsavedChangesChange,
}: GeneralSectionProps) {
  const originalName = project?.name || "";
  const originalDescription = project?.description || "";
  const [projectName, setProjectName] = useState(originalName);
  const [projectDescription, setProjectDescription] = useState(originalDescription);
  const [logoUrl, setLogoUrl] = useState(project?.logo_url || null);
  const [saving, setSaving] = useState(false);

  const hasUnsavedChanges = projectName !== originalName || projectDescription !== originalDescription;
  const hasUnsavedChangesRef = useRef(false);
  hasUnsavedChangesRef.current = hasUnsavedChanges;
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [showRemoveLogoDialog, setShowRemoveLogoDialog] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const supabase = createClient();
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Re-sync local form state when the project prop changes (e.g. switching projects)
  useEffect(() => {
    setProjectName(project?.name || "");
    setProjectDescription(project?.description || "");
    setLogoUrl(project?.logo_url || null);
  }, [project?.id]);

  // Notify parent when unsaved changes state changes (for navbar Save button visibility)
  useEffect(() => {
    onHasUnsavedChangesChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onHasUnsavedChangesChange]);

  // Expose save to parent (e.g. for navbar Save button)
  useEffect(() => {
    if (!saveRef) return;
    saveRef.current = { save: handleSave };
    return () => {
      if (saveRef) saveRef.current = null;
    };
  }, [saveRef, projectName, projectDescription, originalName, originalDescription, project?.id]);

  // Browser tab close / refresh protection
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChangesRef.current) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Intercept client-side navigation via link clicks
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (!hasUnsavedChangesRef.current) return;

      const anchor = (e.target as HTMLElement).closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("http") || href.startsWith("#")) return;

      // Same page link, ignore
      if (href === "/settings" || href.startsWith("/settings?section=general")) return;

      e.preventDefault();
      e.stopPropagation();
      setPendingNavigation(href);
      setShowDiscardDialog(true);
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((word) => word[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !project) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/svg+xml",
    ];
    if (!allowedTypes.includes(file.type)) {
      toast({
        title: "Invalid file type",
        description: "Please upload a JPEG, PNG, WebP, GIF, or SVG image",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Maximum file size is 5MB",
        variant: "destructive",
      });
      return;
    }

    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const authHeaders = await getAuthHeaders();

      const res = await fetch(`/api/projects/${project.id}/logo`, {
        method: "POST",
        body: formData,
        headers: authHeaders,
      });

      if (res.ok) {
        const data = await res.json();
        setLogoUrl(data.logo_url);
        toast({
          title: "Success",
          description: "Project logo updated",
        });
        onUpdate();
        await queryClient.invalidateQueries({ queryKey: ["projects"] });
      } else {
        const error = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: error.error || "Failed to upload logo",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to upload logo",
        variant: "destructive",
      });
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveLogo = async () => {
    if (!project) return;

    setUploadingLogo(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/projects/${project.id}/logo`, {
        method: "DELETE",
        headers: authHeaders,
      });

      if (res.ok) {
        setLogoUrl(null);
        toast({
          title: "Success",
          description: "Project logo removed",
        });
        onUpdate();
        await queryClient.invalidateQueries({ queryKey: ["projects"] });
      } else {
        const error = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: error.error || "Failed to remove logo",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to remove logo",
        variant: "destructive",
      });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async () => {
    if (!project) return;

    setSaving(true);
    try {
      const { error } = await supabase
        .from("projects")
        .update({
          name: projectName,
          description: projectDescription,
        })
        .eq("id", project.id);

      if (error) throw error;

      toast({
        title: "Settings saved",
        description: "Your project settings have been updated successfully",
      });
      onUpdate();
      // Invalidate projects query so the sidebar and layout show the new project name without refresh
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;

    if (deleteConfirmation !== project.name) {
      toast({
        title: "Confirmation failed",
        description: "Please type the project name exactly as shown",
        variant: "destructive",
      });
      return;
    }

    setDeleting(true);
    try {
      const { error } = await supabase
        .from("projects")
        .delete()
        .eq("id", project.id);

      if (error) throw error;

      toast({
        title: "Project deleted",
        description: "Your project has been permanently deleted",
      });

      localStorage.removeItem("selectedProjectId");
      window.location.href = "/dashboard";
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete project",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
      setShowDeleteDialog(false);
      setDeleteConfirmation("");
    }
  };

  const handleLeaveProject = async () => {
    if (!project) return;

    setLeaving(true);
    try {
      if (!user) throw new Error("Not authenticated");

      const { data: membership, error: memberError } = await supabase
        .from("project_members")
        .select("id")
        .eq("project_id", project.id)
        .eq("user_id", user.user.id)
        .single();

      if (memberError || !membership) {
        throw new Error("Membership not found");
      }

      const response = await fetch(
        `/api/projects/${project.id}/team/${membership.id}`,
        {
          method: "DELETE",
        },
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to leave project");
      }

      toast({
        title: "Left project",
        description: "You have left the project successfully",
      });

      localStorage.removeItem("selectedProjectId");
      window.location.href = "/dashboard";
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to leave project",
        variant: "destructive",
      });
    } finally {
      setLeaving(false);
      setShowLeaveDialog(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Project Details Card */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        {/* Logo Row */}
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 pt-1">
            <h3 className="text-sm font-medium text-foreground">Project Logo</h3>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Square image, at least 200×200px. Max 5MB.
            </p>
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-4">
              <div className="relative group">
                <Avatar className="h-14 w-14 rounded-xl border border-gray-200">
                  <AvatarImage
                    src={logoUrl || "/logo.png"}
                    alt={projectName}
                    className="object-contain"
                  />
                  <AvatarFallback className="text-lg rounded-xl bg-primary/10 text-primary">
                    {getInitials(projectName)}
                  </AvatarFallback>
                </Avatar>

                {uploadingLogo && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-xl">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingLogo}
                  className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <Camera className="h-5 w-5 text-white" />
                </button>

                {logoUrl && !uploadingLogo && (
                  <button
                    type="button"
                    onClick={() => setShowRemoveLogoDialog(true)}
                    className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center hover:bg-red-50 hover:border-red-200 transition-colors"
                  >
                    <X className="h-3 w-3 text-gray-500 hover:text-red-500" />
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
                onChange={handleLogoUpload}
                className="hidden"
              />

            </div>
          </div>
        </div>

        {/* Name Row */}
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 pt-2">
            <Label htmlFor="projectName" className="text-sm font-medium text-foreground">
              Project Name
            </Label>
            <p className="text-xs text-muted-foreground mt-1">
              The name shown across the app
            </p>
          </div>
          <div className="flex-1 max-w-sm">
            <Input
              id="projectName"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="My Project"
            />
          </div>
        </div>

        {/* Description Row */}
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 pt-2">
            <Label htmlFor="projectDescription" className="text-sm font-medium text-foreground">
              Description
            </Label>
            <p className="text-xs text-muted-foreground mt-1">
              A short summary of your project
            </p>
          </div>
          <div className="flex-1 max-w-md">
            <Textarea
              id="projectDescription"
              value={projectDescription}
              onChange={(e) => setProjectDescription(e.target.value)}
              placeholder="Describe your project..."
              rows={3}
              className="resize-none"
            />
          </div>
        </div>

        {/* Save Footer */}
        <div className="border-t border-gray-200 bg-gray-50/50 px-6 py-3 flex items-center justify-between">
          <div>
            {hasUnsavedChanges && (
              <p className="text-xs text-amber-600 font-medium">You have unsaved changes</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {hasUnsavedChanges && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setProjectName(originalName);
                  setProjectDescription(originalDescription);
                }}
                disabled={saving}
              >
                Discard
              </Button>
            )}
            <Button
              type="button"
              variant="dark"
              size="sm"
              onClick={handleSave}
              disabled={saving || !hasUnsavedChanges}
            >
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        {isOwner ? (
          <div className="flex items-center justify-between px-6 py-5">
            <div className="flex items-center gap-4">
              <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-4 w-4 text-red-500" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900">Delete project</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Permanently delete this project and all associated data
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-red-600 hover:text-red-700 hover:bg-red-50"
              onClick={() => setShowDeleteDialog(true)}
            >
              Delete
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between px-6 py-5">
            <div className="flex items-center gap-4">
              <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-4 w-4 text-red-500" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900">Leave project</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Leave this project and lose access to all content
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-red-600 hover:text-red-700 hover:bg-red-50"
              onClick={() => setShowLeaveDialog(true)}
            >
              Leave
            </Button>
          </div>
        )}
      </div>

      <Dialog open={showRemoveLogoDialog} onOpenChange={setShowRemoveLogoDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Logo</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove the project logo? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowRemoveLogoDialog(false)}
              disabled={uploadingLogo}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                setShowRemoveLogoDialog(false);
                handleRemoveLogo();
              }}
              disabled={uploadingLogo}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {uploadingLogo && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Remove Logo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showLeaveDialog} onOpenChange={setShowLeaveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">
              Leave Project
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to leave this project? You will lose access
              to all content and will need to be re-invited by the project owner
              to rejoin.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowLeaveDialog(false)}
              disabled={leaving}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleLeaveProject}
              disabled={leaving}
            >
              {leaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Leave Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Delete Project</DialogTitle>
          <DialogDescription className="sr-only">Confirm project deletion</DialogDescription>

          {/* Header */}
          <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4 text-red-500" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-gray-900">Delete project</h2>
              <p className="text-sm text-gray-500">This action cannot be undone</p>
            </div>
          </div>

          {/* Content */}
          <div className="px-5 py-4 space-y-4">
            <p className="text-sm text-gray-600">
              This will permanently delete <span className="font-medium text-gray-900">{project?.name}</span> and all associated data including videos, team members, expenses, income records, and chat messages.
            </p>

            <div className="space-y-1.5">
              <Label
                htmlFor="delete-confirm"
                className="text-xs text-muted-foreground"
              >
                Type <span className="font-semibold text-gray-700">{project?.name}</span> to confirm
              </Label>
              <Input
                id="delete-confirm"
                value={deleteConfirmation}
                onChange={(e) => setDeleteConfirmation(e.target.value)}
                placeholder="Enter project name"
                autoComplete="off"
                className="h-10 border-[#E4E7EB] rounded-lg placeholder:text-[#9CA3AF]"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowDeleteDialog(false);
                setDeleteConfirmation("");
              }}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={handleDeleteProject}
              disabled={deleting || deleteConfirmation !== project?.name}
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete project
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showDiscardDialog} onOpenChange={(open) => {
        if (!open) {
          setShowDiscardDialog(false);
          setPendingNavigation(null);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard Changes</DialogTitle>
            <DialogDescription>
              Are you sure you want to discard your unsaved changes?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowDiscardDialog(false);
                setPendingNavigation(null);
              }}
            >
              Cancel
            </Button>
            <Button
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                setProjectName(originalName);
                setProjectDescription(originalDescription);
                setShowDiscardDialog(false);
                if (pendingNavigation) {
                  const nav = pendingNavigation;
                  setPendingNavigation(null);
                  router.push(nav);
                }
              }}
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
