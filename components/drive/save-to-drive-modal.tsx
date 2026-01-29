"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import {
  Folder,
  ChevronRight,
  ChevronDown,
  Loader2,
  HardDrive,
  Home,
  FolderPlus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getBackendBase } from "@/lib/chat-api";
import { createClient } from "@/lib/supabase/client";

interface FolderItem {
  id: string;
  name: string;
  parent_id: string | null;
}

interface SaveToDriveModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  file: {
    name: string;
    url?: string;
    blob?: Blob;
    mimeType?: string;
  };
  fileNamePrefix?: string;
  onSaved?: (folderId: string | null, fileName: string, fileId?: string) => void;
}

export function SaveToDriveModal({
  open,
  onOpenChange,
  projectId,
  file,
  fileNamePrefix,
  onSaved,
}: SaveToDriveModalProps) {
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [folderPath, setFolderPath] = useState<FolderItem[]>([]);
  const { toast } = useToast();
  const supabase = createClient();

  useEffect(() => {
    if (!open) return;

    async function fetchFolders() {
      setLoading(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const base = getBackendBase();
        const headers: HeadersInit = {};
        if (session?.access_token) {
          headers.Authorization = `Bearer ${session.access_token}`;
        }
        const response = await fetch(
          `${base}/api/projects/${projectId}/drive/folders`,
          { method: "GET", headers, cache: "no-store" }
        );
        if (response.ok) {
          const data = await response.json();
          setFolders(data.folders || []);
        }
      } catch (error) {
        console.error("Error fetching folders:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchFolders();
  }, [open, projectId]);

  const getRootFolders = () => folders.filter((f) => !f.parent_id);
  const getChildFolders = (parentId: string) =>
    folders.filter((f) => f.parent_id === parentId);

  const toggleFolder = (folderId: string) => {
    const newExpanded = new Set(expandedFolders);
    if (newExpanded.has(folderId)) {
      newExpanded.delete(folderId);
    } else {
      newExpanded.add(folderId);
    }
    setExpandedFolders(newExpanded);
  };

  const handleSave = async () => {
    setSaving(true);
    let savedFileId: string | undefined;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const base = getBackendBase();
      const headers: HeadersInit = {};
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      if (file.url) {
        const response = await fetch(
          `${base}/api/projects/${projectId}/drive/copy-from-url`,
          {
            method: "POST",
            headers: {
              ...headers,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              sourceUrl: file.url,
              fileName: file.name,
              parentId: selectedFolder,
              mimeType: file.mimeType,
              prefix: fileNamePrefix,
            }),
          }
        );

        if (!response.ok) {
          let errorMessage = "Failed to save file";
          try {
            const error = await response.json();
            errorMessage = error.error ?? error.message ?? errorMessage;
          } catch {
            const text = await response.text();
            if (text && !text.startsWith("<")) errorMessage = text;
          }
          throw new Error(errorMessage);
        }

        const data = await response.json();
        savedFileId = data.file?.id;
      } else if (file.blob) {
        const formData = new FormData();
        formData.append("file", file.blob, file.name);
        if (selectedFolder) {
          formData.append("parent_id", selectedFolder);
        }

        const response = await fetch(
          `${base}/api/projects/${projectId}/drive/files`,
          {
            method: "POST",
            headers,
          }
        );

        if (!response.ok) {
          let errorMessage = "Failed to save file";
          try {
            const err = await response.json();
            errorMessage = err.error ?? err.message ?? errorMessage;
          } catch {
            const text = await response.text();
            if (text && !text.startsWith("<")) errorMessage = text;
          }
          throw new Error(errorMessage);
        }

        const data = await response.json();
        savedFileId = data.file?.id;
      } else {
        throw new Error("No file data available");
      }

      if (onSaved) {
        await onSaved(selectedFolder, file.name, savedFileId);
      } else {
        toast({
          title: "Saved to Drive",
          description: `${file.name} has been saved${selectedFolder ? " to the selected folder" : " to root"}`,
        });
      }

      onOpenChange(false);
    } catch (error) {
      console.error("Error saving to drive:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save file",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const renderFolder = (folder: FolderItem, depth: number = 0) => {
    const children = getChildFolders(folder.id);
    const hasChildren = children.length > 0;
    const isExpanded = expandedFolders.has(folder.id);
    const isSelected = selectedFolder === folder.id;

    return (
      <div key={folder.id}>
        <button
          onClick={() => {
            setSelectedFolder(folder.id);
            if (hasChildren) toggleFolder(folder.id);
          }}
          className={cn(
            "w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors",
            "hover:bg-muted/50",
            isSelected && "bg-primary/10 text-primary border border-primary/20"
          )}
          style={{ paddingLeft: `${12 + depth * 20}px` }}
        >
          {hasChildren ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleFolder(folder.id);
              }}
              className="p-0.5 hover:bg-muted rounded"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          ) : (
            <span className="w-5" />
          )}
          <Folder className={cn("h-4 w-4", isSelected ? "text-primary" : "text-blue-500")} />
          <span className="truncate">{folder.name}</span>
        </button>
        {hasChildren && isExpanded && (
          <div>
            {children.map((child) => renderFolder(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HardDrive className="h-5 w-5" />
            Save to Drive
          </DialogTitle>
        </DialogHeader>

        <div className="py-4">
          <p className="text-sm text-muted-foreground mb-4">
            Choose a folder to save <strong>{file.name}</strong>
          </p>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ScrollArea className="h-64 border rounded-lg">
              <div className="p-2">
                { }
                <button
                  onClick={() => setSelectedFolder(null)}
                  className={cn(
                    "w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors",
                    "hover:bg-muted/50",
                    selectedFolder === null && "bg-primary/10 text-primary border border-primary/20"
                  )}
                >
                  <Home className={cn("h-4 w-4", selectedFolder === null ? "text-primary" : "text-muted-foreground")} />
                  <span>Drive Root</span>
                </button>

                { }
                {getRootFolders().map((folder) => renderFolder(folder))}

                {folders.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No folders yet. File will be saved to root.
                  </p>
                )}
              </div>
            </ScrollArea>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              "Save to Drive"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
