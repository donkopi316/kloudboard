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
import { Folder, Loader2, FolderInput, HardDrive } from "lucide-react";
import { cn } from "@/lib/utils";
import { DriveFile } from "@/lib/types/drive.types";
import { apiFetch } from "@/lib/api-client";

interface MoveFileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: DriveFile | null;
  projectId: string;
  onMove: (fileId: string, destinationFolderId: string | null) => Promise<void>;
}

export function MoveFileModal({
  open,
  onOpenChange,
  file,
  projectId,
  onMove,
}: MoveFileModalProps) {
  const [selectedFolder, setSelectedFolder] = useState<string | null>("__root__");
  const [isMoving, setIsMoving] = useState(false);
  const [allFolders, setAllFolders] = useState<DriveFile[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);

  // Fetch all folders when modal opens
  useEffect(() => {
    if (!open || !projectId) return;
    setSelectedFolder("__root__");
    setLoadingFolders(true);

    apiFetch(`/api/projects/${projectId}/drive/files`)
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          const folders = (data.files || []).filter((f: { type?: string }) => f.type === "folder");
          setAllFolders(folders);
        }
      })
      .catch(() => {
        // ignore
      })
      .finally(() => setLoadingFolders(false));
  }, [open, projectId]);

  const handleMove = async () => {
    if (!file) return;
    const destinationId = selectedFolder === "__root__" ? null : selectedFolder;

    // Don't move to same location
    if (destinationId === (file.parent_id ?? null)) {
      onOpenChange(false);
      return;
    }

    setIsMoving(true);
    try {
      await onMove(file.id, destinationId);
      onOpenChange(false);
    } catch (error) {
      console.error("Error moving file:", error);
    } finally {
      setIsMoving(false);
    }
  };

  // Filter out the file itself (can't move folder into itself) and its current parent
  const availableFolders = allFolders.filter(
    (f) => f.type === "folder" && f.id !== file?.id
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Move to folder</DialogTitle>
        <DialogDescription className="sr-only">
          Select a destination folder for {file?.name}
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <FolderInput className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">Move to folder</h2>
            <p className="text-sm text-gray-500 truncate">
              {file?.name}
            </p>
          </div>
        </div>

        {/* Content */}
        <div className="px-5 py-4">
          {loadingFolders ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ScrollArea className="h-[300px]">
              <div className="space-y-1 pr-3">
                {/* Root option */}
                <button
                  onClick={() => setSelectedFolder("__root__")}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-left transition-all duration-150",
                    selectedFolder === "__root__"
                      ? "bg-gray-100 border border-gray-200"
                      : "hover:bg-gray-50 border border-transparent"
                  )}
                >
                  <div className={cn(
                    "h-8 w-8 rounded-lg flex items-center justify-center",
                    selectedFolder === "__root__" ? "bg-gray-200" : "bg-gray-100"
                  )}>
                    <HardDrive size={16} className="text-gray-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-sm block font-medium",
                      selectedFolder === "__root__" ? "text-gray-900" : "text-gray-700"
                    )}>
                      My Storage (root)
                    </span>
                    <span className="text-xs text-gray-400">
                      No parent folder
                    </span>
                  </div>
                </button>

                {/* Folder list */}
                {availableFolders.map((folder) => (
                  <button
                    key={folder.id}
                    onClick={() => setSelectedFolder(folder.id)}
                    className={cn(
                      "w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-left transition-all duration-150",
                      selectedFolder === folder.id
                        ? "bg-gray-100 border border-gray-200"
                        : "hover:bg-gray-50 border border-transparent"
                    )}
                  >
                    <div className={cn(
                      "h-8 w-8 rounded-lg flex items-center justify-center",
                      selectedFolder === folder.id ? "bg-primary/15" : "bg-gray-100"
                    )}>
                      <Folder size={16} className={cn(
                        selectedFolder === folder.id ? "text-primary" : "text-gray-400"
                      )} fill="currentColor" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className={cn(
                        "text-sm block truncate",
                        selectedFolder === folder.id ? "font-medium text-gray-900" : "text-gray-700"
                      )}>
                        {folder.name}
                      </span>
                    </div>
                  </button>
                ))}

                {availableFolders.length === 0 && (
                  <div className="py-6 text-center">
                    <Folder className="h-8 w-8 mx-auto text-gray-200 mb-2" />
                    <p className="text-sm text-gray-400">
                      No folders available
                    </p>
                  </div>
                )}
              </div>
            </ScrollArea>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isMoving}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            className="bg-gray-900 text-white hover:bg-gray-800"
            onClick={handleMove}
            disabled={isMoving || loadingFolders}
          >
            {isMoving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Move here
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
