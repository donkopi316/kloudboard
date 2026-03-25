"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { format } from "date-fns";
import { Check, Loader2, File, ExternalLink, Trash2, FileVideo, Play } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { getAttachmentImageUrl, setAttachmentImageUrl } from "@/lib/attachment-image-cache";

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico"];
const VIDEO_EXTENSIONS = ["mp4", "webm", "mov", "avi", "mkv", "flv", "wmv"];

function isImageFile(url: string, fileType?: string, fileName?: string): boolean {
  if (fileType === "image") return true;
  if (typeof fileType === "string" && fileType.startsWith("image/")) return true;
  const urlExt = (url || "").match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1]?.toLowerCase();
  if (urlExt && IMAGE_EXTENSIONS.includes(urlExt)) return true;
  const nameExt = (fileName || "").match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
  if (nameExt && IMAGE_EXTENSIONS.includes(nameExt)) return true;
  return false;
}

function isVideoFile(url: string, fileType?: string, fileName?: string): boolean {
  if (fileType === "video") return true;
  if (typeof fileType === "string" && fileType.startsWith("video/")) return true;
  const urlExt = (url || "").match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1]?.toLowerCase();
  if (urlExt && VIDEO_EXTENSIONS.includes(urlExt)) return true;
  const nameExt = (fileName || "").match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
  if (nameExt && VIDEO_EXTENSIONS.includes(nameExt)) return true;
  return false;
}

interface CompletedVideoCardProps {
  video: {
    id: string;
    title: string;
    completed_at?: string;
    archived_at?: string;
    updated_at?: string;
    attachments?: Array<{
      id: string;
      file_url: string;
      is_cover?: boolean;
      file_type?: string;
      name?: string;
    }>;
  };
  projectId?: string;
  onClick: () => void;
  onDelete?: () => void;
}

export function CompletedVideoCard({ video, projectId, onClick, onDelete }: CompletedVideoCardProps) {
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [directUrlFailed, setDirectUrlFailed] = useState(false);

  // Get first image attachment (try cover, then any image; also try first attachment as potential image)
  const imageAttachments = video.attachments?.filter((a) =>
    isImageFile(a.file_url, a.file_type, a.name)
  ) || [];
  const firstImage = imageAttachments.length > 0 ? imageAttachments[0] : null;

  const hasVideo = (video.attachments || []).some((a) => isVideoFile(a.file_url, a.file_type, a.name));
  const hasThumbnail = imageAttachments.length > 0;
  const imageCount =
    video.attachments?.filter((a) => isImageFile(a.file_url, a.file_type, a.name)).length || 0;

  const completedDate = video.completed_at || video.archived_at || video.updated_at;

  // Context menu
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY });
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const handleClick = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    const handleScroll = () => setContextMenu(null);
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu || !contextMenuRef.current) return;
    const rect = contextMenuRef.current.getBoundingClientRect();
    let { x, y } = contextMenu;
    if (x + rect.width > window.innerWidth) x = window.innerWidth - rect.width - 8;
    if (y + rect.height > window.innerHeight) y = window.innerHeight - rect.height - 8;
    if (x !== contextMenu.x || y !== contextMenu.y) {
      setContextMenu({ x, y });
    }
  }, [contextMenu]);

  // Prefer direct file_url when available (e.g. public B2) - instant load, no API round-trip
  const directImageUrl =
    firstImage?.file_url &&
    (firstImage.file_url.startsWith("http://") || firstImage.file_url.startsWith("https://"))
      ? firstImage.file_url
      : null;
  const useDirectUrl = !!directImageUrl && !directUrlFailed;

  useEffect(() => {
    if (!firstImage || !projectId || !video.id || useDirectUrl) return;
    const cached = getAttachmentImageUrl(projectId, video.id, firstImage.id);
    if (cached) {
      setThumbnailUrl(cached);
      setLoadFailed(false);
      return;
    }
    setLoadFailed(false);
    let cancelled = false;
    const url = `/api/projects/${projectId}/videos/${video.id}/attachments/${firstImage.id}/image`;
    apiFetch(url, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch");
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const objectUrl = URL.createObjectURL(blob);
        setAttachmentImageUrl(projectId, video.id, firstImage.id, objectUrl);
        setThumbnailUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, video.id, firstImage?.id, useDirectUrl]);

  return (
    <div
      onClick={onClick}
      onContextMenu={handleContextMenu}
      className="group p-2.5 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 hover:border-gray-300 transition-all cursor-pointer shadow-sm"
    >
      <div className="flex gap-2.5">
        {/* Content */}
        <div className="flex flex-col justify-center min-w-0 flex-1 gap-1">
          <div className="flex items-start gap-2">
            <div className="h-4 w-4 rounded-full bg-gray-200 flex items-center justify-center shrink-0 mt-0.5">
              <Check className="h-2.5 w-2.5 text-gray-500" />
            </div>
            <h4 className="text-[13px] font-medium leading-tight text-gray-800 line-clamp-2 group-hover:text-gray-900 transition-colors">
              {video.title}
            </h4>
          </div>

          {completedDate && (
            <p className="text-[11px] text-gray-400 ml-6">
              {format(new Date(completedDate), "MMM d, yyyy")}
            </p>
          )}
        </div>

        {/* Thumbnail - fetch via auth proxy (images only) */}
        {hasThumbnail && (
          <div className="relative h-10 w-10 shrink-0 rounded-lg overflow-hidden bg-gray-200 flex items-center justify-center">
            {loadFailed ? (
              <File className="h-5 w-5 text-gray-500" />
            ) : useDirectUrl && directImageUrl ? (
              <img
                src={directImageUrl}
                alt={video.title}
                className="h-full w-full object-cover opacity-75 group-hover:opacity-100 transition-opacity"
                loading="lazy"
                onError={() => setDirectUrlFailed(true)}
              />
            ) : thumbnailUrl ? (
              <img
                src={thumbnailUrl}
                alt={video.title}
                className="h-full w-full object-cover opacity-75 group-hover:opacity-100 transition-opacity"
                onError={() => setLoadFailed(true)}
              />
            ) : (
              <Loader2 className="h-5 w-5 text-gray-400 animate-spin" />
            )}
            {imageCount > 1 && (thumbnailUrl || (useDirectUrl && directImageUrl)) && (
              <div className="absolute bottom-0 right-0 bg-black/60 text-white text-[9px] font-medium px-1 py-0.5 rounded-tl">
                +{imageCount - 1}
              </div>
            )}
          </div>
        )}

        {/* Video icon when there's no image cover */}
        {!hasThumbnail && hasVideo && (
          <div className="relative h-10 w-10 shrink-0 rounded-lg overflow-hidden bg-gray-200 flex items-center justify-center">
            <FileVideo className="h-5 w-5 text-gray-500" />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <Play className="h-4 w-4 text-gray-700" fill="currentColor" />
            </div>
          </div>
        )}
      </div>

      {/* Right-click context menu */}
      {contextMenu && typeof document !== "undefined" && createPortal(
        <div
          ref={contextMenuRef}
          className="fixed z-200 min-w-[180px] bg-white border border-gray-200 rounded-xl shadow-xl py-1 animate-in fade-in-0 zoom-in-95 duration-100"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button
            className="w-full px-3 py-2 text-left text-[13px] text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors"
            onClick={(e) => { e.stopPropagation(); setContextMenu(null); onClick(); }}
          >
            <ExternalLink className="h-3.5 w-3.5 text-gray-400" />
            Open card
          </button>
          {onDelete && <div className="my-1 border-t border-gray-100" />}
          {onDelete && (
            <button
              className="w-full px-3 py-2 text-left text-[13px] text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors"
              onClick={(e) => { e.stopPropagation(); setContextMenu(null); onDelete(); }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
