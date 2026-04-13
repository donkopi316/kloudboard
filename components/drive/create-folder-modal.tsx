"use client";

import { useState } from "react";

import { getBackendUrl, getAuthHeaders } from "@/lib/api-client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface CreateFolderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  parentId?: string | null;
  onFolderCreated?: (folder?: any) => void;
}

export function CreateFolderModal({
  open,
  onOpenChange,
  projectId,
  parentId,
  onFolderCreated,
}: CreateFolderModalProps) {
  const [folderName, setFolderName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const { toast } = useToast();

  const handleCreate = async () => {
    if (!folderName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a folder name",
        variant: "destructive",
      });
      return;
    }

    if (!projectId) {
      toast({
        title: "Error",
        description: "Project ID is required",
        variant: "destructive",
      });
      return;
    }

    setIsCreating(true);
    try {
      const authHeaders = await getAuthHeaders();
      if (!authHeaders.Authorization) {
        toast({
          title: "Authentication Error",
          description: "Please log in again to continue",
          variant: "destructive",
        });
        setIsCreating(false);
        return;
      }

      const url = `${getBackendUrl()}/api/projects/${projectId}/drive/files`;
      const body = JSON.stringify({
        name: folderName.trim(),
        parentId: parentId || null,
      });

      let response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body,
      });

      if (response.status === 401) {
        try {
          const { createClient } = await import("@/lib/supabase/client");
          const { setAccessToken } = await import("@/lib/utils/token");
          const supabase = createClient();
          const { data: refreshData } = await supabase.auth.refreshSession();
          const session =
            refreshData?.session ??
            (await supabase.auth.getSession()).data?.session;
          if (session?.access_token) {
            setAccessToken(session.access_token);
            response = await fetch(url, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body,
            });
          }
        } catch {
          // fall through to error handling
        }
      }

      const data = await response.json().catch(() => ({}));
      if (data && typeof (data as { error?: string }).error === "string") {
        throw new Error((data as { error: string }).error);
      }
      if (!response.ok) {
        throw new Error(
          (data as { message?: string }).message ||
            (data as { error?: string }).error ||
            "Failed to create folder"
        );
      }

      toast({
        title: "Folder created",
        description: `"${folderName}" has been created`,
      });

      setFolderName("");
      onOpenChange(false);
      onFolderCreated?.(data);
    } catch (error) {
      console.error("Error creating folder:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Failed to create folder";
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New Folder</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="folder-name">Folder name</Label>
            <Input
              id="folder-name"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="Untitled folder"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleCreate();
                }
              }}
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button
            variant="dark"
            onClick={handleCreate}
            disabled={isCreating || !folderName.trim()}
          >
            {isCreating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
