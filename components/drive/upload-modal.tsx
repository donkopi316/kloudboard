"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Upload, X, FileIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { getAuthHeaders } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const MAX_FILES = 10;
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB (match API)

interface UploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  parentId?: string | null;
  onUploadComplete?: () => void;
  onStorageLimitHit?: () => void;
}

export function UploadModal({
  open,
  onOpenChange,
  projectId,
  parentId,
  onUploadComplete,
  onStorageLimitHit,
}: UploadModalProps) {
  const [dragActive, setDragActive] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const clearPending = useCallback(() => {
    setFilePreviews((prev) => {
      prev.forEach((url) => URL.revokeObjectURL(url));
      return [];
    });
    setPendingFiles([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  // When modal closes, clear pending and revoke preview URLs
  useEffect(() => {
    if (!open) {
      setFilePreviews((prev) => {
        prev.forEach((url) => URL.revokeObjectURL(url));
        return [];
      });
      setPendingFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [open]);

  const removeFile = (index: number) => {
    URL.revokeObjectURL(filePreviews[index]);
    setPendingFiles((prev) => prev.filter((_, i) => i !== index));
    setFilePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFilesAdded = (files: FileList | File[]) => {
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

    const total = pendingFiles.length + fileArray.length;
    if (total > MAX_FILES) {
      toast({
        title: "Too many files",
        description: `Maximum ${MAX_FILES} files at once`,
        variant: "destructive",
      });
      return;
    }

    const validFiles: File[] = [];
    const newPreviews: string[] = [];

    for (const file of fileArray) {
      if (file.size > MAX_FILE_SIZE) {
        toast({
          title: "File too large",
          description: `${file.name} exceeds 100MB`,
          variant: "destructive",
        });
        continue;
      }
      validFiles.push(file);
      if (file.type.startsWith("image/")) {
        newPreviews.push(URL.createObjectURL(file));
      } else {
        newPreviews.push("");
      }
    }

    if (validFiles.length > 0) {
      setPendingFiles((prev) => [...prev, ...validFiles]);
      setFilePreviews((prev) => [...prev, ...newPreviews]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files.length > 0) {
      handleFilesAdded(e.dataTransfer.files);
    }
  };

  const handleBrowse = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFilesAdded(e.target.files);
      e.target.value = "";
    }
  };

  const handleUpload = async () => {
    if (!projectId || pendingFiles.length === 0 || uploading) return;

    setUploading(true);
    const authHeaders = await getAuthHeaders();

    try {
      for (const file of pendingFiles) {
        const formData = new FormData();
        formData.append("file", file);
        if (parentId) {
          formData.append("parent_id", parentId);
        }

        const response = await fetch(
          `/api/projects/${projectId}/drive/files`,
          {
            method: "POST",
            body: formData,
            credentials: "include",
            headers: authHeaders,
          }
        );

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          if (errorData.code === "STORAGE_LIMIT_EXCEEDED") {
            onStorageLimitHit?.();
            toast({
              title: "Storage limit reached",
              description: "Free up space or add more storage.",
              variant: "destructive",
            });
            break;
          }
          const message = errorData.error || `Failed to upload ${file.name}`;
          throw new Error(message);
        }
      }

      toast({
        title: "Upload complete",
        description: `${pendingFiles.length} file(s) uploaded`,
      });
      clearPending();
      onUploadComplete?.();
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Upload failed",
        description: error instanceof Error ? error.message : "Failed to upload files",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) clearPending();
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload Files</DialogTitle>
          <DialogDescription className="sr-only">
            Select files, then click Upload to add them to Drive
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
            "relative rounded-lg border-2 border-dashed bg-background p-8 text-center transition-colors",
            dragActive ? "border-primary bg-primary/5" : "border-border"
          )}
          onDragEnter={() => setDragActive(true)}
          onDragLeave={() => setDragActive(false)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
        >
          <Upload className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium text-foreground">
            Drag and drop files here
          </p>
          <p className="mt-1 text-xs text-muted-foreground">or</p>
          <Button
            variant="dark"
            className="mt-3"
            onClick={handleBrowse}
            type="button"
          >
            Browse Files
          </Button>
        </div>

        {pendingFiles.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Selected files</p>
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-border bg-muted/30 p-2">
              {pendingFiles.map((file, index) => (
                <li
                  key={`${file.name}-${file.size}-${index}`}
                  className="flex items-center gap-2 rounded px-2 py-1.5 text-sm"
                >
                  {filePreviews[index] ? (
                    <img
                      src={filePreviews[index]}
                      alt=""
                      className="h-8 w-8 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <FileIcon className="h-5 w-5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 flex-1 truncate" title={file.name}>
                    {file.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
                    className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={`Remove ${file.name}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={uploading}
              >
                Cancel
              </Button>
              <Button
                variant="dark"
                onClick={handleUpload}
                disabled={uploading}
              >
                {uploading ? "Uploading…" : `Upload ${pendingFiles.length} file(s)`}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
