"use client";

import { useState, useEffect, useCallback, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { X, File, CheckCircle2, XCircle, Loader2, ChevronUp, ChevronDown, Upload, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

export interface UploadItem {
  id: string;
  file: File;
  progress: number;
  status: "pending" | "uploading" | "complete" | "error";
  error?: string;
}

interface UploadProgressPanelProps {
  projectId: string;
  parentId?: string | null;
  files: File[];
  onAllComplete?: () => void;
  onStorageLimitHit?: () => void;
  onClear?: () => void;
}

export function UploadProgressPanel({ 
  projectId, 
  parentId, 
  files, 
  onAllComplete,
  onStorageLimitHit,
  onClear
}: UploadProgressPanelProps) {
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [minimized, setMinimized] = useState(false);
  const isUploadingRef = useRef(false);
  const hasCalledCompleteRef = useRef(false);
  const processedFilesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (files.length === 0) return;
    
    const newUploads: UploadItem[] = [];
    
    for (const file of files) {
      const fileKey = `${file.name}-${file.size}-${file.lastModified}`;
      
      if (processedFilesRef.current.has(fileKey)) continue;
      
      processedFilesRef.current.add(fileKey);
      newUploads.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        progress: 0,
        status: "pending" as const,
      });
    }
    
    if (newUploads.length > 0) {
      setUploads(prev => [...prev, ...newUploads]);
      hasCalledCompleteRef.current = false;
    }
  }, [files]);

  const processUploads = useCallback(async () => {
    if (isUploadingRef.current) return;
    
    const pendingUpload = uploads.find(u => u.status === "pending");
    if (!pendingUpload) return;
    
    isUploadingRef.current = true;
    
    setUploads(prev => prev.map(u => 
      u.id === pendingUpload.id ? { ...u, status: "uploading" as const, progress: 30 } : u
    ));

    try {
      const formData = new FormData();
      formData.append("file", pendingUpload.file);
      if (parentId) {
        formData.append("parent_id", parentId);
      }

      const response = await apiFetch(`/api/projects/${projectId}/drive/files`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        if (errorData.code === "STORAGE_LIMIT_EXCEEDED") {
          throw new Error("Storage limit reached");
        }
        throw new Error(errorData.error || "Upload failed");
      }

      setUploads(prev => prev.map(u => 
        u.id === pendingUpload.id ? { ...u, status: "complete" as const, progress: 100 } : u
      ));
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Upload failed";
      setUploads(prev => prev.map(u => 
        u.id === pendingUpload.id ? { ...u, status: "error" as const, error: errorMessage } : u
      ));
      
      if (errorMessage === "Storage limit reached") {
        onStorageLimitHit?.();
      }
    }
    
    isUploadingRef.current = false;
  }, [uploads, projectId, parentId, onStorageLimitHit]);

  useEffect(() => {
    const hasPending = uploads.some(u => u.status === "pending");
    if (hasPending && !isUploadingRef.current) {
      processUploads();
    }
  }, [uploads, processUploads]);

  useEffect(() => {
    if (uploads.length > 0 && 
        uploads.every(u => u.status === "complete" || u.status === "error") &&
        !hasCalledCompleteRef.current) {
      hasCalledCompleteRef.current = true;
      onAllComplete?.();
    }
  }, [uploads, onAllComplete]);

  const clearAll = () => {
    setUploads([]);
    processedFilesRef.current.clear();
    onClear?.();
  };
  
  const clearCompleted = () => {
    setUploads(prev => prev.filter(u => u.status !== "complete"));
  };
  
  const retryFailed = () => {
    setUploads(prev => prev.map(u => 
      u.status === "error" ? { ...u, status: "pending" as const, progress: 0, error: undefined } : u
    ));
  };

  const completedCount = uploads.filter(u => u.status === "complete").length;
  const failedCount = uploads.filter(u => u.status === "error").length;
  const activeCount = uploads.filter(u => u.status === "uploading" || u.status === "pending").length;
  const totalProgress = uploads.length > 0 
    ? Math.round(uploads.reduce((sum, u) => sum + u.progress, 0) / uploads.length)
    : 0;

  if (uploads.length === 0) return null;

  return (
    <div className="fixed bottom-8 right-8 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-gray-200/60 bg-white shadow-xl overflow-hidden">
      <div 
        className="flex items-center justify-between px-4 py-3 cursor-pointer border-b bg-muted/30"
        onClick={() => setMinimized(!minimized)}
      >
        <div className="flex items-center gap-2">
          {activeCount > 0 ? (
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
          ) : failedCount > 0 ? (
            <XCircle className="h-4 w-4 text-red-500" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          )}
          <span className="font-medium text-sm">
            {activeCount > 0 
              ? `Uploading ${activeCount} file${activeCount !== 1 ? 's' : ''}`
              : completedCount > 0 && failedCount === 0
                ? `${completedCount} upload${completedCount !== 1 ? 's' : ''} complete`
                : failedCount > 0 && completedCount === 0
                  ? `${failedCount} upload${failedCount !== 1 ? 's' : ''} failed`
                  : `${completedCount} complete, ${failedCount} failed`
            }
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={(e) => { e.stopPropagation(); setMinimized(!minimized); }}
          >
            {minimized ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={(e) => { e.stopPropagation(); clearAll(); }}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {activeCount > 0 && !minimized && (
        <div className="px-4 py-2 border-b">
          <Progress value={totalProgress} className="h-1.5" />
          <p className="text-xs text-muted-foreground mt-1">{totalProgress}% complete</p>
        </div>
      )}

      {!minimized && (
        <div className="max-h-64 overflow-y-auto">
          {uploads.map((upload) => (
            <div
              key={upload.id}
              className="flex items-center gap-3 px-4 py-2.5 border-b last:border-b-0"
            >
              <File className="h-5 w-5 text-muted-foreground flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm truncate">{upload.file.name}</p>
                <div className="flex items-center gap-2">
                  <p className="text-xs text-muted-foreground">
                    {(upload.file.size / 1024 / 1024).toFixed(1)} MB
                  </p>
                  {upload.status === "error" && upload.error && (
                    <span className="text-xs text-red-500">• {upload.error}</span>
                  )}
                </div>
              </div>
              <div className="flex-shrink-0">
                {upload.status === "pending" && (
                  <span className="text-xs text-muted-foreground">Waiting</span>
                )}
                {upload.status === "uploading" && (
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                )}
                {upload.status === "complete" && (
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                )}
                {upload.status === "error" && (
                  <XCircle className="h-4 w-4 text-red-500" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {!minimized && activeCount === 0 && (
        <div className="flex items-center gap-2 px-4 py-2 border-t bg-muted/30">
          {failedCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7 gap-1"
              onClick={retryFailed}
            >
              <RotateCcw className="h-3 w-3" />
              Retry failed
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="text-xs h-7 ml-auto"
            onClick={clearAll}
          >
            Dismiss
          </Button>
        </div>
      )}
    </div>
  );
}
