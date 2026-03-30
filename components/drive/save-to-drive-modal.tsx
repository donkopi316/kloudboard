"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import {
  Folder,
  ChevronRight,
  ChevronDown,
  Loader2,
  FolderOpen,
  Home,
} from "lucide-react";
import { cn } from "@/lib/utils";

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
  /** Stack above ReviewViewer (z-220); keep default when used outside review. */
  stackAboveReview?: boolean;
}

export function SaveToDriveModal({
  open,
  onOpenChange,
  projectId,
  file,
  fileNamePrefix,
  onSaved,
  stackAboveReview = false,
}: SaveToDriveModalProps) {
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;

    async function fetchFolders() {
      setLoading(true);
      try {
        const response = await apiFetch(
          `/api/projects/${projectId}/drive/folders`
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
      if (file.url) {
        const response = await apiFetch(
          `/api/projects/${projectId}/drive/copy-from-url`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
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
          const status = response.status;
          const error = await response.json().catch(() => ({}));
          let message =
            (error && (error.error || error.message)) || "Failed to save file";

          if (status === 401 || message.toLowerCase().includes("invalid or expired token")) {
            message =
              "Your session has expired. Please refresh the page, sign in again, and then try saving to Drive.";
          }

          throw new Error(message);
        }

        const data = await response.json();
        savedFileId = data.file?.id;
      } else if (file.blob) {
        const formData = new FormData();
        formData.append("file", file.blob, file.name);
        if (selectedFolder) {
          formData.append("parent_id", selectedFolder);
        }

        const response = await apiFetch(
          `/api/projects/${projectId}/drive/files`,
          {
            method: "POST",
            body: formData,
          }
        );

        if (!response.ok) {
          const status = response.status;
          const error = await response.json().catch(() => ({}));
          let message =
            (error && (error.error || error.message)) || "Failed to save file";

          if (status === 401 || message.toLowerCase().includes("invalid or expired token")) {
            message =
              "Your session has expired. Please refresh the page, sign in again, and then try saving to Drive.";
          }

          throw new Error(message);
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
        <div
          className={cn(
            "w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer",
            "hover:bg-muted/50",
            isSelected && "bg-primary/10 text-primary border border-primary/20"
          )}
          style={{ paddingLeft: `${12 + depth * 20}px` }}
          onClick={() => {
            setSelectedFolder(folder.id);
            if (hasChildren) toggleFolder(folder.id);
          }}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleFolder(folder.id);
              }}
              className="p-0.5 hover:bg-gray-100 rounded"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
              )}
            </button>
          ) : (
            <span className="w-[18px]" />
          )}
          <Folder className={cn("h-4 w-4", isSelected ? "text-blue-600" : "text-gray-400")} />
          <span className="truncate">{folder.name}</span>
        </div>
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
      <DialogContent
        overlayClassName={stackAboveReview ? "z-[238]" : undefined}
        className={cn(
          "p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl",
          stackAboveReview && "z-[239]",
        )}
      >
        <DialogTitle className="sr-only">Save to Drive</DialogTitle>
        <DialogDescription className="sr-only">Choose a folder to save the file</DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <FolderOpen className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">Save to Drive</h2>
            <p className="text-sm text-gray-500 truncate">{file.name}</p>
          </div>
        </div>

        {/* Content */}
        <div className="px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
            </div>
          ) : (
            <ScrollArea className="h-56 rounded-lg border border-[#E4E7EB]">
              <div className="p-1.5">
                <button
                  onClick={() => setSelectedFolder(null)}
                  className={cn(
                    "w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors",
                    "hover:bg-gray-50",
                    selectedFolder === null && "bg-blue-50 text-blue-700"
                  )}
                >
                  <Home className={cn("h-4 w-4", selectedFolder === null ? "text-blue-600" : "text-gray-400")} />
                  <span className="font-medium">Drive Root</span>
                </button>

                {getRootFolders().map((folder) => renderFolder(folder))}

                {folders.length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-6">
                    No folders yet. File will be saved to root.
                  </p>
                )}
              </div>
            </ScrollArea>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="bg-gray-900 text-white hover:bg-gray-800"
            onClick={handleSave}
            disabled={saving}
          >
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save to Drive
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
