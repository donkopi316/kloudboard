"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Circle, Calendar, Check, ChevronLeft, ChevronRight, Image as ImageIcon, ChevronDown, ChevronUp, Loader2, Paperclip, File } from "lucide-react";
import { format } from "date-fns";
import { AvatarImage } from "@/components/ui/avatar-image";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { getAuthHeaders, getBackendUrl } from "@/lib/api-client";
import { getAttachmentImageUrl, setAttachmentImageUrl } from "@/lib/attachment-image-cache";

interface Stage {
  id: string;
  name: string;
}

interface Video {
  id: string;
  title: string;
  description?: string;
  status: string;
  due_date?: string;
  created_at?: string;
  parent_name?: string;
  template?: {
    id: string;
    name: string;
    color: string;
  };
  script?: {
    id: string;
    title: string;
  };
  labels?: Array<{
    id: string;
    label?: {
      id: string;
      name: string;
      color: string;
    };
  }>;
  assignees?: Array<{
    id: string;
    user?: {
      id: string;
      email: string;
      full_name?: string;
      avatar_url?: string;
    };
  }>;
  comment_count?: number;
  attachments?: Array<{
    id: string;
    file_url: string;
    file_type?: string;
    name?: string;
    is_cover?: boolean;
  }>;
  show_preview?: boolean;
  checklist_stats?: {
    total: number;
    completed: number;
  };
  financial_summary: {
    income: number;
    expenses: number;
    net: number;
  };
  priority?: "urgent" | "high" | "medium" | "low";
}

interface VideoCardProps {
  video: Video;
  onClick: () => void;
  stages?: Stage[];
  onStatusChange?: (newStatus: string) => void;
  projectId?: string;
  isOverlay?: boolean;
  style?: React.CSSProperties;
  attributes?: any;
  listeners?: any;
  innerRef?: (node: HTMLElement | null) => void;
}

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico'];

function isImageFile(url: string, fileType?: string, fileName?: string): boolean {
  if (fileType === 'image') return true;
  if (typeof fileType === 'string' && fileType.startsWith('image/')) return true;
  const urlExt = (url || '').match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1]?.toLowerCase();
  if (urlExt && IMAGE_EXTENSIONS.includes(urlExt)) return true;
  const nameExt = (fileName || '').match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
  if (nameExt && IMAGE_EXTENSIONS.includes(nameExt)) return true;
  return false;
}

export const VideoCard = React.memo(function VideoCard({
  video,
  onClick,
  stages = [],
  onStatusChange,
  projectId,
  isOverlay,
  style,
  attributes,
  listeners,
  innerRef
}: VideoCardProps) {
  if (!video) {
    return null;
  }

  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [showAllAttachments, setShowAllAttachments] = useState(false);
  const [thumbnailObjectUrl, setThumbnailObjectUrl] = useState<string | null>(null);
  const [expandedObjectUrl, setExpandedObjectUrl] = useState<string | null>(null);
  const [thumbnailLoadFailed, setThumbnailLoadFailed] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const checklistStats = (video?.checklist_stats && typeof video.checklist_stats === 'object') ? {
    total: Number(video.checklist_stats.total) || 0,
    completed: Number(video.checklist_stats.completed) || 0
  } : { total: 0, completed: 0 };
  const checklistComplete = checklistStats.completed === checklistStats.total && checklistStats.total > 0;

  // Get image attachments for preview - also try first attachment when type is uncertain (backend may have image)
  const detectedImages = video.attachments?.filter(a => isImageFile(a.file_url, a.file_type, a.name)) || [];
  const imageAttachments = detectedImages.length > 0
    ? detectedImages
    : (video.attachments?.length ? [video.attachments[0]] : []); // Try first attachment as potential image
  const hasImages = imageAttachments.length > 0;
  const showPreview = video.show_preview !== false && hasImages; // Default to showing preview if there are images

  // Use direct file_url when available for instant display (no fetch delay)
  const firstAttachment = imageAttachments[0];
  const directImageUrl = firstAttachment?.file_url && (firstAttachment.file_url.startsWith("http://") || firstAttachment.file_url.startsWith("https://"))
    ? firstAttachment.file_url
    : null;

  const handlePrevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentImageIndex(prev => prev === 0 ? imageAttachments.length - 1 : prev - 1);
  };

  const handleNextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentImageIndex(prev => prev === imageAttachments.length - 1 ? 0 : prev + 1);
  };

  // Load thumbnail via Next.js API route (same-origin, no CORS); skip fetch when direct URL works
  const firstAttachmentId = imageAttachments[0]?.id;
  const [directUrlFailed, setDirectUrlFailed] = useState(false);
  const useDirectUrl = !!directImageUrl && !directUrlFailed;

  useEffect(() => {
    if (!hasImages || !firstAttachmentId || !projectId || !video.id || useDirectUrl) return;
    const cached = getAttachmentImageUrl(projectId, video.id, firstAttachmentId);
    if (cached) {
      setThumbnailObjectUrl(cached);
      setThumbnailLoadFailed(false);
      return;
    }
    setThumbnailLoadFailed(false);
    let cancelled = false;
    const base = getBackendUrl();
    const url = `${base}/api/projects/${projectId}/videos/${video.id}/attachments/${firstAttachmentId}/image`;
    getAuthHeaders().then((headers) =>
      fetch(url, { credentials: "include", headers: { ...headers } })
    )
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch");
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const objectUrl = URL.createObjectURL(blob);
        setAttachmentImageUrl(projectId, video.id, firstAttachmentId, objectUrl);
        setThumbnailObjectUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setThumbnailLoadFailed(true);
      });
    return () => { cancelled = true; };
  }, [projectId, video.id, hasImages, firstAttachmentId, useDirectUrl]);

  // Expanded view: prefer direct URL for instant display
  const currentAttachment = imageAttachments[currentImageIndex];
  const currentAttachmentId = currentAttachment?.id;
  const expandedDirectUrl = currentAttachment?.file_url && (currentAttachment.file_url.startsWith("http://") || currentAttachment.file_url.startsWith("https://"))
    ? currentAttachment.file_url
    : null;

  useEffect(() => {
    if (!showAllAttachments || !currentAttachmentId || !projectId || !video.id || expandedDirectUrl) return;
    const cached = getAttachmentImageUrl(projectId, video.id, currentAttachmentId);
    if (cached) {
      setExpandedObjectUrl(cached);
      return;
    }
    let cancelled = false;
    const base = getBackendUrl();
    const url = `${base}/api/projects/${projectId}/videos/${video.id}/attachments/${currentAttachmentId}/image`;
    getAuthHeaders().then((headers) =>
      fetch(url, { credentials: "include", headers: { ...headers } })
    )
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch");
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const objectUrl = URL.createObjectURL(blob);
        setAttachmentImageUrl(projectId, video.id, currentAttachmentId, objectUrl);
        setExpandedObjectUrl(objectUrl);
      })
      .catch(() => { });
    return () => { cancelled = true; };
  }, [projectId, video.id, showAllAttachments, currentImageIndex, currentAttachmentId, expandedDirectUrl]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowStatusDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleStatusClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowStatusDropdown(!showStatusDropdown);
  };

  const handleStatusSelect = (stageName: string) => {
    if (onStatusChange && stageName !== video.status) {
      onStatusChange(stageName);
    }
    setShowStatusDropdown(false);
  };

  return (
    <div
      ref={innerRef}
      {...attributes}
      {...listeners}
      style={{
        ...style,
        transform: isOverlay ? "rotate(1deg) scale(1.02)" : style?.transform,
      }}
      className={`bg-white rounded-xl transition-all duration-150 border min-h-[100px] cursor-pointer
        ${isOverlay
          ? "shadow-xl z-50 border-gray-200"
          : "shadow-sm hover:shadow-md hover:bg-gray-50/50 border-gray-100 hover:border-gray-200"
        }
      `}
      onClick={onClick}
    >
      <div className="px-3 py-3 h-full flex flex-col">
        {/* Row 1: Status circle + Title + Member initials (upper right) */}
        <div className="flex items-start gap-2">
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={handleStatusClick}
              className={`mt-[3px] rounded-full hover:bg-gray-100 p-0.5 -m-0.5 transition-colors ${checklistComplete ? 'text-blue-500' : 'text-gray-300 hover:text-gray-400'
                }`}
            >
              <Circle className="h-[14px] w-[14px] stroke-[2]" />
            </button>

            {/* Status dropdown */}
            {showStatusDropdown && stages.length > 0 && (
              <div className="absolute top-6 left-0 z-50 bg-white border border-gray-100 rounded-xl shadow-lg py-1.5 min-w-[140px]">
                {stages.map((stage) => (
                  <button
                    key={stage.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStatusSelect(stage.name);
                    }}
                    className="w-full px-3 py-2 text-left text-[12px] text-gray-700 hover:bg-gray-50 flex items-center gap-2 transition-colors"
                  >
                    <Circle className={`h-3 w-3 stroke-[2] ${video.status === stage.name ? 'text-gray-700' : 'text-gray-300'
                      }`} />
                    <span>{stage.name}</span>
                    {video.status === stage.name && (
                      <Check className="h-3 w-3 ml-auto text-gray-500" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h4 className="text-[13px] font-medium text-gray-800 leading-snug">{video.title}</h4>
          </div>

          {/* Member initials in upper right corner */}
          {video.assignees && video.assignees.length > 0 && (() => {
            const assignee = video.assignees[0];
            const u = assignee.user;
            const name = (
              u?.full_name ||
              u?.email ||
              (assignee as any)?.full_name ||
              (assignee as any)?.email ||
              ""
            ).trim();
            const twoLetters = name.length >= 2
              ? name.slice(0, 2).toUpperCase()
              : name.length === 1
                ? name[0].toUpperCase()
                : null;

            if (!twoLetters && !u?.avatar_url) return null;

            return (
              <div className="flex-shrink-0 mt-0.5">
                <div className="w-6 h-6 rounded-full overflow-hidden bg-blue-500 flex items-center justify-center border border-white shadow-sm">
                  {u?.avatar_url ? (
                    <img
                      src={u.avatar_url}
                      alt={u?.full_name || "User"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[9px] font-semibold text-white leading-none">
                      {twoLetters}
                    </span>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Spacer to push bottom content down */}
        <div className="flex-1 min-h-[12px]" />

        {/* Row 2: Metadata left + Attachment thumbnail right */}
        <div className="flex items-end justify-between mt-2 ml-[22px]">
          <div className="flex items-center gap-3 text-[11px] text-gray-400">
            {video.due_date && (
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                <span>{format(new Date(video.due_date), "MMM d")}</span>
              </span>
            )}

            {checklistStats && checklistStats.total > 0 && (
              <span className={`flex items-center gap-1 ${checklistComplete ? 'text-blue-500' : ''
                }`}>
                <Circle className={`h-3 w-3 ${checklistComplete ? 'fill-current' : ''}`} />
                <span>{checklistStats.completed}/{checklistStats.total}</span>
              </span>
            )}

            {/* Show attachment count only when we have images but no thumbnail (e.g. show_preview false) */}
            {!showPreview && hasImages && (
              <span className="flex items-center gap-1">
                <ImageIcon className="h-3 w-3" />
                <span>{imageAttachments.length}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Attachment thumbnail (picture) bottom right - always show when we have image attachments */}
            {hasImages && (
              <SimpleTooltip
                content={showAllAttachments ? "Collapse" : "Expand"}
                side="left"
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllAttachments(!showAllAttachments);
                  }}
                  className="relative flex-shrink-0 group/thumb"
                >
                  <div className="w-8 h-8 rounded overflow-hidden bg-gray-100 flex items-center justify-center">
                    {useDirectUrl && directImageUrl ? (
                      <img
                        src={directImageUrl}
                        alt="Attachment"
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={() => setDirectUrlFailed(true)}
                      />
                    ) : thumbnailObjectUrl ? (
                      <img
                        src={thumbnailObjectUrl}
                        alt="Attachment"
                        className="w-full h-full object-cover"
                        onError={() => setThumbnailLoadFailed(true)}
                      />
                    ) : thumbnailLoadFailed ? (
                      <File className="h-4 w-4 text-gray-500" />
                    ) : firstAttachmentId && projectId && video.id ? (
                      <img
                        src={`/api/projects/${projectId}/videos/${video.id}/attachments/${firstAttachmentId}/image`}
                        alt="Attachment"
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={() => setThumbnailLoadFailed(true)}
                      />
                    ) : (
                      <Loader2 className="h-4 w-4 text-gray-400 animate-spin" />
                    )}
                  </div>
                  {/* Expand/collapse overlay */}
                  <div className="absolute inset-0 bg-black/0 group-hover/thumb:bg-black/40 rounded flex items-center justify-center transition-all">
                    {showAllAttachments ? (
                      <ChevronUp className="h-4 w-4 text-white opacity-0 group-hover/thumb:opacity-100 transition-opacity" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-white opacity-0 group-hover/thumb:opacity-100 transition-opacity" />
                    )}
                  </div>
                  {/* Attachment count badge */}
                  {imageAttachments.length > 1 && (
                    <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-gray-900 text-white rounded-full flex items-center justify-center text-[8px] font-medium">
                      {imageAttachments.length}
                    </div>
                  )}
                </button>
              </SimpleTooltip>
            )}
          </div>
        </div>
      </div>

      {/* Expanded attachments view */}
      {showAllAttachments && hasImages && (
        <div className="border-t border-gray-100">
          <div className="relative aspect-[16/10] w-full bg-gray-50 group/expanded flex items-center justify-center">
            {expandedObjectUrl ? (
              <img
                src={expandedObjectUrl}
                alt={imageAttachments[currentImageIndex]?.name || "Attachment"}
                className="w-full h-full object-cover absolute inset-0"
              />
            ) : expandedDirectUrl ? (
              <img
                src={expandedDirectUrl}
                alt={imageAttachments[currentImageIndex]?.name || "Attachment"}
                className="w-full h-full object-cover absolute inset-0"
              />
            ) : currentAttachmentId && projectId && video.id ? (
              <img
                src={`/api/projects/${projectId}/videos/${video.id}/attachments/${currentAttachmentId}/image`}
                alt={imageAttachments[currentImageIndex]?.name || "Attachment"}
                className="w-full h-full object-cover absolute inset-0"
              />
            ) : (
              <Loader2 className="h-8 w-8 text-gray-400 animate-spin" />
            )}

            {/* Image counter */}
            <div className="absolute top-2 right-2 px-2 py-0.5 bg-black/50 rounded text-[10px] text-white font-medium">
              {currentImageIndex + 1}/{imageAttachments.length}
            </div>

            {/* Navigation arrows */}
            {imageAttachments.length > 1 && (
              <>
                <button
                  onClick={handlePrevImage}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 bg-black/40 hover:bg-black/60 rounded-full flex items-center justify-center opacity-0 group-hover/expanded:opacity-100 transition-opacity"
                >
                  <ChevronLeft className="h-4 w-4 text-white" />
                </button>
                <button
                  onClick={handleNextImage}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 bg-black/40 hover:bg-black/60 rounded-full flex items-center justify-center opacity-0 group-hover/expanded:opacity-100 transition-opacity"
                >
                  <ChevronRight className="h-4 w-4 text-white" />
                </button>
              </>
            )}
          </div>

          {/* Thumbnail strip */}
          {imageAttachments.length > 1 && (
            <div className="flex gap-1 p-2 bg-gray-50 overflow-x-auto">
              {imageAttachments.map((attachment, index) => {
                const cachedUrl = projectId && video.id
                  ? getAttachmentImageUrl(projectId, video.id, attachment.id)
                  : null;
                return (
                  <button
                    key={attachment.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentImageIndex(index);
                    }}
                    className={`shrink-0 w-10 h-10 rounded overflow-hidden transition-all ${index === currentImageIndex
                      ? 'ring-2 ring-gray-900 ring-offset-1'
                      : 'opacity-60 hover:opacity-100'
                      }`}
                  >
                    {cachedUrl ? (
                      <img
                        src={cachedUrl}
                        alt={attachment.name || `Attachment ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                        <ImageIcon className="h-4 w-4 text-gray-400" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

interface SortableVideoCardProps {
  video: Video;
  onClick: () => void;
  stages?: Stage[];
  onStatusChange?: (newStatus: string) => void;
  projectId?: string;
}

export function SortableVideoCard({ video, onClick, stages, onStatusChange, projectId }: SortableVideoCardProps) {
  const [cardHeight, setCardHeight] = useState<number | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: video.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  // Measure card height when mounted and when content changes
  useEffect(() => {
    if (cardRef.current && !isDragging) {
      setCardHeight(cardRef.current.offsetHeight);
    }
  }, [video, isDragging]);

  // Combined ref handler
  const setRefs = (node: HTMLElement | null) => {
    setNodeRef(node);
    (cardRef as React.MutableRefObject<HTMLDivElement | null>).current = node as HTMLDivElement | null;
  };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={{ ...style, height: cardHeight ? `${cardHeight}px` : 'auto' }}
        className="bg-gray-100/60 border-2 border-dashed border-gray-200 rounded-xl w-full"
      />
    );
  }

  return (
    <VideoCard
      video={video}
      onClick={onClick}
      stages={stages}
      onStatusChange={onStatusChange}
      projectId={projectId}
      innerRef={setRefs}
      style={style}
      attributes={attributes}
      listeners={listeners}
    />
  );
}