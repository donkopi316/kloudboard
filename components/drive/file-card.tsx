"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { DriveFile } from "@/lib/types/drive.types";
import { Checkbox } from "@/components/ui/checkbox";
import { Folder, File, Star, Users, MoreVertical, Download, Trash2, Pencil, ExternalLink, FileVideo, FileAudio, FileText, FileSpreadsheet, FileCode, Play, Presentation, Share2, FolderInput, Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { getOrCreateReviewShareUrl } from "@/lib/drive/review-links";
import { getLocalVideoBlob, revokeLocalVideoBlob } from "@/lib/drive/local-video-cache";

const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|bmp|svg|ico)(\?|$)/i;
const isImage = (mimeType?: string, fileName?: string) =>
  mimeType?.startsWith("image/") || (!!fileName && IMAGE_EXTENSIONS.test(fileName));
const isVideo = (mimeType?: string) => mimeType?.startsWith("video/");
const isAudio = (mimeType?: string) => mimeType?.startsWith("audio/");
const isPdf = (mimeType?: string) => mimeType === "application/pdf";
const isSpreadsheet = (mimeType?: string) =>
  mimeType?.includes("spreadsheet") || mimeType?.includes("excel") || mimeType === "text/csv";
const isDocument = (mimeType?: string) =>
  mimeType?.includes("document") || mimeType?.includes("word") || mimeType === "text/plain";
const isCode = (mimeType?: string) =>
  mimeType?.includes("javascript") || mimeType?.includes("json") || mimeType?.includes("html") || mimeType?.includes("css");
const isKloudboardDoc = (mimeType?: string) => mimeType === "application/kloudboard.document";

function getFileTypeColor(mimeType?: string): string {
  if (isKloudboardDoc(mimeType)) return "#2196F3";
  if (isVideo(mimeType)) return "#a855f7";
  if (isAudio(mimeType)) return "#ec4899";
  if (isPdf(mimeType)) return "#ef4444";
  if (isSpreadsheet(mimeType)) return "#22c55e";
  if (isDocument(mimeType)) return "#3b82f6";
  if (isCode(mimeType)) return "#f97316";
  if (mimeType?.startsWith("image/")) return "#06b6d4";
  return "#6b7280";
}

function getFileTypeLabel(mimeType?: string): string {
  if (isKloudboardDoc(mimeType)) return "DOC";
  if (isVideo(mimeType)) return "VID";
  if (isAudio(mimeType)) return "AUD";
  if (isPdf(mimeType)) return "PDF";
  if (isSpreadsheet(mimeType)) return "XLS";
  if (isDocument(mimeType)) return "DOC";
  if (isCode(mimeType)) return "< >";
  if (mimeType?.startsWith("image/")) return "IMG";
  return "FILE";
}

/** @deprecated Replaced by card element cloning in handleDragStart */
function setFileDragImage(e: React.DragEvent, fileName: string, mimeType?: string) {
  const color = getFileTypeColor(mimeType);
  const label = getFileTypeLabel(mimeType);

  const el = document.createElement("div");
  el.style.cssText = `
    position: fixed; left: -9999px; top: -9999px;
    display: flex; align-items: center; gap: 8px;
    padding: 6px 12px 6px 6px; background: white;
    border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.06);
    font-family: system-ui, -apple-system, sans-serif;
    max-width: 220px; height: 36px;
  `;

  const icon = document.createElement("div");
  icon.style.cssText = `
    width: 24px; height: 24px; border-radius: 6px;
    background: ${color}; display: flex; align-items: center;
    justify-content: center; flex-shrink: 0;
    font-size: 9px; font-weight: 700; color: white; letter-spacing: 0.3px;
  `;
  icon.textContent = label;

  const name = document.createElement("span");
  name.style.cssText = `
    font-size: 12px; font-weight: 500; color: #111827;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  `;
  name.textContent = fileName;

  el.appendChild(icon);
  el.appendChild(name);
  document.body.appendChild(el);

  e.dataTransfer.setDragImage(el, 24, 18);

  requestAnimationFrame(() => {
    document.body.removeChild(el);
  });
}

interface FileCardProps {
  file: DriveFile;
  selected: boolean;
  onSelect: (shiftKey?: boolean) => void;
  /** Called when opening the file; pass file (with optional resolved url for instant preview). */
  onOpen: (fileToOpen: DriveFile) => void;
  /** When set, opening uses client-side Link navigation (no full page refresh). Used for Kloudboard docs. */
  docHref?: string;
  /** When set, grid thumbnails use `/content?preview=1` (cached) and full `/content` for open/preview. */
  projectId?: string;
  onReview?: () => void;
  onDownload?: () => void;
  onRename?: () => void;
  onMove?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onShare?: () => void;
  onUnshare?: () => void;
  onStar?: () => void;
  /** Called when a file is dropped onto this folder card */
  onDropMove?: (draggedFileId: string) => void;
  allowDrag?: boolean;
  allowShareReviewLink?: boolean;
}

export function FileCard({ file, selected, onSelect, onOpen, docHref, projectId, onReview, onDownload, onRename, onMove, onDuplicate, onDelete, onShare, onUnshare, onStar, onDropMove, allowDrag = true, allowShareReviewLink = true }: FileCardProps) {
  const [imageError, setImageError] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mimeType = file.mime_type || file.mimeType;
  const { toast } = useToast();

  const [isDragOver, setIsDragOver] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragLeaveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Programmatically click the trigger so Radix properly anchors the menu
    triggerRef.current?.click();
  }, []);

  const isDraggable = allowDrag;
  const isDropTarget = file.type === "folder" && !!onDropMove;

  const handleDragStart = useCallback((e: React.DragEvent) => {
    if (!allowDrag) return;
    e.dataTransfer.setData("text/plain", file.id);
    e.dataTransfer.effectAllowed = "move";
    // Clone the actual card as the drag image so it looks identical
    const card = cardRef.current;
    if (card) {
      const clone = card.cloneNode(true) as HTMLElement;
      clone.style.position = "fixed";
      clone.style.left = "-9999px";
      clone.style.top = "-9999px";
      clone.style.width = `${card.offsetWidth}px`;
      clone.style.height = `${card.offsetHeight}px`;
      clone.style.opacity = "0.95";
      clone.style.boxShadow = "0 8px 24px rgba(0,0,0,0.15)";
      clone.style.borderRadius = "12px";
      clone.style.pointerEvents = "none";
      clone.style.zIndex = "9999";
      document.body.appendChild(clone);
      const rect = card.getBoundingClientRect();
      e.dataTransfer.setDragImage(clone, e.clientX - rect.left, e.clientY - rect.top);
      requestAnimationFrame(() => {
        if (document.body.contains(clone)) document.body.removeChild(clone);
      });
    }
    setIsDragging(true);
  }, [allowDrag, file.id]);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!isDropTarget) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragLeaveTimeout.current) {
      clearTimeout(dragLeaveTimeout.current);
      dragLeaveTimeout.current = null;
    }
    setIsDragOver(true);
  }, [isDropTarget]);

  const handleDragLeave = useCallback(() => {
    if (!isDropTarget) return;
    // Debounce to avoid flicker when moving between child elements
    dragLeaveTimeout.current = setTimeout(() => setIsDragOver(false), 50);
  }, [isDropTarget]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    if (!isDropTarget) return;
    e.preventDefault();
    setIsDragOver(false);
    const draggedFileId = e.dataTransfer.getData("text/plain");
    if (!draggedFileId || draggedFileId === file.id) return;
    onDropMove!(draggedFileId);
  }, [isDropTarget, file.id, onDropMove]);

  const isImageFile = isImage(mimeType, file.name);
  const isVideoFile = isVideo(mimeType);
  const driveContentUrl =
    projectId && file.type === "file"
      ? `/api/projects/${projectId}/drive/files/${file.id}/content`
      : null;
  const localBlob = isVideoFile ? getLocalVideoBlob(file.storage_path) : null;
  const fullMediaUrl = localBlob || file.url || driveContentUrl;

  const [videoThumbnail, setVideoThumbnail] = useState<string | null>(null);
  const thumbnailUploaded = useRef(false);

  useEffect(() => {
    const url = videoThumbnail;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [videoThumbnail]);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setIsInView(true);
      },
      { rootMargin: "100px", threshold: 0.01 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const hasThumbnailFlag = !!(file.metadata as any)?.has_thumbnail;

  useEffect(() => {
    if (!isInView || !isVideoFile || !projectId || file.type === "folder") return;
    if (!hasThumbnailFlag) return;
    let cancelled = false;
    const thumbUrl = `/api/projects/${projectId}/drive/files/${file.id}/thumbnail`;
    (async () => {
      let token: string | null = null;
      try {
        const { getAccessToken } = await import("@/lib/utils/token");
        const { createClient } = await import("@/lib/supabase/client");
        token = getAccessToken();
        if (!token) {
          const supabase = createClient();
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) token = session.access_token;
        }
      } catch { /* ignore */ }
      const headers: HeadersInit = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      try {
        const r = await fetch(thumbUrl, { credentials: "include", headers });
        if (cancelled) return;
        if (r.ok) {
          const blob = await r.blob();
          if (!cancelled) setVideoThumbnail(URL.createObjectURL(blob));
        }
      } catch { /* ignore - will fall back to video preview */ }
    })();
    return () => { cancelled = true; };
  }, [isInView, isVideoFile, file.id, file.type, projectId, hasThumbnailFlag]);

  const imageGridSrc =
    file.url ||
    (isImageFile && driveContentUrl && isInView
      ? `${driveContentUrl}?preview=1`
      : null);
  const hasVideoThumb = isVideoFile && videoThumbnail && !imageError;
  const showImagePreview = isImageFile && !!imageGridSrc && !imageError;
  const showVideoPreview =
    isVideoFile && !!fullMediaUrl && !imageError && !hasVideoThumb;
  const canShareReviewLink =
    allowShareReviewLink &&
    file.type === "file" &&
    (isImageFile || isVideoFile || isPdf(mimeType) || isAudio(mimeType));

  const getFileIcon = () => {
    if (isKloudboardDoc(mimeType)) {
      return (
        <svg viewBox="0 0 48 48" className="h-9 w-9">
          <path fill="#2196F3" d="M37,45H11c-1.657,0-3-1.343-3-3V6c0-1.657,1.343-3,3-3h19l10,10v29C40,43.657,38.657,45,37,45z" />
          <path fill="#BBDEFB" d="M40,13H30V3L40,13z" />
          <path fill="#1565C0" d="M30,13l10,10V13H30z" />
          <path fill="#E3F2FD" d="M15,23h18v2H15V23z M15,27h18v2H15V27z M15,31h18v2H15V31z M15,35h10v2H15V35z" />
        </svg>
      );
    }
    if (isVideo(mimeType)) return <FileVideo className="h-9 w-9 text-purple-500/80" strokeWidth={1.5} />;
    if (isAudio(mimeType)) return <FileAudio className="h-9 w-9 text-pink-500/80" strokeWidth={1.5} />;
    if (isPdf(mimeType)) return <FileText className="h-9 w-9 text-red-500/80" strokeWidth={1.5} />;
    if (isSpreadsheet(mimeType)) return <FileSpreadsheet className="h-9 w-9 text-green-500/80" strokeWidth={1.5} />;
    if (isDocument(mimeType)) return <FileText className="h-9 w-9 text-blue-500/80" strokeWidth={1.5} />;
    if (isCode(mimeType)) return <FileCode className="h-9 w-9 text-orange-500/80" strokeWidth={1.5} />;
    return <File className="h-9 w-9 text-muted-foreground" strokeWidth={1.5} />;
  };

  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClick = (e: React.MouseEvent) => {
    // Delay selection so a double-click can cancel it
    const shiftKey = e.shiftKey;
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    clickTimerRef.current = setTimeout(() => {
      onSelect(shiftKey);
      clickTimerRef.current = null;
    }, 200);
  };

  const handleDoubleClick = () => {
    // Cancel the pending single-click selection
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    if (file.type === "folder") {
      onOpen(file);
    } else if (docHref) {
      window.location.href = docHref;
    } else {
      onOpen({ ...file, url: fullMediaUrl || file.url });
    }
  };

  const cardClassName = cn(
    "group relative flex flex-col rounded-xl border shadow-sm bg-white p-2.5 transition-all duration-75",
    "hover:shadow-md",
    !selected && !isDragOver && "hover:border-[#E4E7EB]",
    "cursor-grab active:cursor-grabbing",
    !isDragOver && !selected && "border-transparent",
    selected && !isDragOver && "border-primary/40 bg-primary/[0.04] shadow-sm",
    isDragOver && "border-primary ring-2 ring-primary/25 bg-primary/[0.06] shadow-lg scale-[1.02]",
    isDragging && "opacity-30 scale-95"
  );

  // Checkbox and dropdown stay OUTSIDE any Link so clicking them only toggles selection / opens menu (no navigation)
  const checkboxAndDropdown = (
    <>
      <div
        className="absolute left-1 top-1 z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <Checkbox
          checked={selected}
          onClick={(e: React.MouseEvent) => {
            e.stopPropagation();
            onSelect(e.shiftKey);
          }}
          className={cn(
            "h-[18px] w-[18px] rounded-[6px] border-gray-300 shadow-sm transition-all",
            "data-[state=checked]:bg-[#3B82F6] data-[state=checked]:border-[#3B82F6] data-[state=checked]:text-white data-[state=checked]:shadow-[0_0_0_3px_rgba(59,130,246,0.18)]",
            selected
              ? "opacity-100"
              : "bg-white opacity-0 group-hover:opacity-100",
          )}
        />
      </div>

      <div className="absolute right-1 top-1 z-10" onClick={(e) => e.stopPropagation()}>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              ref={triggerRef}
              variant="ghost"
              size="icon"
              className={cn(
                "h-7 w-7 rounded-lg bg-background shadow-sm transition-opacity",
                menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              )}
            >
              <MoreVertical className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onOpen({ ...file, url: fullMediaUrl || file.url }); }}>
              <ExternalLink className="h-4 w-4 mr-2" />
              Open
            </DropdownMenuItem>
            {file.type === "file" && onDownload && (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onDownload(); }}>
                <Download className="h-4 w-4 mr-2" />
                Download
              </DropdownMenuItem>
            )}
            {onRename && (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onRename(); }}>
                <Pencil className="h-4 w-4 mr-2" />
                Rename
              </DropdownMenuItem>
            )}
            {onStar && (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onStar(); }}>
                <Star className={cn("h-4 w-4 mr-2 transition-none", file.starred && "fill-yellow-500 text-yellow-500")} />
                {file.starred ? "Remove from favorites" : "Favorite"}
              </DropdownMenuItem>
            )}
            {onMove && (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onMove(); }}>
                <FolderInput className="h-4 w-4 mr-2" />
                Move to...
              </DropdownMenuItem>
            )}
            {onDuplicate && (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onDuplicate(); }}>
                <Copy className="h-4 w-4 mr-2" />
                Duplicate
              </DropdownMenuItem>
            )}
            {canShareReviewLink && projectId && (
              <DropdownMenuItem
                onClick={async (e) => {
                  e.stopPropagation();
                  const url = await getOrCreateReviewShareUrl(projectId, file.id);
                  if (!url) {
                    toast({
                      title: "Could not create review link",
                      description: "Please try again in a moment.",
                      variant: "destructive",
                    });
                    return;
                  }
                  try {
                    await navigator.clipboard.writeText(url);
                    toast({
                      title: "Review link copied",
                      description: file.name,
                    });
                  } catch {
                    window.prompt("Review link", url);
                  }
                }}
              >
                <Link2 className="h-4 w-4 mr-2" />
                Share review link
              </DropdownMenuItem>
            )}
            {file.type === "folder" && (file.shared && onUnshare ? (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onUnshare(); }}>
                <Share2 className="h-4 w-4 mr-2" />
                Unshare
              </DropdownMenuItem>
            ) : !file.shared && onShare ? (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onShare(); }}>
                <Share2 className="h-4 w-4 mr-2" />
                Share
              </DropdownMenuItem>
            ) : null)}
            {onDelete && (
              <>
                <DropdownMenuItem
                  className="text-[#ef4444] focus:text-[#ef4444] focus:bg-[#FEF2F2]"
                  onClick={(e) => { e.stopPropagation(); onDelete(); }}
                >
                  <Trash2 className="h-4 w-4 mr-2 text-[#ef4444]" />
                  Delete
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );

  const cardMainContent = (
    <>
      <div className={cn(
        "relative mb-2 flex aspect-square items-center justify-center rounded-lg overflow-hidden transition-colors",
        file.type === "folder"
          ? isDragOver ? "bg-primary/[0.12]" : "bg-primary/[0.06]"
          : "bg-gray-50"
      )}>
        {/* Drop overlay for folder targets */}
        {isDragOver && file.type === "folder" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-primary/[0.08] rounded-lg">
            <FolderInput className="h-6 w-6 text-primary mb-1" />
            <span className="text-[10px] font-semibold text-primary">Drop here</span>
          </div>
        )}
        {file.type === "folder" ? (
          <Folder className={cn("h-10 w-10 text-primary transition-opacity", isDragOver && "opacity-20")} fill="currentColor" />
        ) : hasVideoThumb ? (
          <div className="relative h-full w-full bg-black">
            <img
              src={videoThumbnail!}
              alt={file.name}
              className="h-full w-full object-cover"
              onError={() => setImageError(true)}
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/20">
              <div className="rounded-full bg-white/90 p-2">
                <Play className="h-5 w-5 text-black fill-black" />
              </div>
            </div>
          </div>
        ) : showImagePreview ? (
          <img
            src={imageGridSrc!}
            alt={file.name}
            className="h-full w-full object-cover"
            onError={() => setImageError(true)}
            decoding="async"
          />
        ) : showVideoPreview ? (
          <div className="relative h-full w-full bg-black">
            <video
              src={fullMediaUrl!}
              className="h-full w-full object-cover"
              onError={() => setImageError(true)}
              muted
              playsInline
              preload="metadata"
              onLoadedMetadata={(e) => {
                const video = e.currentTarget;
                const dur = video.duration;
                const safe =
                  Number.isFinite(dur) && dur > 0
                    ? Math.min(0.1, Math.max(0.02, dur * 0.05))
                    : 0.1;
                try {
                  video.currentTime = safe;
                } catch {
                  /* ignore */
                }
              }}
              onSeeked={(e) => {
                const video = e.currentTarget;
                // Browsers often fire seeked at t=0 before our metadata seek; skip black frame.
                if (video.currentTime < 0.015) return;
                if (thumbnailUploaded.current || !projectId) return;
                if (!video.videoWidth || !video.videoHeight) return;
                thumbnailUploaded.current = true;
                try {
                  const canvas = document.createElement("canvas");
                  canvas.width = Math.min(video.videoWidth, 480);
                  canvas.height = Math.round(
                    canvas.width * (video.videoHeight / video.videoWidth),
                  );
                  const ctx = canvas.getContext("2d");
                  if (!ctx) return;
                  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                  canvas.toBlob(
                    async (blob) => {
                      if (!blob) return;
                      try {
                        let token: string | null = null;
                        try {
                          const { getAccessToken } = await import("@/lib/utils/token");
                          token = getAccessToken();
                        } catch { /* ignore */ }
                        const headers: HeadersInit = {};
                        if (token) headers.Authorization = `Bearer ${token}`;
                        const fd = new FormData();
                        fd.append("thumbnail", blob, "thumb.jpg");
                        await fetch(
                          `/api/projects/${projectId}/drive/files/${file.id}/thumbnail`,
                          { method: "POST", body: fd, credentials: "include", headers },
                        );
                        revokeLocalVideoBlob(file.storage_path);
                        setVideoThumbnail(URL.createObjectURL(blob));
                      } catch { /* best-effort */ }
                    },
                    "image/jpeg",
                    0.7,
                  );
                } catch { /* canvas security error — ignore */ }
              }}
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/20">
              <div className="rounded-full bg-white/90 p-2">
                <Play className="h-5 w-5 text-black fill-black" />
              </div>
            </div>
          </div>
        ) : file.thumbnail ? (
          <img
            src={file.thumbnail}
            alt={file.name}
            className="h-full w-full object-cover"
            onError={() => setImageError(true)}
          />
        ) : (
          getFileIcon()
        )}

        {/* Review button removed - images/videos open review on click, documents open directly */}
      </div>

      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium leading-tight text-gray-900">{file.name}</p>
        </div>
        <div className="flex gap-0.5 items-center">
          {onStar ? (
            <button
              onClick={(e) => { e.stopPropagation(); onStar(); }}
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-yellow-500 hover:bg-yellow-50 transition-colors"
              title={file.starred ? "Unstar" : "Star"}
              aria-label={file.starred ? "Unstar" : "Star"}
            >
              <Star className={cn("h-3 w-3 transition-none", file.starred && "fill-yellow-500 text-yellow-500")} />
            </button>
          ) : file.starred ? (
            <Star className="h-3 w-3 shrink-0 transition-none fill-yellow-500 text-yellow-500" />
          ) : null}
          {file.shared && <Users className="h-3 w-3 shrink-0 text-muted-foreground" />}
        </div>
      </div>
    </>
  );

  if (docHref && file.type !== "folder") {
    return (
      <div
        ref={cardRef}
        data-drive-item
        className={cardClassName}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        draggable={isDraggable}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onContextMenu={handleContextMenu}
      >
        {checkboxAndDropdown}
        {cardMainContent}
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      data-drive-item
      className={cardClassName}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleContextMenu}
      draggable={isDraggable}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {checkboxAndDropdown}
      {cardMainContent}
    </div>
  );
}
