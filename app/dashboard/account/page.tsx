"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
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

export default function AccountPage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [originalName, setOriginalName] = useState("");
  const [saving, setSaving] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showRemoveAvatarDialog, setShowRemoveAvatarDialog] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();
  const auth = useAuth();
  const hasUnsavedChangesRef = useRef(false);

  const hasUnsavedChanges = fullName !== originalName;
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
      if (href === "/dashboard/account") return;

      e.preventDefault();
      e.stopPropagation();
      setPendingNavigation(href);
      setShowDiscardDialog(true);
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  useEffect(() => {
    async function loadUser() {
      const user = auth?.user;
      if (!user) {
        router.push("/login");
        return;
      }
      setUser(user);
      setEmail(user.email || "");
      const name = user.user_metadata?.full_name || "";
      setFullName(name);
      setOriginalName(name);

      const { data: userData } = await supabase
        .from("users")
        .select(
          "subscription_status, subscription_plan, stripe_customer_id, avatar_url",
        )
        .eq("id", user.id)
        .single();

      setAvatarUrl(userData?.avatar_url || null);
      setLoading(false);
    }
    if (auth?.user) {
      loadUser();
    }
  }, [auth, router, supabase]);

  const compressImage = async (file: File): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = document.createElement("img");
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");

          const MAX_WIDTH = 400;
          const MAX_HEIGHT = 400;

          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          ctx?.drawImage(img, 0, 0, width, height);

          canvas.toBlob(
            (blob) => {
              if (blob) {
                resolve(blob);
              } else {
                reject(new Error("Canvas to Blob conversion failed"));
              }
            },
            "image/jpeg",
            0.85,
          );
        };
        img.onerror = reject;
      };
      reader.onerror = reject;
    });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast({
        title: "Invalid file type",
        description: "Please upload an image file",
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

      const { data: { user: currentUser }, error: userError } = await supabase.auth.getUser();

      if (userError || !currentUser) {
        toast({
          title: "Authentication error",
          description: "Please log in again to upload your avatar",
          variant: "destructive",
        });
        setUploading(false);
        return;
      }

      const { data: { session }, error: sessionError } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        toast({
          title: "Authentication error",
          description: "No authentication token available. Please log in again.",
          variant: "destructive",
        });
        setUploading(false);
        return;
      }

      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || '';
      let normalizedBackendUrl = backendUrl.replace(/\/$/, '');

      if (normalizedBackendUrl.endsWith('/api')) {
        normalizedBackendUrl = normalizedBackendUrl.replace(/\/api$/, '');
      }

      const url = `${normalizedBackendUrl}/api/uploads/avatar`;

      const response = await fetch(url, {
        method: "POST",
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        let errorMessage = "Upload failed";
        try {
          const error = await response.json();
          errorMessage = error.message || error.error || errorMessage;

          if (response.status === 401) {
            errorMessage = "Authentication expired. Please refresh the page and try again.";
          }
        } catch (e) {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      const avatar_url = data.url || data.avatar_url || data.data?.url;
      setAvatarUrl(avatar_url);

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

  const handleRemoveAvatar = async () => {
    if (!auth?.user?.id) {
      toast({
        title: "Error",
        description: "Please log in to remove your avatar",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    try {
      const { error } = await supabase
        .from('users')
        .update({
          avatar_url: null,
          avatar_manually_set: false
        })
        .eq('id', auth.user.id);

      if (error) {
        throw new Error(error.message || "Failed to remove avatar");
      }

      setAvatarUrl(null);
      toast({
        title: "Success",
        description: "Profile picture removed",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to remove avatar",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleSaveName = async () => {
    const trimmed = fullName.trim();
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
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({
        data: { full_name: fullName },
      });

      if (error) throw error;

      // Sync full name to payout_lines.freelancer_name for all lines where user is the freelancer
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (!sessionError && session?.access_token) {
        const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "";
        let normalizedBackendUrl = (backendUrl || "").replace(/\/$/, "");
        if (normalizedBackendUrl.endsWith("/api")) {
          normalizedBackendUrl = normalizedBackendUrl.replace(/\/api$/, "");
        }
        await fetch(`${normalizedBackendUrl}/api/auth/update-profile`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ full_name: fullName }),
        });
      }

      setOriginalName(fullName);
      toast({
        title: "Success",
        description: "Your name has been updated",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update name",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <AccountSkeleton />;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Profile</h1>
        <p className="text-sm text-gray-600 mt-1">
          Manage your personal information and account settings
        </p>
      </div>

      {/* Profile Details Card */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        {/* Avatar Row */}
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 pt-1">
            <h3 className="text-sm font-medium text-foreground">Profile Photo</h3>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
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
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 pt-2">
            <Label htmlFor="fullName" className="text-sm font-medium text-foreground">
              Full Name
            </Label>
            <p className="text-xs text-muted-foreground mt-1">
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
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 pt-2">
            <Label htmlFor="email" className="text-sm font-medium text-foreground">
              Email
            </Label>
            <p className="text-xs text-muted-foreground mt-1">
              Cannot be changed
            </p>
          </div>
          <div className="flex-1 max-w-sm">
            <Input
              id="email"
              type="email"
              value={email}
              disabled
              className="bg-gray-50 text-muted-foreground"
            />
          </div>
        </div>

        {/* Member Since Row */}
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 pt-2">
            <Label className="text-sm font-medium text-foreground">
              Member Since
            </Label>
          </div>
          <div className="flex-1 max-w-sm">
            <p className="text-sm text-muted-foreground pt-2">
              {user?.created_at ? new Date(user.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "N/A"}
            </p>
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
                onClick={() => setShowDiscardDialog(true)}
                disabled={saving}
              >
                Discard
              </Button>
            )}
            <Button
              type="button"
              variant="dark"
              size="sm"
              onClick={handleSaveName}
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
              Are you sure you want to remove your profile photo?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowRemoveAvatarDialog(false)}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                setShowRemoveAvatarDialog(false);
                handleRemoveAvatar();
              }}
              disabled={uploading}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {uploading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Remove Photo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
