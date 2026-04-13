"use client";

import { createContext, useContext, useState, useCallback, useRef, useEffect, ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { getAccessToken } from "@/lib/utils/token";
import { putFileWithProgress } from "@/lib/upload-with-progress";
import { multipartUploadWithProgress, MULTIPART_THRESHOLD } from "@/lib/multipart-upload";
import { apiFetch } from "@/lib/api-client";
import { setLocalVideoBlob, setLocalAttachmentBlob } from "@/lib/drive/local-video-cache";

export interface UploadItem {
  id: string;
  file: File;
  projectId: string;
  parentId: string | null;
  videoId?: string;
  forReview?: boolean;
  progress: number;
  status: "pending" | "uploading" | "complete" | "error";
  error?: string;
}

interface UploadContextType {
  uploads: UploadItem[];
  isUploading: boolean;
  addUploads: (
    files: File[],
    projectId: string,
    parentId: string | null,
    options?: { videoId?: string; forReview?: boolean },
  ) => void;
  retryFailed: () => void;
  retryUpload: (id: string) => void;
  cancelUpload: (id: string) => void;
  clearAll: () => void;
  clearCompleted: () => void;
  minimized: boolean;
  setMinimized: (minimized: boolean) => void;
}

const UploadContext = createContext<UploadContextType | null>(null);

export function useUploadContext() {
  const context = useContext(UploadContext);
  if (!context) {
    throw new Error("useUploadContext must be used within UploadProvider");
  }
  return context;
}

export function useUploadContextSafe() {
  return useContext(UploadContext);
}

export function useProjectUploads(projectId: string | null) {
  const context = useContext(UploadContext);
  if (!context || !projectId) return { hasUploads: false, isUploading: false, completedCount: 0 };

  const projectUploads = context.uploads.filter(u => u.projectId === projectId);
  return {
    hasUploads: projectUploads.length > 0,
    isUploading: projectUploads.some(u => u.status === "uploading" || u.status === "pending"),
    completedCount: projectUploads.filter(u => u.status === "complete").length,
  };
}

interface UploadProviderProps {
  children: ReactNode;
  onStorageLimitHit?: () => void;
}

export function UploadProvider({ children, onStorageLimitHit }: UploadProviderProps) {
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [minimized, setMinimized] = useState(false);
  const isUploadingRef = useRef(false);
  const processedFilesRef = useRef<Set<string>>(new Set());
  const controllersRef = useRef<Map<string, AbortController>>(new Map());

  const isUploading = uploads.some(u => u.status === "uploading" || u.status === "pending");

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isUploading) {
        e.preventDefault();
        e.returnValue = "You have uploads in progress. Are you sure you want to leave?";
        return e.returnValue;
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isUploading]);

  const addUploads = useCallback((
    files: File[],
    projectId: string,
    parentId: string | null,
    options?: { videoId?: string; forReview?: boolean },
  ) => {
    const newUploads: UploadItem[] = [];
    const videoId = options?.videoId;
    const forReview = options?.forReview;

    for (const file of files) {
      const fileKey = `${projectId}-${parentId}-${videoId ?? "none"}-${file.name}-${file.size}-${file.lastModified}`;

      if (processedFilesRef.current.has(fileKey)) continue;

      processedFilesRef.current.add(fileKey);
      newUploads.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        projectId,
        parentId,
        videoId,
        forReview,
        progress: 0,
        status: "pending",
      });
    }

    if (newUploads.length > 0) {
      setUploads(prev => [...prev, ...newUploads]);
    }
  }, []);

  const processUploads = useCallback(async () => {
    if (isUploadingRef.current) return;

    const pendingUpload = uploads.find(u => u.status === "pending");
    if (!pendingUpload) return;

    isUploadingRef.current = true;

    setUploads(prev => prev.map(u =>
      u.id === pendingUpload.id ? { ...u, status: "uploading" as const, progress: 0 } : u
    ));

    const controller = new AbortController();
    controllersRef.current.set(pendingUpload.id, controller);

    let multipartState: { uploadId: string; storagePath: string } | null = null;
    let createdFileId: string | undefined;

    try {
      let token: string | null = getAccessToken();

      if (!token) {
        try {
          const supabase = createClient();
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.access_token && !error) {
            token = session.access_token;
          }
        } catch (error) {
          console.warn('[Upload] Failed to get session from Supabase:', error);
        }
      }

      const normalizedContentType = (
        pendingUpload.file.type || "application/octet-stream"
      ).split(";")[0].trim();

      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const useMultipart = pendingUpload.file.size >= MULTIPART_THRESHOLD;
      let storagePath: string;

      if (useMultipart) {
        // ── Multipart upload: parallel chunked PUT ──────────────────────
        const initiateResponse = await fetch(
          `/api/projects/${pendingUpload.projectId}/drive/files/multipart-upload/initiate`,
          {
            method: "POST",
            credentials: "include",
            headers,
            body: JSON.stringify({
              fileName: pendingUpload.file.name,
              fileSize: pendingUpload.file.size,
              contentType: normalizedContentType,
              parentId: pendingUpload.parentId,
            }),
            signal: controller.signal,
          },
        );

        if (!initiateResponse.ok) {
          const errorData = await initiateResponse.json().catch(() => ({}));
          if (errorData.code === "STORAGE_LIMIT_EXCEEDED") throw new Error("Storage limit reached");
          if (errorData.code === "FILE_TOO_LARGE") throw new Error("File too large");
          throw new Error(errorData.error || "Upload failed");
        }

        const initData = await initiateResponse.json();
        storagePath = initData.storagePath;
        multipartState = { uploadId: initData.uploadId, storagePath };

        setUploads(prev =>
          prev.map(u =>
            u.id === pendingUpload.id ? { ...u, progress: 3 } : u,
          ),
        );

        let lastReportedProgress = 3;
        await multipartUploadWithProgress(
          initData.parts,
          pendingUpload.file,
          initData.partSize,
          (loaded, total) => {
            if (total <= 0) return;
            const overall = 3 + Math.round((loaded / total) * 92);
            if (overall <= lastReportedProgress) return;
            lastReportedProgress = overall;
            setUploads(prev =>
              prev.map(u =>
                u.id === pendingUpload.id ? { ...u, progress: overall } : u,
              ),
            );
          },
          controller.signal,
        );

        setUploads(prev =>
          prev.map(u =>
            u.id === pendingUpload.id ? { ...u, progress: 95 } : u,
          ),
        );

        const completeResponse = await fetch(
          `/api/projects/${pendingUpload.projectId}/drive/files/multipart-upload/complete`,
          {
            method: "POST",
            credentials: "include",
            headers,
            body: JSON.stringify({
              uploadId: initData.uploadId,
              storagePath,
              fileName: pendingUpload.file.name,
              fileSize: pendingUpload.file.size,
              contentType: normalizedContentType,
              parentId: pendingUpload.parentId,
            }),
            signal: controller.signal,
          },
        );

        if (!completeResponse.ok) {
          const errorData = await completeResponse.json().catch(() => ({}));
          throw new Error(errorData.error || "Upload failed");
        }

        try {
          const completeData = await completeResponse.json();
          if (completeData?.id) createdFileId = String(completeData.id);
          else if (completeData?.file?.id) createdFileId = String(completeData.file.id);
        } catch { /* ignore */ }

        multipartState = null;
      } else {
        // ── Single-part upload: one presigned PUT ───────────────────────
        const uploadUrlResponse = await fetch(
          `/api/projects/${pendingUpload.projectId}/drive/files/upload-url`,
          {
            method: "POST",
            credentials: "include",
            headers,
            body: JSON.stringify({
              fileName: pendingUpload.file.name,
              fileSize: pendingUpload.file.size,
              contentType: normalizedContentType,
              parentId: pendingUpload.parentId,
            }),
            signal: controller.signal,
          },
        );

        if (!uploadUrlResponse.ok) {
          const errorData = await uploadUrlResponse.json().catch(() => ({}));
          if (errorData.code === "STORAGE_LIMIT_EXCEEDED") throw new Error("Storage limit reached");
          if (errorData.code === "FILE_TOO_LARGE") throw new Error("File too large");
          throw new Error(errorData.error || "Upload failed");
        }

        const urlData = await uploadUrlResponse.json();
        storagePath = urlData.storagePath;

        setUploads(prev =>
          prev.map(u =>
            u.id === pendingUpload.id ? { ...u, progress: 5 } : u,
          ),
        );

        let lastReportedProgress = 5;
        await putFileWithProgress(
          urlData.uploadUrl,
          pendingUpload.file,
          normalizedContentType,
          (loaded, total) => {
            if (total <= 0) return;
            const overall = 5 + Math.round((loaded / total) * 90);
            if (overall <= lastReportedProgress) return;
            lastReportedProgress = overall;
            setUploads(prev =>
              prev.map(u =>
                u.id === pendingUpload.id ? { ...u, progress: overall } : u,
              ),
            );
          },
          controller.signal,
        );

        setUploads(prev =>
          prev.map(u =>
            u.id === pendingUpload.id ? { ...u, progress: 95 } : u,
          ),
        );

        const finalizeResponse = await fetch(
          `/api/projects/${pendingUpload.projectId}/drive/files/complete`,
          {
            method: "POST",
            credentials: "include",
            headers,
            body: JSON.stringify({
              fileName: pendingUpload.file.name,
              fileSize: pendingUpload.file.size,
              contentType: normalizedContentType,
              storagePath,
              parentId: pendingUpload.parentId,
            }),
            signal: controller.signal,
          },
        );

        if (!finalizeResponse.ok) {
          const errorData = await finalizeResponse.json().catch(() => ({}));
          if (errorData.code === "STORAGE_LIMIT_EXCEEDED") throw new Error("Storage limit reached");
          throw new Error(errorData.error || "Upload failed");
        }

        try {
          const finalizeData = await finalizeResponse.json();
          if (finalizeData?.id) createdFileId = String(finalizeData.id);
          else if (finalizeData?.file?.id) createdFileId = String(finalizeData.file.id);
        } catch { /* ignore */ }
      }

      // Board card attachments: create the video_attachments row only after the Drive object exists.
      let createdBoardAttachment:
        | {
            id: string;
            name?: string;
            file_url?: string | null;
            file_type?: string | null;
            is_cover?: boolean;
          }
        | undefined;

      if (pendingUpload.videoId) {
        const fromDriveResponse = await apiFetch(
          `/api/projects/${pendingUpload.projectId}/videos/${pendingUpload.videoId}/attachments/from-drive`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({
              storagePath,
              fileName: pendingUpload.file.name,
              fileSize: pendingUpload.file.size,
              contentType: normalizedContentType,
            }),
            signal: controller.signal,
          },
        );

        if (!fromDriveResponse.ok) {
          const errorData = await fromDriveResponse.json().catch(() => ({}));
          throw new Error(
            errorData.error ||
            errorData.message ||
            "Failed to create board attachment record",
          );
        }

        const parsed = (await fromDriveResponse.json().catch(() => null)) as Record<
          string,
          unknown
        > | null;
        if (parsed && parsed.id != null) {
          const rowId = String(parsed.id);
          createdBoardAttachment = {
            id: rowId,
            name:
              typeof parsed.name === "string"
                ? parsed.name
                : pendingUpload.file.name,
            file_url:
              typeof parsed.file_url === "string" ? parsed.file_url : null,
            file_type:
              typeof parsed.file_type === "string"
                ? parsed.file_type
                : normalizedContentType,
            is_cover: Boolean(parsed.is_cover),
          };

          if (pendingUpload.file.type.startsWith("video/")) {
            try {
              setLocalAttachmentBlob(rowId, URL.createObjectURL(pendingUpload.file));
            } catch { /* ignore */ }
          }
        }
      }

      if (pendingUpload.file.type.startsWith("video/")) {
        try {
          setLocalVideoBlob(storagePath, URL.createObjectURL(pendingUpload.file));
        } catch { /* ignore */ }
      }

      setUploads(prev =>
        prev.map(u =>
          u.id === pendingUpload.id ? { ...u, status: "complete" as const, progress: 100 } : u
        ),
      );

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("fileUploadCompleted", {
            detail: {
              projectId: pendingUpload.projectId,
              parentId: pendingUpload.parentId,
              videoId: pendingUpload.videoId,
              forReview: pendingUpload.forReview,
              fileId: createdFileId,
              storagePath,
              fileName: pendingUpload.file.name,
              fileSize: pendingUpload.file.size,
              lastModified: pendingUpload.file.lastModified,
              attachment: createdBoardAttachment,
            },
          }),
        );
      }
    } catch (error) {
      if (multipartState) {
        fetch(
          `/api/projects/${pendingUpload.projectId}/drive/files/multipart-upload/abort`,
          {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(multipartState),
          },
        ).catch(() => {});
      }

      const errorMessage =
        error instanceof DOMException && error.name === "AbortError"
          ? "Canceled by user"
          : error instanceof Error
            ? error.message
            : "Upload failed";
      setUploads(prev => prev.map(u =>
        u.id === pendingUpload.id ? { ...u, status: "error" as const, error: errorMessage } : u
      ));

      if (errorMessage === "Storage limit reached") {
        onStorageLimitHit?.();
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("driveStorageLimitHit", {
              detail: {
                projectId: pendingUpload.projectId,
                parentId: pendingUpload.parentId,
                fileName: pendingUpload.file.name,
              },
            }),
          );
        }
      }
    } finally {
      controllersRef.current.delete(pendingUpload.id);
      isUploadingRef.current = false;
    }
  }, [uploads, onStorageLimitHit]);

  useEffect(() => {
    const hasPending = uploads.some(u => u.status === "pending");
    if (hasPending && !isUploadingRef.current) {
      processUploads();
    }
  }, [uploads, processUploads]);

  const retryFailed = useCallback(() => {
    setUploads(prev => prev.map(u =>
      u.status === "error" ? { ...u, status: "pending" as const, progress: 0, error: undefined } : u
    ));
  }, []);

  const retryUpload = useCallback((id: string) => {
    setUploads(prev =>
      prev.map(u =>
        u.id === id && u.status === "error"
          ? { ...u, status: "pending" as const, progress: 0, error: undefined }
          : u,
      ),
    );
  }, []);

  const cancelUpload = useCallback((id: string) => {
    const controller = controllersRef.current.get(id);
    if (controller) {
      controller.abort();
      controllersRef.current.delete(id);
    }

    setUploads(prev =>
      prev.map(u =>
        u.id === id && (u.status === "pending" || u.status === "uploading")
          ? { ...u, status: "error" as const, error: "Canceled by user" }
          : u,
      ),
    );
  }, []);

  const clearAll = useCallback(() => {
    controllersRef.current.forEach((controller) => controller.abort());
    controllersRef.current.clear();
    setUploads([]);
    processedFilesRef.current.clear();
  }, []);

  const clearCompleted = useCallback(() => {
    setUploads(prev => {
      const remaining = prev.filter(u => u.status !== "complete");
      prev.filter(u => u.status === "complete").forEach(u => {
        const fileKey = `${u.projectId}-${u.parentId}-${u.file.name}-${u.file.size}-${u.file.lastModified}`;
        processedFilesRef.current.delete(fileKey);
      });
      return remaining;
    });
  }, []);

  return (
    <UploadContext.Provider value={{
      uploads,
      isUploading,
      addUploads,
      retryFailed,
      retryUpload,
      cancelUpload,
      clearAll,
      clearCompleted,
      minimized,
      setMinimized,
    }}>
      {children}
    </UploadContext.Provider>
  );
}
