"use client";

import { createContext, useContext, useState, useCallback, useRef, useEffect, ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { getAccessToken } from "@/lib/utils/token";

export interface UploadItem {
  id: string;
  file: File;
  projectId: string;
  parentId: string | null;
  progress: number;
  status: "pending" | "uploading" | "complete" | "error";
  error?: string;
}

interface UploadContextType {
  uploads: UploadItem[];
  isUploading: boolean;
  addUploads: (files: File[], projectId: string, parentId: string | null) => void;
  retryFailed: () => void;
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

  const addUploads = useCallback((files: File[], projectId: string, parentId: string | null) => {
    const newUploads: UploadItem[] = [];
    
    for (const file of files) {
      const fileKey = `${projectId}-${parentId}-${file.name}-${file.size}-${file.lastModified}`;
      
      if (processedFilesRef.current.has(fileKey)) continue;
      
      processedFilesRef.current.add(fileKey);
      newUploads.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        projectId,
        parentId,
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
      u.id === pendingUpload.id ? { ...u, status: "uploading" as const, progress: 30 } : u
    ));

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

      const formData = new FormData();
      formData.append("file", pendingUpload.file);
      if (pendingUpload.parentId) {
        formData.append("parent_id", pendingUpload.parentId);
      }

      const headers: HeadersInit = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const rawBase =
        process.env.NEXT_PUBLIC_BACKEND_URL ||
        process.env.NEXT_PUBLIC_BASE_URL ||
        "http://localhost:5000";
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
      const url = `${base}/api/projects/${pendingUpload.projectId}/drive/files`;

      const response = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers,
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        if (errorData.code === "STORAGE_LIMIT_EXCEEDED") {
          throw new Error("Storage limit reached");
        }
        throw new Error(errorData.error || "Upload failed");
      }

      const responseData = await response.json().catch(() => null);
      console.log('[Upload] File uploaded successfully:', responseData?.file?.name || pendingUpload.file.name);
      
      setUploads(prev => prev.map(u => 
        u.id === pendingUpload.id ? { ...u, status: "complete" as const, progress: 100 } : u
      ));
      
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('fileUploadCompleted', {
          detail: {
            projectId: pendingUpload.projectId,
            parentId: pendingUpload.parentId,
            fileName: pendingUpload.file.name
          }
        }));
      }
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

  const clearAll = useCallback(() => {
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
      clearAll,
      clearCompleted,
      minimized,
      setMinimized,
    }}>
      {children}
    </UploadContext.Provider>
  );
}
