"use client";

import { useState, useRef } from "react";

import { apiFetch, getAuthHeaders } from "@/lib/api-client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Loader2, Trash2 } from "lucide-react";

interface ProjectSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  currentName: string;
  currentLogoUrl?: string | null;
  onSuccess: () => void;
}

export function ProjectSettingsDialog({
  open,
  onOpenChange,
  projectId,
  currentName,
  currentLogoUrl,
  onSuccess,
}: ProjectSettingsDialogProps) {
  const [name, setName] = useState(currentName);
  const [logoUrl, setLogoUrl] = useState(currentLogoUrl);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleSave = async () => {
    if (!name.trim()) {
      toast({
        title: "Error",
        description: "Project name cannot be empty",
        variant: "destructive",
      });
      return;
    }

    if (name.trim() === currentName) {
      onOpenChange(false);
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });

      if (res.ok) {
        toast({
          title: "Success",
          description: "Project updated successfully",
        });
        onSuccess();
        onOpenChange(false);
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to update project",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to update project",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"];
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

      const res = await fetch(`/api/projects/${projectId}/logo`, {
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
        onSuccess();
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
    setUploadingLogo(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/projects/${projectId}/logo`, {
        method: "DELETE",
        headers: authHeaders,
      });

      if (res.ok) {
        setLogoUrl(null);
        toast({
          title: "Success",
          description: "Project logo removed",
        });
        onSuccess();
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

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((word) => word[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] bg-white border border-[#e2e5e9] rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold text-[#111827]">
            Project Settings
          </DialogTitle>
          <DialogDescription className="text-sm text-[#6b7280]">
            Update your project name and logo
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {}
          <div className="flex flex-col items-center gap-4">
            <div className="relative group">
              <Avatar className="h-20 w-20 border border-[#e2e5e9]">
                <AvatarImage src={logoUrl || undefined} alt={name} />
                <AvatarFallback className="text-xl bg-[#eef2ff] text-[#2563eb]">
                  {getInitials(name)}
                </AvatarFallback>
              </Avatar>
              
              {uploadingLogo && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full">
                  <Loader2 className="h-6 w-6 animate-spin text-white" />
                </div>
              )}
              
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingLogo}
                className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Camera className="h-6 w-6 text-white" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
              onChange={handleLogoUpload}
              className="hidden"
            />

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingLogo}
                className="rounded-full border-[#e2e5e9] text-[#111827] hover:bg-[#f8fafc] hover:text-[#111827]"
              >
                {uploadingLogo ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Camera className="h-4 w-4 mr-2" />
                )}
                Upload Logo
              </Button>
              
              {logoUrl && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRemoveLogo}
                  disabled={uploadingLogo}
                  className="rounded-full border-[#e2e5e9] text-[#ef4444] hover:text-[#dc2626] hover:border-[#f3b4b4]"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Remove
                </Button>
              )}
            </div>
          </div>

          {}
          <div className="space-y-2">
            <Label htmlFor="projectName" className="text-sm font-medium text-[#111827]">
              Project Name
            </Label>
            <Input
              id="projectName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter project name"
              className="h-10 border-[#e2e5e9] text-[#111827] placeholder:text-[#9aa3b2] focus-visible:ring-0 focus-visible:border-[#cbd5f5]"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !saving) {
                  handleSave();
                }
              }}
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="rounded-full border-[#e2e5e9] text-[#111827] hover:bg-[#f8fafc]"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || !name.trim()}
            className="rounded-full bg-[#2563eb] text-white hover:bg-[#1d4ed8] disabled:bg-[#c7d2fe] disabled:text-white"
          >
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
