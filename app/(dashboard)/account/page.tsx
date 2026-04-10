"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Camera, X } from "lucide-react";
import { AvatarImage } from "@/components/ui/avatar-image";
import { useToast } from "@/hooks/use-toast";
import { AccountSkeleton } from "@/components/skeletons/account-skeleton";
import { useAuth } from "@/contexts/auth-context";
import { compressImage } from "@/lib/utils/compress-image";
import { useAccountProfile } from "@/hooks/use-account-profile";

export default function AccountPage() {
  const [user, setUser] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [originalName, setOriginalName] = useState("");
  const [saving, setSaving] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [originalAvatarUrl, setOriginalAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showRemoveAvatarDialog, setShowRemoveAvatarDialog] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();
  const { user: authUser, loading: authLoading } = useAuth();
  const hasUnsavedChangesRef = useRef(false);
  const avatarSyncedFromServerRef = useRef(false);
  const queryClient = useQueryClient();
  const { data: profileRow, isLoading: profileLoading } = useAccountProfile();

  const normalizeAvatarUrl = (u: string | null | undefined) => u ?? null;
  const nameDirty = fullName !== originalName;
  const avatarDirty =
    normalizeAvatarUrl(avatarUrl) !== normalizeAvatarUrl(originalAvatarUrl);
  const hasUnsavedChanges = nameDirty || avatarDirty;
  hasUnsavedChangesRef.current = hasUnsavedChanges;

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
      if (href === "/account") return;

      e.preventDefault();
      e.stopPropagation();
      setPendingNavigation(href);
      setShowDiscardDialog(true);
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  useEffect(() => {
    if (!authLoading && !authUser) {
      router.push("/login");
      return;
    }

    if (!authUser) return;

    setUser(authUser);
    setEmail(authUser.email || "");
    const name = authUser.user_metadata?.full_name || "";
    setFullName(name);
    setOriginalName(name);
  }, [authUser, authLoading, router]);

  useEffect(() => {
    avatarSyncedFromServerRef.current = false;
  }, [authUser?.id]);

  useEffect(() => {
    if (!authUser?.id || !profileRow) return;
    if (avatarSyncedFromServerRef.current) return;
    const u = profileRow.avatar_url ?? null;
    setAvatarUrl(u);
    setOriginalAvatarUrl(u);
    avatarSyncedFromServerRef.current = true;
  }, [authUser?.id, profileRow]);

  const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  const MAX_AVATAR_SIZE = 5 * 1024 * 1024; // 5MB

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      toast({
        title: "Invalid file type",
        description: "Please upload a JPEG, PNG, or WebP image.",
        variant: "destructive",
      });
      return;
    }

    if (file.size > MAX_AVATAR_SIZE) {
      toast({
        title: "File too large",
        description: "Maximum file size is 5MB.",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    try {
      const compressedBlob = await compressImage(file);
      const compressedFile = new File([compressedBlob], file.name, {
        type: "image/jpeg",
      });

      const formData = new FormData();
      formData.append("file", compressedFile);

      const response = await fetch("/api/upload-avatar", {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!response.ok) {
        let errorMessage = "Upload failed";
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
          if (response.status === 401) {
            errorMessage = "Authentication expired. Please refresh the page and try again.";
          }
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      const newUrl = data.avatar_url || data.url;
      setAvatarUrl(newUrl);
      setOriginalAvatarUrl(newUrl ?? null);
      if (authUser?.id) {
        await queryClient.invalidateQueries({ queryKey: ["accountProfile", authUser.id] });
      }

      toast({
        title: "Success",
        description: "Profile picture updated successfully",
      });
    } catch (error: any) {
      toast({
        title: "Upload failed",
        description: error.message || "Failed to upload image",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const confirmRemoveAvatar = () => {
    setShowRemoveAvatarDialog(false);
    setAvatarUrl(null);
  };

  const handleSaveProfile = async () => {
    const nameChanged = fullName !== originalName;
    const normAvatar = normalizeAvatarUrl(avatarUrl);
    const normOriginalAvatar = normalizeAvatarUrl(originalAvatarUrl);
    const avatarRemovalPending =
      normAvatar === null && normOriginalAvatar !== null;

    if (!nameChanged && !avatarDirty) return;

    if (nameChanged) {
      const trimmed = fullName.trim();
      if (trimmed.length > 100) {
        toast({
          title: "Invalid Full Name",
          description: "Name must be 100 characters or fewer.",
          variant: "destructive",
        });
        return;
      }
      if (/\d/.test(trimmed)) {
        toast({
          title: "Invalid Full Name",
          description: "The Full Name field must not contain numbers. Please remove any numbers and try again.",
          variant: "destructive",
        });
        return;
      }
      const parts = trimmed.split(/\s+/).filter(Boolean);
      if (parts.length < 2) {
        toast({
          title: "Invalid Full Name",
          description: "Please enter your name in the format 'firstname lastname' (first name, space, then last name).",
          variant: "destructive",
        });
        return;
      }
    }

    setSaving(true);
    try {
      if (nameChanged) {
        const { error } = await supabase.auth.updateUser({
          data: { full_name: fullName },
        });

        if (error) throw error;

        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (!sessionError && session?.access_token) {
          const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "";
          let normalizedBackendUrl = (backendUrl || "").replace(/\/$/, "");
          if (normalizedBackendUrl.endsWith("/api")) {
            normalizedBackendUrl = normalizedBackendUrl.replace(/\/api$/, "");
          }
          const profileRes = await fetch(`${normalizedBackendUrl}/api/auth/update-profile`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ full_name: fullName }),
          });
          if (!profileRes.ok) {
            const errText = await profileRes.text().catch(() => "Sync failed");
            throw new Error(errText || "Failed to sync name to payouts");
          }
        }

        setOriginalName(fullName);
        if (authUser?.id) {
          await queryClient.invalidateQueries({ queryKey: ["accountProfile", authUser.id] });
        }
      }

      if (avatarRemovalPending) {
        const response = await fetch("/api/upload-avatar", {
          method: "DELETE",
          credentials: "include",
        });

        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          throw new Error(err.error || err.message || "Failed to remove avatar");
        }

        setOriginalAvatarUrl(null);
        if (authUser?.id) {
          await queryClient.invalidateQueries({ queryKey: ["accountProfile", authUser.id] });
        }
      }

      if (nameChanged && avatarRemovalPending) {
        toast({
          title: "Success",
          description: "Your profile has been updated",
        });
      } else if (nameChanged) {
        toast({
          title: "Success",
          description: "Your name has been updated",
        });
      } else {
        toast({
          title: "Success",
          description: "Profile picture removed",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to save changes",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || profileLoading || !authUser) {
    return <AccountSkeleton />;
  }

  return (
    <div className="space-y-8">
      <div className="animate-premium-in">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-gray-900">Profile</h1>
        <p className="text-[15px] text-gray-500 mt-1.5">
          Manage your personal information and account settings
        </p>
      </div>

      {/* Profile Details Card */}
      <div className="border border-gray-200/60 rounded-2xl overflow-hidden bg-white shadow-sm animate-premium-in-delay-1">
        {/* Avatar Row */}
        <div className="flex gap-10 px-8 py-6">
          <div className="w-48 flex-shrink-0 pt-1">
            <h3 className="text-sm font-medium text-gray-800">Profile Photo</h3>
            <p className="text-[13px] text-gray-400 mt-1.5 leading-relaxed">
              JPG, PNG, or WebP. Max 5MB. Will be resized to 400x400px.
            </p>
          </div>
          <div className="flex-1">
            <div className="relative inline-block group">
              <AvatarImage
                src={avatarUrl}
                alt={fullName || email}
                fallbackText={fullName}
                size="xl"
              />
              {uploading && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full">
                  <Loader2 className="h-6 w-6 animate-spin text-white" />
                </div>
              )}
              <button
                type="button"
                onClick={() => document.getElementById("avatar-upload")?.click()}
                disabled={uploading}
                className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Camera className="h-5 w-5 text-white" />
              </button>
              {avatarUrl && !uploading && (
                <button
                  type="button"
                  onClick={() => setShowRemoveAvatarDialog(true)}
                  className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center hover:bg-red-50 hover:border-red-200 transition-colors"
                >
                  <X className="h-3 w-3 text-gray-500 hover:text-red-500" />
                </button>
              )}
              <input
                id="avatar-upload"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarUpload}
                disabled={uploading}
              />
            </div>
          </div>
        </div>

        {/* Full Name Row */}
        <div className="flex gap-10 px-8 py-6 border-t border-gray-100">
          <div className="w-48 flex-shrink-0 pt-2">
            <Label htmlFor="fullName" className="text-sm font-medium text-gray-800">
              Full Name
            </Label>
            <p className="text-[13px] text-gray-400 mt-1.5">
              Enter first name, space, then last name (e.g. John Smith)
            </p>
          </div>
          <div className="flex-1 max-w-sm">
            <Input
              id="fullName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="First name Last name"
            />
          </div>
        </div>

        {/* Email Row */}
        <div className="flex gap-10 px-8 py-6 border-t border-gray-100">
          <div className="w-48 flex-shrink-0 pt-2">
            <Label htmlFor="email" className="text-sm font-medium text-gray-800">
              Email
            </Label>
            <p className="text-[13px] text-gray-400 mt-1.5">
              Cannot be changed
            </p>
          </div>
          <div className="flex-1 max-w-sm">
            <Input
              id="email"
              type="email"
              value={email}
              disabled
              className="bg-gray-100/60 text-gray-500 border-gray-200/40"
            />
          </div>
        </div>

        {/* Member Since Row */}
        <div className="flex gap-10 px-8 py-6 border-t border-gray-100">
          <div className="w-48 flex-shrink-0 pt-2">
            <Label className="text-sm font-medium text-gray-800">
              Member Since
            </Label>
          </div>
          <div className="flex-1 max-w-sm">
            <p className="text-sm text-gray-500 pt-2">
              {user?.created_at ? new Date(user.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "N/A"}
            </p>
          </div>
        </div>

        {/* Save Footer */}
        <div className="border-t border-gray-100 bg-gray-50/30 px-8 py-4 flex items-center justify-between">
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
              onClick={() => setShowDiscardDialog(true)}
              disabled={saving || uploading}
            >
              Discard
            </Button>
          )}
            <Button
              type="button"
              variant="dark"
              size="sm"
              onClick={handleSaveProfile}
              disabled={saving || uploading || !hasUnsavedChanges}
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
                setFullName(originalName);
                setAvatarUrl(originalAvatarUrl);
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

      <Dialog open={showRemoveAvatarDialog} onOpenChange={setShowRemoveAvatarDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Profile Photo</DialogTitle>
            <DialogDescription>
              Your photo will be removed after you click Save changes below.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowRemoveAvatarDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmRemoveAvatar}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Remove Photo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
