"use client";

import { useEffect, useRef, useState } from "react";
import { X, Check, ChevronUp, ChevronDown, RotateCcw, FileIcon, ImageIcon, FileVideo, FileAudio, FileText, Loader2 } from "lucide-react";
import { useUploadContextSafe } from "@/contexts/upload-context";
import { captureVideoPosterJpeg } from "@/lib/drive/capture-video-poster";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function getFileIcon(file: File) {
  const type = file.type;
  if (type.startsWith("image/")) return ImageIcon;
  if (type.startsWith("video/")) return FileVideo;
  if (type.startsWith("audio/")) return FileAudio;
  if (type.includes("pdf") || type.includes("document") || type.includes("text")) return FileText;
  return FileIcon;
}

export function GlobalUploadPanel() {
  const uploadContext = useUploadContextSafe();

  const uploads = uploadContext?.uploads ?? [];
  const retryUpload = uploadContext?.retryUpload ?? (() => {});
  const cancelUpload = uploadContext?.cancelUpload ?? (() => {});
  const clearAll = uploadContext?.clearAll ?? (() => {});
  const minimized = uploadContext?.minimized ?? false;
  const setMinimized = uploadContext?.setMinimized ?? (() => {});

  const completedCount = uploads.filter(u => u.status === "complete").length;
  const failedCount = uploads.filter(u => u.status === "error").length;
  const activeCount = uploads.filter(u => u.status === "uploading" || u.status === "pending").length;
  
  const autoDismissRef = useRef<NodeJS.Timeout | null>(null);
  const uploadsRef = useRef(uploads);
  uploadsRef.current = uploads;

  const [videoPosters, setVideoPosters] = useState<Record<string, string>>({});
  const [videoPosterFailed, setVideoPosterFailed] = useState<Record<string, boolean>>({});
  const videoPosterCaptureStartedRef = useRef<Set<string>>(new Set());

  const uploadIdsKey = uploads.map((u) => u.id).join(",");

  useEffect(() => {
    const ids = new Set(uploads.map((u) => u.id));
    setVideoPosters((prev) => {
      const next = { ...prev };
      for (const id of Object.keys(next)) {
        if (!ids.has(id)) {
          URL.revokeObjectURL(next[id]);
          delete next[id];
          videoPosterCaptureStartedRef.current.delete(id);
        }
      }
      return next;
    });
    setVideoPosterFailed((prev) => {
      const next = { ...prev };
      for (const id of Object.keys(next)) {
        if (!ids.has(id)) delete next[id];
      }
      return next;
    });
  }, [uploadIdsKey]);

  useEffect(() => {
    let cancelled = false;
    const list = uploadsRef.current;
    for (const u of list) {
      if (!u.file.type.startsWith("video/")) continue;
      if (videoPosterCaptureStartedRef.current.has(u.id)) continue;
      videoPosterCaptureStartedRef.current.add(u.id);
      captureVideoPosterJpeg(u.file)
        .then((blob) => {
          if (cancelled) {
            videoPosterCaptureStartedRef.current.delete(u.id);
            return;
          }
          const url = URL.createObjectURL(blob);
          setVideoPosters((prev) => {
            if (prev[u.id]) {
              URL.revokeObjectURL(url);
              return prev;
            }
            return { ...prev, [u.id]: url };
          });
        })
        .catch(() => {
          videoPosterCaptureStartedRef.current.delete(u.id);
          setVideoPosterFailed((f) => ({ ...f, [u.id]: true }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [uploadIdsKey]);

  useEffect(() => {
    if (autoDismissRef.current) {
      clearTimeout(autoDismissRef.current);
      autoDismissRef.current = null;
    }
    
    if (uploads.length > 0 && activeCount === 0 && failedCount === 0) {
      autoDismissRef.current = setTimeout(() => {
        clearAll();
      }, 3000);
    }
    
    return () => {
      if (autoDismissRef.current) {
        clearTimeout(autoDismissRef.current);
      }
    };
  }, [uploads.length, activeCount, failedCount, clearAll]);
  
  const totalBytes = uploads.reduce((sum, u) => sum + u.file.size, 0);
  const uploadedBytes = uploads.reduce((sum, u) => {
    if (u.status === "complete") return sum + u.file.size;
    if (u.status === "uploading") return sum + (u.file.size * u.progress / 100);
    return sum;
  }, 0);
  const remainingBytes = totalBytes - uploadedBytes;

  if (!uploadContext) return null;
  if (uploads.length === 0) return null;

  const getHeaderText = () => {
    if (activeCount > 0) {
      return `Uploading ${uploads.length} item${uploads.length !== 1 ? "s" : ""}`;
    }
    if (failedCount > 0 && completedCount === 0) {
      return `${failedCount} upload${failedCount !== 1 ? "s" : ""} failed`;
    }
    if (failedCount > 0 && completedCount > 0) {
      return `${completedCount} complete, ${failedCount} failed`;
    }
    return `${completedCount} upload${completedCount !== 1 ? "s" : ""} complete`;
  };

  return (
    <div className="fixed bottom-8 right-8 z-50 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white shadow-2xl border border-gray-200/60 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-sm font-medium text-gray-900">
          {getHeaderText()}
        </span>
        <div className="flex items-center gap-1">
          {activeCount > 0 && (
            <button
              onClick={clearAll}
              className="text-sm text-blue-600 hover:text-blue-700 font-medium px-2 py-1"
            >
              Cancel
            </button>
          )}
          <button
            onClick={() => setMinimized(!minimized)}
            className="p-1.5 hover:bg-gray-100 rounded-full transition-colors"
          >
            {minimized ? (
              <ChevronUp className="h-5 w-5 text-gray-600" />
            ) : (
              <ChevronDown className="h-5 w-5 text-gray-600" />
            )}
          </button>
          <button
            onClick={clearAll}
            className="p-1.5 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="h-5 w-5 text-gray-600" />
          </button>
        </div>
      </div>

      {activeCount > 0 && !minimized && (
        <div className="px-4 pb-3">
          <div className="flex items-center justify-between text-xs text-gray-500 mb-1.5">
            <span>{formatBytes(uploadedBytes)} of {formatBytes(totalBytes)}</span>
            <span>{formatBytes(remainingBytes)} remaining</span>
          </div>
          <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
            <div 
              className="h-full bg-blue-600 transition-all duration-300"
              style={{ width: `${totalBytes > 0 ? (uploadedBytes / totalBytes) * 100 : 0}%` }}
            />
          </div>
        </div>
      )}

      {!minimized && (
        <div className="max-h-[280px] overflow-y-auto border-t border-gray-100">
          {uploads.map((upload) => {
            const FileIconComponent = getFileIcon(upload.file);
            
            return (
              <div
                key={upload.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
              >
                <div className="shrink-0 w-8 h-8 rounded-xl bg-gray-100 flex items-center justify-center overflow-hidden">
                  {upload.file.type.startsWith("video/") && videoPosters[upload.id] ? (
                    <img
                      src={videoPosters[upload.id]}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : upload.file.type.startsWith("video/") && !videoPosterFailed[upload.id] ? (
                    <Loader2 className="h-4 w-4 text-gray-400 animate-spin" />
                  ) : (
                    <FileIconComponent className="h-4 w-4 text-gray-500" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 truncate">{upload.file.name}</p>
                  <p className="text-xs text-gray-500">
                    {upload.status === "uploading" && "Uploading..."}
                    {upload.status === "pending" && "Starting upload..."}
                    {upload.status === "complete" && formatBytes(upload.file.size)}
                    {upload.status === "error" && (
                      <span className="text-red-500">{upload.error || "Upload failed"}</span>
                    )}
                  </p>
                </div>

                <div className="shrink-0">
                  {upload.status === "uploading" && (
                    <button
                      onClick={() => cancelUpload(upload.id)}
                      className="p-1 hover:bg-gray-100 rounded"
                      title="Cancel upload"
                    >
                      <X className="h-4 w-4 text-gray-500" />
                    </button>
                  )}
                  {upload.status === "pending" && (
                    <button
                      onClick={() => cancelUpload(upload.id)}
                      className="p-1 hover:bg-gray-100 rounded"
                      title="Cancel upload"
                    >
                      <X className="h-4 w-4 text-gray-500" />
                    </button>
                  )}
                  {upload.status === "complete" && (
                    <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
                      <Check className="h-3 w-3 text-white" />
                    </div>
                  )}
                  {upload.status === "error" && (
                    <button 
                      onClick={() => retryUpload(upload.id)}
                      className="p-1 hover:bg-gray-100 rounded"
                      title="Retry"
                    >
                      <RotateCcw className="h-4 w-4 text-gray-500" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
