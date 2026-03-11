"use client";

import { useState, useRef, useEffect, ChangeEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Upload, X, Folder, ChevronRight, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { getAuthHeaders } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { DriveFile } from "@/lib/types/drive.types";

const MAX_FILES = 10;
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB (match API)

type Step = "files" | "destination";

interface UploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  folders: DriveFile[];
  onUploadComplete?: () => void;
  onStorageLimitHit?: () => void;
}

export function UploadModal({
  open,
  onOpenChange,
  projectId,
  folders,
  onUploadComplete,
  onStorageLimitHit,
}: UploadModalProps) {
  const [dragActive, setDragActive] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [step, setStep] = useState<Step>("files");
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  // Reset everything when modal closes
  useEffect(() => {
    if (!open) {
      filePreviews.forEach((url) => URL.revokeObjectURL(url));
      setPendingFiles([]);
      setFilePreviews([]);
      setStep("files");
      setSelectedFolder(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [open]);

  const addFiles = (files: FileList | File[]) => {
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
          description: `${file.name} exceeds 100MB limit`,
          variant: "destructive",
        });
        continue;
      }
      validFiles.push(file);
      newPreviews.push(
        file.type.startsWith("image/") ? URL.createObjectURL(file) : ""
      );
    }

    if (validFiles.length > 0) {
      setPendingFiles((prev) => [...prev, ...validFiles]);
      setFilePreviews((prev) => [...prev, ...newPreviews]);
    }
  };

  const removeFile = (index: number) => {
    if (filePreviews[index]) URL.revokeObjectURL(filePreviews[index]);
    setPendingFiles((prev) => prev.filter((_, i) => i !== index));
    setFilePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files);
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) {
      addFiles(e.target.files);
      e.target.value = "";
    }
  };

  const handleUpload = async () => {
    if (!projectId || pendingFiles.length === 0 || uploading) return;

    setUploading(true);
    const authHeaders = await getAuthHeaders();

    const succeeded: string[] = [];
    const failed: string[] = [];
    let hitStorageLimit = false;

    for (const file of pendingFiles) {
      if (hitStorageLimit) break;
      try {
        const formData = new FormData();
        formData.append("file", file);
        if (selectedFolder) formData.append("parent_id", selectedFolder);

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
          const data = await response.json().catch(() => ({}));
          if (data.code === "STORAGE_LIMIT_EXCEEDED") {
            hitStorageLimit = true;
            onStorageLimitHit?.();
            break;
          }
          failed.push(file.name);
          continue;
        }
        succeeded.push(file.name);
      } catch {
        failed.push(file.name);
      }
    }

    if (succeeded.length > 0) {
      onUploadComplete?.();
      if (typeof window !== "undefined" && projectId) {
        window.dispatchEvent(
          new CustomEvent("fileUploadCompleted", {
            detail: { projectId, parentId: selectedFolder ?? null },
          })
        );
      }
    }

    if (failed.length === 0 && succeeded.length > 0) {
      toast({
        title: "Upload complete",
        description: `${succeeded.length} file(s) uploaded`,
      });
      onOpenChange(false);
    } else if (failed.length > 0 && succeeded.length > 0) {
      toast({
        title: "Partial upload",
        description: `${succeeded.length} of ${pendingFiles.length} uploaded. Failed: ${failed.join(", ")}`,
        variant: "destructive",
      });
      onOpenChange(false);
    } else if (failed.length > 0 && succeeded.length === 0 && !hitStorageLimit) {
      toast({
        title: "Upload failed",
        description: `Failed to upload: ${failed.join(", ")}`,
        variant: "destructive",
      });
    }

    setUploading(false);
  };

  const availableFolders = folders.filter((f) => f.type === "folder");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {step === "files" ? "Upload Files" : "Choose destination"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {step === "files"
              ? "Select files, then click Next to choose a destination"
              : "Pick a folder to upload your files to"}
          </DialogDescription>
        </DialogHeader>

        <input
          id="drive-upload-file-input"
          ref={fileInputRef}
          type="file"
          multiple
          className="sr-only"
          onChange={handleFileInputChange}
          tabIndex={-1}
          aria-hidden
        />

        {step === "files" && (
          <>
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
              <label
                htmlFor="drive-upload-file-input"
                className={cn(
                  "mt-3 inline-flex h-9 cursor-pointer items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition-all",
                  "bg-gray-900 text-white hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                )}
              >
                Browse Files
              </label>
            </div>

            {pendingFiles.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {pendingFiles.length} file(s) selected
                </p>
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded border border-border bg-muted/30 p-2">
                  {pendingFiles.map((file, i) => (
                    <li
                      key={`${file.name}-${i}`}
                      className="flex items-center gap-2 rounded bg-background px-2 py-1.5 text-sm"
                    >
                      {filePreviews[i] ? (
                        <img
                          src={filePreviews[i]}
                          alt=""
                          className="h-8 w-8 shrink-0 rounded object-cover"
                        />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
                          <Upload className="h-4 w-4" />
                        </div>
                      )}
                      <span className="min-w-0 flex-1 truncate" title={file.name}>
                        {file.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFile(i)}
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
                    onClick={() => onOpenChange(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="dark"
                    onClick={() => setStep("destination")}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {step === "destination" && (
          <div className="space-y-3">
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
                      No folders yet
                    </p>
                    <p className="text-xs text-muted-foreground/60 mt-1">
                      Files will be uploaded to All Uploads
                    </p>
                  </div>
                )}
              </div>
            </ScrollArea>

            <div className="flex items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStep("files")}
                disabled={uploading}
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                Back
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={uploading}
                >
                  Cancel
                </Button>
                <Button
                  variant="dark"
                  onClick={handleUpload}
                  disabled={uploading}
                >
                  {uploading ? "Uploading…" : "Upload here"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
