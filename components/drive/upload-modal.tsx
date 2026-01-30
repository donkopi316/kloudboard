"use client";

import { useState, useRef } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useUploadContextSafe } from "@/contexts/upload-context";
import { cn } from "@/lib/utils";

interface UploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  parentId?: string | null;
  onFilesSelected?: (files: File[]) => void;
  onStorageLimitHit?: () => void;
}

export function UploadModal({ 
  open, 
  onOpenChange, 
  projectId, 
  parentId,
  onFilesSelected,
  onStorageLimitHit 
}: UploadModalProps) {
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const uploadContext = useUploadContextSafe();

  const handleFiles = (files: FileList | File[]) => {
    if (!projectId) {
      toast({
        title: "Error",
        description: "Project ID is required for upload",
        variant: "destructive",
      });
      return;
    }

    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    onOpenChange(false);
    
    if (uploadContext) {
      uploadContext.addUploads(fileArray, projectId, parentId || null);
    } else {
      onFilesSelected?.(fileArray);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleBrowse = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(e.target.files);
      e.target.value = "";
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload Files</DialogTitle>
          <DialogDescription className="sr-only">
            Upload files by dragging and dropping or browsing
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileInputChange}
        />

        <div
          className={cn(
            "relative rounded-lg border-2 border-dashed bg-background p-12 text-center transition-colors",
            dragActive ? "border-primary bg-primary/5" : "border-border"
          )}
          onDragEnter={() => setDragActive(true)}
          onDragLeave={() => setDragActive(false)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
        >
          <Upload className="mx-auto h-12 w-12 text-muted-foreground" />
          <p className="mt-4 text-sm font-medium text-foreground">
            Drag and drop files here
          </p>
          <p className="mt-1 text-xs text-muted-foreground">or</p>
          <Button
            variant="dark"
            className="mt-4"
            onClick={handleBrowse}
          >
            Browse Files
          </Button>
          <p className="mt-4 text-xs text-muted-foreground">
            Files will upload in the background
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
