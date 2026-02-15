"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { DriveFile } from "@/lib/types/drive.types";
import { Checkbox } from "@/components/ui/checkbox";
import { Folder, File, Star, Users, MoreVertical, Download, Trash2, Pencil, ExternalLink, FileVideo, FileAudio, FileText, FileSpreadsheet, FileCode, Play, Presentation, Share2, FolderInput } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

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

interface FileCardProps {
  file: DriveFile;
  selected: boolean;
  onSelect: () => void;
  /** Called when opening the file; pass file (with optional resolved url for instant preview). */
  onOpen: (fileToOpen: DriveFile) => void;
  /** When set, opening uses client-side Link navigation (no full page refresh). Used for Kloudboard docs. */
  docHref?: string;
  /** When set, image files without file.url will fetch URL on demand for preview. */
  projectId?: string;
  onReview?: () => void;
  onDownload?: () => void;
  onRename?: () => void;
  onMove?: () => void;
  onDelete?: () => void;
  onShare?: () => void;
  onUnshare?: () => void;
  onStar?: () => void;
}

export function FileCard({ file, selected, onSelect, onOpen, docHref, projectId, onReview, onDownload, onRename, onMove, onDelete, onShare, onUnshare, onStar }: FileCardProps) {
  const [imageError, setImageError] = useState(false);
  const [resolvedImageUrl, setResolvedImageUrl] = useState<string | null>(null);
  const [isInView, setIsInView] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const mimeType = file.mime_type || file.mimeType;

  const isImageFile = isImage(mimeType, file.name);
  const isVideoFile = isVideo(mimeType);
  const needsThumbnailUrl = (isImageFile || isVideoFile) && !file.url && file.type !== "folder";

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

  useEffect(() => {
    if (!isInView || !needsThumbnailUrl || !projectId) return;
    let cancelled = false;
    const url = `/api/projects/${projectId}/drive/files/${file.id}?url=1`;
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
      } catch {
        // ignore
      }
      const headers: HeadersInit = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const r = await fetch(url, { credentials: "include", headers });
      if (cancelled) return;
      if (r.ok) {
        const data = await r.json();
        if (data?.file?.url) setResolvedImageUrl(data.file.url);
      }
    })();
    return () => { cancelled = true; };
  }, [isInView, needsThumbnailUrl, file.id, file.url, projectId]);

  const imageUrl = file.url || resolvedImageUrl;
  const showImagePreview = isImageFile && imageUrl && !imageError;
  const showVideoPreview = isVideo(mimeType) && imageUrl && !imageError;

  const getFileIcon = () => {
    if (isKloudboardDoc(mimeType)) {
      return (
        <svg viewBox="0 0 48 48" className="h-8 w-8">
          <path fill="#2196F3" d="M37,45H11c-1.657,0-3-1.343-3-3V6c0-1.657,1.343-3,3-3h19l10,10v29C40,43.657,38.657,45,37,45z" />
          <path fill="#BBDEFB" d="M40,13H30V3L40,13z" />
          <path fill="#1565C0" d="M30,13l10,10V13H30z" />
          <path fill="#E3F2FD" d="M15,23h18v2H15V23z M15,27h18v2H15V27z M15,31h18v2H15V31z M15,35h10v2H15V35z" />
        </svg>
      );
    }
    if (isVideo(mimeType)) return <FileVideo className="h-8 w-8 text-purple-500" />;
    if (isAudio(mimeType)) return <FileAudio className="h-8 w-8 text-pink-500" />;
    if (isPdf(mimeType)) return <FileText className="h-8 w-8 text-red-500" />;
    if (isSpreadsheet(mimeType)) return <FileSpreadsheet className="h-8 w-8 text-green-500" />;
    if (isDocument(mimeType)) return <FileText className="h-8 w-8 text-blue-500" />;
    if (isCode(mimeType)) return <FileCode className="h-8 w-8 text-orange-500" />;
    return <File className="h-8 w-8 text-muted-foreground" />;
  };

  const handleClick = (e: React.MouseEvent) => {
    // For folders: double-click to open, single click to select
    if (file.type === "folder") {
      onSelect();
      return;
    }
    // For doc files with docHref, Link handles navigation (client-side); do not call onOpen
    if (docHref) return;
    onOpen({ ...file, url: imageUrl || file.url });
  };

  const handleDoubleClick = () => {
    // Double click opens folders
    if (file.type === "folder") {
      onOpen(file);
    }
  };

  const cardClassName = cn(
    "group relative flex flex-col rounded-lg border border-[#E4E7EB] bg-white p-2 transition-all cursor-pointer",
    "hover:bg-gray-50",
    selected && "border-gray-400 bg-gray-50"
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
          onCheckedChange={onSelect}
          className="h-3.5 w-3.5 bg-background shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
        />
      </div>

      <div className="absolute right-1 top-1 z-10" onClick={(e) => e.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 bg-background shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <MoreVertical className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onOpen({ ...file, url: imageUrl || file.url }); }}>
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
            {file.type === "file" && onStar && (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onStar(); }}>
                <Star className={cn("h-4 w-4 mr-2 transition-none", file.starred && "fill-yellow-500 text-yellow-500")} />
                {file.starred ? "Remove from favorites" : "Favorite"}
              </DropdownMenuItem>
            )}
            {file.type === "file" && onMove && (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onMove(); }}>
                <FolderInput className="h-4 w-4 mr-2" />
                Move to...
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
                <DropdownMenuSeparator />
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
      <div className="relative mb-1.5 flex aspect-square items-center justify-center rounded-md bg-gray-50 border border-[#E4E7EB] overflow-hidden">
        {file.type === "folder" ? (
          <Folder className="h-8 w-8 text-primary" fill="currentColor" />
        ) : showImagePreview ? (
          <img
            src={imageUrl!}
            alt={file.name}
            className="h-full w-full object-cover"
            onError={() => setImageError(true)}
          />
        ) : showVideoPreview ? (
          <div className="relative h-full w-full bg-black">
            <video
              src={imageUrl!}
              className="h-full w-full object-cover"
              onError={() => setImageError(true)}
              muted
              preload="metadata"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/30">
              <div className="rounded-full bg-white/90 p-1.5">
                <Play className="h-4 w-4 text-black fill-black" />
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
          <p className="truncate text-xs font-medium leading-tight text-gray-900">{file.name}</p>
        </div>
        <div className="flex gap-0.5 items-center">
          {file.type === "file" && onStar ? (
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
      <div ref={cardRef} className={cardClassName}>
        {checkboxAndDropdown}
        <Link href={docHref} className="flex flex-col flex-1 min-w-0">
          {cardMainContent}
        </Link>
      </div>
    );
  }

  return (
    <div ref={cardRef} className={cardClassName} onClick={handleClick} onDoubleClick={handleDoubleClick}>
      {checkboxAndDropdown}
      {cardMainContent}
    </div>
  );
}
