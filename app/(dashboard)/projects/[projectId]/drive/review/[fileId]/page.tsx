"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { getSafeSession } from "@/lib/supabase/client";
import { ReviewViewer } from "@/components/drive/review-viewer";
import { Skeleton } from "@/components/ui/skeleton";
import { useSidebar } from "@/contexts/sidebar-context";
import type { DriveFile } from "@/lib/types/drive.types";

export default function ReviewPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.projectId as string;
  const fileId = params.fileId as string;
  const { mode, setMode } = useSidebar();

  const [file, setFile] = useState<DriveFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Hide sidebar on mount, restore on unmount
  useEffect(() => {
    setMode("hidden");
    return () => setMode("expanded");
  }, [setMode]);

  const handleToggleSidebar = useCallback(() => {
    setMode(mode === "hidden" ? "expanded" : "hidden");
  }, [mode, setMode]);

  useEffect(() => {
    setError(null);
    setFile(null);
    setLoading(true);

    async function fetchFile() {
      try {
        const session = await getSafeSession();
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (session?.access_token) {
          headers.Authorization = `Bearer ${session.access_token}`;
        }

        const res = await fetch(
          `/api/projects/${projectId}/drive/files/${fileId}?url=1`,
          { credentials: "include", headers }
        );

        if (!res.ok) {
          setError("File not found");
          return;
        }

        const data = await res.json();
        if (data.file) {
          setFile(data.file);
        } else {
          setError("File not found");
        }
      } catch {
        setError("Failed to load file");
      } finally {
        setLoading(false);
      }
    }

    void fetchFile();
  }, [projectId, fileId]);

  const handleClose = () => {
    router.push(`/projects/${projectId}/drive`);
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#e8e8ec]">
        <div className="flex flex-col items-center gap-3">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
    );
  }

  if (error || !file) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#e8e8ec]">
        <div className="text-center">
          <h1 className="text-lg font-semibold text-gray-900 mb-2">{error || "File not found"}</h1>
          <button
            onClick={handleClose}
            className="text-sm text-gray-500 hover:text-gray-900 underline"
          >
            Back to Drive
          </button>
        </div>
      </div>
    );
  }

  return (
    <ReviewViewer
      key={file.id}
      file={{
        id: file.id,
        name: file.name,
        type: file.type || "file",
        mimeType: file.mimeType,
        mime_type: file.mime_type,
        url: file.url,
      }}
      projectId={projectId}
      onClose={handleClose}
      onToggleSidebar={handleToggleSidebar}
      inline
    />
  );
}
