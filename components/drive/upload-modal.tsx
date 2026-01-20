"use client";

import { useState, useRef } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useUploadContextSafe } from "@/contexts/upload-context";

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
      <DialogContent className="sm:max-w-lg bg-white">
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
          className={`relative rounded-lg border-2 border-dashed bg-white p-12 text-center transition-colors ${
            dragActive ? "border-[#2463eb] bg-blue-50/30" : "border-[#D1D5DB]"
          }`}
          onDragEnter={() => setDragActive(true)}
          onDragLeave={() => setDragActive(false)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
        >
          <Upload className="mx-auto h-12 w-12 text-[#6B7280]" />
          <p className="mt-4 text-sm font-medium text-[#374151]">
            Drag and drop files here
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">or</p>
          <Button 
            className="mt-4 bg-[#2463eb] text-white hover:bg-[#4a7cf5]" 
            onClick={handleBrowse}
          >
            Browse Files
          </Button>
          <p className="mt-4 text-xs text-[#6B7280]">
            Files will upload in the background
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
