"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Circle, Calendar, Check, Loader2, Paperclip } from "lucide-react";
import { format } from "date-fns";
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
  onComplete?: () => void;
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
  onComplete,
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
  const [thumbnailObjectUrl, setThumbnailObjectUrl] = useState<string | null>(null);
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

  // Resolve the image URL for a given attachment
  const getImageSrc = useCallback((attachment: { id: string; file_url: string }, index: number) => {
    const directUrl = attachment.file_url?.startsWith("http") ? attachment.file_url : null;
    if (directUrl) return directUrl;
    if (index === 0 && thumbnailObjectUrl) return thumbnailObjectUrl;
    if (projectId && video.id) {
      const cached = getAttachmentImageUrl(projectId, video.id, attachment.id);
      if (cached) return cached;
      return `/api/projects/${projectId}/videos/${video.id}/attachments/${attachment.id}/image`;
    }
    return null;
  }, [thumbnailObjectUrl, projectId, video.id]);

  const hasLabels = video.labels && video.labels.length > 0 && video.labels.some(l => l.label);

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
      {/* Cover image — shown inline when attachments exist */}
      {hasImages && (
        <div className="relative w-full group/cover overflow-hidden rounded-t-xl">
          {/* Horizontally scrollable images */}
          <div
            className="flex overflow-x-auto snap-x snap-mandatory scrollbar-hide"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {imageAttachments.map((attachment, index) => {
              const src = getImageSrc(attachment, index);
              return (
                <div
                  key={attachment.id}
                  className="w-full flex-shrink-0 snap-center aspect-[16/10] bg-gray-100 relative"
                >
                  {src ? (
                    <img
                      src={src}
                      alt={attachment.name || `Attachment ${index + 1}`}
                      className="w-full h-full object-cover"
                      loading="lazy"
                      onError={(e) => {
                        const el = e.target as HTMLImageElement;
                        // Hide the broken image, show a placeholder instead
                        el.style.display = "none";
                        if (el.parentElement) {
                          el.parentElement.classList.add("flex", "items-center", "justify-center");
                        }
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Loader2 className="h-5 w-5 text-gray-300 animate-spin" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Image count badge */}
          {imageAttachments.length > 1 && (
            <div className="absolute top-2 right-2 px-1.5 py-0.5 bg-black/50 backdrop-blur-sm rounded text-[10px] text-white font-medium tabular-nums">
              {imageAttachments.length} <Paperclip className="h-2.5 w-2.5 inline -mt-px" />
            </div>
          )}
        </div>
      )}

      <div className="px-3 py-2.5 flex flex-col flex-1">
        {/* Main row: status + title + labels + assignees + complete */}
        <div className="flex items-center gap-2">
          <div className="relative shrink-0" ref={dropdownRef}>
            <SimpleTooltip content="Change status" side="top">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleStatusClick(e);
                }}
                className={`rounded-full hover:bg-blue-50 p-0.5 -m-0.5 transition-colors group/status ${checklistComplete ? 'text-blue-500' : 'text-gray-300 hover:text-blue-500'
                  }`}
              >
                <Circle className="h-[14px] w-[14px] stroke-[2] group-hover/status:hidden" />
                <Check className="h-[14px] w-[14px] stroke-[2.5] hidden group-hover/status:block" />
              </button>
            </SimpleTooltip>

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
                    <Circle className={`h-3 w-3 stroke-[2] ${video.status === stage.name ? 'text-gray-700' : 'text-gray-300'}`} />
                    <span>{stage.name}</span>
                    {video.status === stage.name && (
                      <Check className="h-3 w-3 ml-auto text-gray-500" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <h4 className="text-[13px] font-medium text-gray-800 leading-snug truncate min-w-0 flex-1">{video.title}</h4>

          {/* Labels — inline to the right of title */}
          {hasLabels && (
            <div className="flex items-center gap-1 shrink-0">
              {video.labels!.filter(l => l.label).slice(0, 3).map((l) => (
                <span
                  key={l.id}
                  className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap"
                  style={{
                    backgroundColor: l.label!.color + "18",
                    color: l.label!.color,
                  }}
                >
                  {l.label!.name}
                </span>
              ))}
              {video.labels!.filter(l => l.label).length > 3 && (
                <span className="text-[10px] text-gray-400">+{video.labels!.filter(l => l.label).length - 3}</span>
              )}
            </div>
          )}

          {/* Assignee avatars — inline */}
          {video.assignees && video.assignees.length > 0 && (
            <div className="flex -space-x-1.5 shrink-0">
              {video.assignees.slice(0, 3).map((assignee) => {
                const u = assignee.user;
                const name = (u?.full_name || u?.email || "").trim();
                const initials = name.length >= 2
                  ? name.slice(0, 2).toUpperCase()
                  : name.length === 1 ? name[0].toUpperCase() : "?";

                return (
                  <SimpleTooltip key={assignee.id} content={u?.full_name || u?.email || "Unknown"} side="bottom">
                    <div
                      className="w-5.5 h-5.5 rounded-full overflow-hidden bg-blue-500 flex items-center justify-center border-[1.5px] border-white"
                      style={{ width: 22, height: 22 }}
                    >
                      {u?.avatar_url ? (
                        <img src={u.avatar_url} alt={name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-[8px] font-semibold text-white leading-none">{initials}</span>
                      )}
                    </div>
                  </SimpleTooltip>
                );
              })}
              {video.assignees.length > 3 && (
                <div className="rounded-full bg-gray-100 flex items-center justify-center border-[1.5px] border-white" style={{ width: 22, height: 22 }}>
                  <span className="text-[8px] font-medium text-gray-500">+{video.assignees.length - 3}</span>
                </div>
              )}
            </div>
          )}

          {onComplete && (
            <SimpleTooltip content="Complete" side="top">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onComplete();
                }}
                className="flex-shrink-0 p-1 rounded-md text-gray-300 hover:text-blue-500 hover:bg-blue-50 transition-colors"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
              </button>
            </SimpleTooltip>
          )}
        </div>

        {/* Metadata row: due date, checklist, comments, attachments */}
        {(video.due_date || checklistStats.total > 0 || (video.comment_count && video.comment_count > 0) || (video.attachments && video.attachments.length > 0)) && (
          <div className="flex items-center gap-3 mt-1.5 ml-[22px] text-[11px] text-gray-400">
            {video.due_date && (
              <span className={`flex items-center gap-1 ${new Date(video.due_date) < new Date() ? 'text-red-500' : ''}`}>
                <Calendar className="h-3 w-3" />
                <span>{format(new Date(video.due_date), "MMM d")}</span>
              </span>
            )}

            {checklistStats.total > 0 && (
              <span className={`flex items-center gap-1 ${checklistComplete ? 'text-blue-500' : ''}`}>
                <Check className="h-3 w-3" strokeWidth={2} />
                <span>{checklistStats.completed}/{checklistStats.total}</span>
              </span>
            )}

            {video.comment_count && video.comment_count > 0 ? (
              <span className="flex items-center gap-1">
                <svg className="h-3 w-3" viewBox="0 0 16 16" fill="currentColor"><path d="M2.5 3A1.5 1.5 0 0 0 1 4.5v5A1.5 1.5 0 0 0 2.5 11H4v2.5l3.5-2.5h4A1.5 1.5 0 0 0 13 9.5v-5A1.5 1.5 0 0 0 11.5 3h-9z" /></svg>
                <span>{video.comment_count}</span>
              </span>
            ) : null}

            {video.attachments && video.attachments.length > 0 && (
              <span className="flex items-center gap-1">
                <Paperclip className="h-3 w-3" />
                <span>{video.attachments.length}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

interface SortableVideoCardProps {
  video: Video;
  onClick: () => void;
  stages?: Stage[];
  onStatusChange?: (newStatus: string) => void;
  onComplete?: () => void;
  projectId?: string;
}

export function SortableVideoCard({ video, onClick, stages, onStatusChange, onComplete, projectId }: SortableVideoCardProps) {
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
        className="rounded-xl w-full border border-dashed border-gray-200 bg-gray-50/40"
      />
    );
  }

  return (
    <VideoCard
      video={video}
      onClick={onClick}
      stages={stages}
      onStatusChange={onStatusChange}
      onComplete={onComplete}
      projectId={projectId}
      innerRef={setRefs}
      style={style}
      attributes={attributes}
      listeners={listeners}
    />
  );
}