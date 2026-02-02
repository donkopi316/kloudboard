"use client";

import { useState, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Loader2, AlertTriangle, Camera, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/auth-context";
interface GeneralSectionProps {
  project: any;
  onUpdate: () => void;
  isOwner: boolean;
}

export function GeneralSection({
  project,
  onUpdate,
  isOwner,
}: GeneralSectionProps) {
  const [projectName, setProjectName] = useState(project?.name || "");
  const [projectDescription, setProjectDescription] = useState(
    project?.description || "",
  );
  const [logoUrl, setLogoUrl] = useState(project?.logo_url || null);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const supabase = createClient();
  const router = useRouter();
  const { user } = useAuth();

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

      const res = await apiFetch(`/api/projects/${project.id}/logo`, {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        setLogoUrl(data.logo_url);
        toast({
          title: "Success",
          description: "Project logo updated",
        });
        onUpdate();
      } else {
        const error = await res.json();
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
      const res = await apiFetch(`/api/projects/${project.id}/logo`, {
        method: "DELETE",
      });

      if (res.ok) {
        setLogoUrl(null);
        toast({
          title: "Success",
          description: "Project logo removed",
        });
        onUpdate();
      } else {
        const error = await res.json();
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
      <div>
        <h1 className="text-xl font-semibold text-foreground">General</h1>
        <p className="text-sm text-gray-500 mt-1">
          Manage your project's basic information
        </p>
        <p className="text-sm mt-8" style={{ color: "white" }}>
          Manage who has access to this project
        </p>
      </div>

      <div className="space-y-4">
        <h2 className="text-sm font-medium text-gray-500">Project Logo</h2>
        <div className="flex items-center gap-4">
          <div className="relative group">
            <Avatar className="h-16 w-16 rounded-xl border border-gray-100">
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
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
            onChange={handleLogoUpload}
            className="hidden"
          />

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingLogo}
            >
              {uploadingLogo ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Upload"
              )}
            </Button>

            {logoUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRemoveLogo}
                disabled={uploadingLogo}
                className="text-muted-foreground hover:text-destructive"
              >
                Remove
              </Button>
            )}
          </div>
        </div>
        <p className="text-xs text-gray-500 mt-1">
          Square image, at least 200×200px. Max 5MB.
        </p>
      </div>

      <div className="border-t border-gray-100" />

      <div className="space-y-4">
        <h2 className="text-sm font-medium text-gray-500">Project Details</h2>

        <div className="space-y-2">
          <Label htmlFor="projectName" className="text-sm">
            Name
          </Label>
          <Input
            id="projectName"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="My Project"
            className="max-w-md"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="projectDescription" className="text-sm">
            Description
          </Label>
          <Textarea
            id="projectDescription"
            value={projectDescription}
            onChange={(e) => setProjectDescription(e.target.value)}
            placeholder="Describe your project..."
            rows={3}
            className="max-w-md resize-none"
          />
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            width: "120px",
            height: "30px",
            padding: 0,
            fontSize: "13px",
            background: "#2463eb",
            color: "#fff",
          }}
        >
          {saving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            "Save Changes"
          )}
        </button>
      </div>

      <div className="border-t border-gray-100" />

      <div className="space-y-4">
        <h2 className="text-[15px] font-medium text-[#ef4444] mb-2">
          Danger Zone
        </h2>
        {isOwner ? (
          <div
            className="flex items-center justify-between px-4 py-2 border rounded-lg"
            style={{ borderColor: "#fca5a5", background: "#fef6f6" }}
          >
            <div>
              <p className="text-[15px] font-semibold text-gray-900 mb-0">
                Delete project
              </p>
              <p className="text-[14px] text-[#64748b] font-normal mt-1 mb-0">
                Permanently delete this project and all data
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDeleteDialog(true)}
              className="rounded-md text-white text-[14px] font-medium px-5 py-[7px] border-0 transition-colors"
              style={{
                background: "#ef4444",
                minWidth: 70,
                height: 32,
                cursor: "pointer",
              }}
              onMouseOver={(e) =>
                (e.currentTarget.style.background = "#dc2626")
              }
              onMouseOut={(e) => (e.currentTarget.style.background = "#ef4444")}
            >
              Delete
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between py-3 px-4 border border-[#FECACA] rounded-lg bg-[#FEF2F2]">
            <div>
              <p className="text-lg font-bold text-gray-900">Leave project</p>
              <p className="text-sm text-gray-500 font-normal">
                Leave this project and lose access
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLeaveDialog(true)}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-md bg-[#EF4444] text-white text-base font-semibold px-4 py-2 border-0 hover:bg-[#DC2626] active:bg-[#B91C1C] transition-colors"
            >
              Leave
            </button>
          </div>
        )}
      </div>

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
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-[#DC2626]">
              Delete Project
            </DialogTitle>
            <DialogDescription className="text-base text-gray-700 font-normal">
              This action cannot be undone. This will permanently delete your
              project and all associated data!
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label
                htmlFor="delete-confirm"
                className="text-base font-semibold text-gray-900"
              >
                Type <span className="font-bold">{project?.name}</span> to
                confirm
              </Label>
              <Input
                id="delete-confirm"
                value={deleteConfirmation}
                onChange={(e) => setDeleteConfirmation(e.target.value)}
                placeholder="Enter project name"
                autoComplete="off"
                className="h-11 border border-gray-300 rounded-lg placeholder:text-gray-400 placeholder:italic"
              />
            </div>
          </div>

          <DialogFooter>
            <button
              type="button"
              onClick={() => {
                setShowDeleteDialog(false);
                setDeleteConfirmation("");
              }}
              disabled={deleting}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-white text-gray-700 text-base font-medium px-4 py-2 border border-gray-300 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeleteProject}
              disabled={deleting || deleteConfirmation !== project?.name}
              className={`inline-flex items-center justify-center whitespace-nowrap rounded-lg text-white text-base font-semibold px-4 py-2 border-0 transition-colors ${
                deleting || deleteConfirmation !== project?.name
                  ? "bg-[#FCA5A5] cursor-not-allowed"
                  : "bg-[#EF4444] hover:bg-[#DC2626] active:bg-[#B91C1C]"
              }`}
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete Project
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
