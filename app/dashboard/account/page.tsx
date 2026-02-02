"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, CreditCard, Calendar, Upload, X, Camera } from "lucide-react";
import { AvatarImage } from "@/components/ui/avatar-image";
import { useToast } from "@/hooks/use-toast";
import { AccountSkeleton } from "@/components/skeletons/account-skeleton";
import { useAuth } from "@/contexts/auth-context";

export default function AccountPage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [saving, setSaving] = useState(false);
  const [subscriptionData, setSubscriptionData] = useState<any>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();
  const auth = useAuth();

  useEffect(() => {
    async function loadUser() {
      const user = auth?.user;
      if (!user) {
        router.push("/login");
        return;
      }
      setUser(user);
      setEmail(user.email || "");
      setFullName(user.user_metadata?.full_name || "");

      const { data: userData } = await supabase
        .from("users")
        .select(
          "subscription_status, subscription_plan, stripe_customer_id, avatar_url",
        )
        .eq("id", user.id)
        .single();

      setSubscriptionData(userData);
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

      // Get fresh user to ensure token is valid (this will refresh session if needed)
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

      // Get session after getUser (which may have refreshed it)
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

      // Use backend API endpoint with fresh token
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || '';
      let normalizedBackendUrl = backendUrl.replace(/\/$/, '');
      
      // Remove /api from end if present
      if (normalizedBackendUrl.endsWith('/api')) {
        normalizedBackendUrl = normalizedBackendUrl.replace(/\/api$/, '');
      }
      
      const url = `${normalizedBackendUrl}/api/uploads/avatar`;

      // Ensure we don't set Content-Type header - browser will set it with boundary for FormData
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
          
          // If unauthorized, suggest refreshing the page
          if (response.status === 401) {
            errorMessage = "Authentication expired. Please refresh the page and try again.";
          }
        } catch (e) {
          // If response isn't JSON, use status text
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
      // Update user record to remove avatar URL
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
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({
        data: { full_name: fullName },
      });

      if (error) throw error;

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

      <div className="bg-card rounded-xl p-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-foreground">
            Profile Information
          </h2>
          <p className="text-base font-normal text-muted-foreground mt-1">
            Update your personal details and profile picture
          </p>
        </div>
        <div className="space-y-6">
          {}
          <div className="flex flex-col items-center gap-4 pb-6 border-b">
            <div className="relative">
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
            </div>
            <div className="flex gap-2">
              <label htmlFor="avatar-upload">
                <button
                  type="button"
                  disabled={uploading}
                  className="group inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-card text-sm font-normal text-foreground border border-border px-4 py-2.5 hover:bg-accent transition-colors cursor-pointer disabled:opacity-50"
                  onClick={() =>
                    document.getElementById("avatar-upload")?.click()
                  }
                >
                  <Camera className="mr-2 h-4 w-4 text-foreground group-hover:text-primary transition-colors" />
                  <span className="group-hover:text-primary transition-colors">
                    {avatarUrl ? "Change Photo" : "Upload Photo"}
                  </span>
                </button>
              </label>
              <input
                id="avatar-upload"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarUpload}
                disabled={uploading}
              />
              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={uploading}
                  className="group inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-card text-sm font-normal text-foreground border border-border px-4 py-2.5 hover:bg-accent transition-colors disabled:opacity-50"
                >
                  <X className="mr-2 h-4 w-4 text-foreground group-hover:text-primary transition-colors" />
                  <span className="group-hover:text-primary transition-colors">
                    Remove
                  </span>
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground text-center">
              JPG, PNG, or WebP. Max 5MB. Will be resized to 400x400px.
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label
                htmlFor="fullName"
                className="text-sm font-bold text-foreground"
              >
                Full Name
              </Label>
              <Input
                id="fullName"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                className="h-[38px] rounded-md border-border text-base text-foreground placeholder:text-muted-foreground"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveName}
              disabled={saving || !fullName.trim()}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-md bg-primary text-primary-foreground text-base font-normal px-4 py-2 border-0 hover:bg-primary-hover active:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Name
            </button>

            <div className="space-y-2">
              <Label
                htmlFor="email"
                className="text-sm font-bold text-foreground"
              >
                Email
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                disabled
                className="h-[38px] rounded-md border-border bg-card text-base text-muted-foreground"
              />
              <p className="text-xs text-muted-foreground italic">
                Your email address cannot be changed
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-bold text-gray-900">
                Member Since
              </Label>
              <Input
                value={user?.created_at ? new Date(user.created_at).toLocaleDateString() : "N/A"}
                disabled
                className="h-[38px] rounded-md border-border bg-card text-base text-muted-foreground"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
