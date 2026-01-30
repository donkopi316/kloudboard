"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Folder, ChevronRight, Loader2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { DriveFile } from "@/lib/types/drive.types";

interface MoveFileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: DriveFile | null;
  folders: DriveFile[];
  isLoading?: boolean;
  onMove: (fileId: string, destinationFolderId: string | null) => Promise<void>;
}

export function MoveFileModal({
  open,
  onOpenChange,
  file,
  folders,
  isLoading = false,
  onMove,
}: MoveFileModalProps) {
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [isMoving, setIsMoving] = useState(false);

  // Reset selection when modal opens
  useEffect(() => {
    if (open) {
      setSelectedFolder(null);
    }
  }, [open]);

  const handleMove = async () => {
    if (!file) return;

    setIsMoving(true);
    try {
      await onMove(file.id, selectedFolder);
      onOpenChange(false);
    } catch (error) {
      console.error("Error moving file:", error);
    } finally {
      setIsMoving(false);
    }
  };

  // Filter out the current file if it's a folder (can't move folder into itself)
  const availableFolders = folders.filter(
    (f) => f.type === "folder" && f.id !== file?.id
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Move to folder</DialogTitle>
          <DialogDescription>
            Select a destination folder for "{file?.name}"
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ScrollArea className="h-[300px] pr-4">
              <div className="space-y-1">
                {/* Root / All Uploads option */}
                <button
                  onClick={() => setSelectedFolder(null)}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-left transition-all duration-150",
                    selectedFolder === null
                      ? "bg-primary/10 border border-primary"
                      : "hover:bg-accent border border-transparent"
                  )}
                >
                  <div className={cn(
                    "h-9 w-9 rounded-lg flex items-center justify-center",
                    selectedFolder === null ? "bg-primary/20" : "bg-muted"
                  )}>
                    <Upload size={18} className={cn(
                      selectedFolder === null ? "text-primary" : "text-muted-foreground"
                    )} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-sm block font-medium",
                      selectedFolder === null ? "text-primary" : "text-foreground"
                    )}>
                      All Uploads
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Root level (no folder)
                    </span>
                  </div>
                  {selectedFolder === null && (
                    <ChevronRight size={16} className="text-primary" />
                  )}
                </button>

                {/* Folder list */}
                {availableFolders.map((folder) => (
                  <button
                    key={folder.id}
                    onClick={() => setSelectedFolder(folder.id)}
                    className={cn(
                      "w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-left transition-all duration-150",
                      selectedFolder === folder.id
                        ? "bg-primary/10 border border-primary"
                        : "hover:bg-accent border border-transparent"
                    )}
                  >
                    <div className={cn(
                      "h-9 w-9 rounded-lg flex items-center justify-center",
                      selectedFolder === folder.id ? "bg-primary/20" : "bg-muted"
                    )}>
                      <Folder size={18} className={cn(
                        selectedFolder === folder.id ? "text-primary" : "text-muted-foreground"
                      )} fill="currentColor" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className={cn(
                        "text-sm block truncate",
                        selectedFolder === folder.id ? "text-primary font-medium" : "text-foreground"
                      )}>
                        {folder.name}
                      </span>
                    </div>
                    {selectedFolder === folder.id && (
                      <ChevronRight size={16} className="text-primary" />
                    )}
                  </button>
                ))}

                {availableFolders.length === 0 && (
                  <div className="py-8 text-center">
                    <Folder className="h-10 w-10 mx-auto text-muted-foreground/30 mb-2" />
                    <p className="text-sm text-muted-foreground">
                      No folders available
                    </p>
                    <p className="text-xs text-muted-foreground/60 mt-1">
                      Create a folder first to organize your files
                    </p>
                  </div>
                )}
              </div>
            </ScrollArea>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isMoving}
          >
            Cancel
          </Button>
          <Button
            variant="dark"
            onClick={handleMove}
            disabled={isMoving || isLoading}
          >
            {isMoving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Move here
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
