"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Circle, Calendar, Check, Loader2, Paperclip, ArrowRight, Trash2, CheckCircle2, ExternalLink, MoreHorizontal, Play } from "lucide-react";
import { format } from "date-fns";
import { SimpleTooltip } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiFetch } from "@/lib/api-client";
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
  kanban_stage_id?: string | null;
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
  custom_fields?: Record<string, unknown>;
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

/** When set, identifies the column even if another column shares the same title */
type StatusChangeHandler = (targetStageId: string, targetName: string) => void;

interface VideoCardProps {
  video: Video;
  onClick: () => void;
  stages?: Stage[];
  onStatusChange?: StatusChangeHandler;
  onComplete?: () => void;
  onDelete?: () => void;
  projectId?: string;
  isOverlay?: boolean;
  style?: React.CSSProperties;
  attributes?: any;
  listeners?: any;
  innerRef?: (node: HTMLElement | null) => void;
}

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico'];
const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov', 'avi', 'mkv', 'flv', 'wmv'];

function isImageFile(url: string, fileType?: string, fileName?: string): boolean {
  if (fileType === 'image') return true;
  if (typeof fileType === 'string' && fileType.startsWith('image/')) return true;
  const urlExt = (url || '').match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1]?.toLowerCase();
  if (urlExt && IMAGE_EXTENSIONS.includes(urlExt)) return true;
  const nameExt = (fileName || '').match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
  if (nameExt && IMAGE_EXTENSIONS.includes(nameExt)) return true;
  return false;
}

function isVideoFile(url: string, fileType?: string, fileName?: string): boolean {
  if (fileType === 'video') return true;
  if (typeof fileType === 'string' && fileType.startsWith('video/')) return true;
  const urlExt = (url || '').match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1]?.toLowerCase();
  if (urlExt && VIDEO_EXTENSIONS.includes(urlExt)) return true;
  const nameExt = (fileName || '').match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
  if (nameExt && VIDEO_EXTENSIONS.includes(nameExt)) return true;
  return false;
}

/** Card icon from JSON custom fields (set via API or future UI). */
function getCardEmojiFromCustomFields(customFields: unknown): string | null {
  if (!customFields || typeof customFields !== "object") return null;
  const o = customFields as Record<string, unknown>;
  const raw = o.emoji ?? o.card_emoji ?? o.icon;
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  return t.length > 0 ? t : null;
}

export const VideoCard = React.memo(function VideoCard({
  video,
  onClick,
  stages = [],
  onStatusChange,
  onComplete,
  onDelete,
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

  const [thumbnailObjectUrl, setThumbnailObjectUrl] = useState<string | null>(null);
  const [, setThumbnailLoadFailed] = useState(false);
  const [videoLoadFailed, setVideoLoadFailed] = useState(false);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  // `Video["attachments"]` is optional, so it can be `undefined`. Keep this state always as an array
  // to avoid null/undefined checks everywhere.
  const [fetchedAttachments, setFetchedAttachments] = useState<NonNullable<Video["attachments"]>>([]);
  const [isFetchingAttachments, setIsFetchingAttachments] = useState(false);
  const [attachmentsFetchAttempted, setAttachmentsFetchAttempted] = useState(false);
  const [showVideoControls, setShowVideoControls] = useState(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [showMoveSubmenu, setShowMoveSubmenu] = useState(false);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  /** Ignore card open briefly after status change so Radix/menu close does not "click through" to the card. */
  const suppressCardOpenUntilRef = useRef(0);

  const isCardInStage = useCallback(
    (stage: Stage) =>
      video.kanban_stage_id
        ? video.kanban_stage_id === stage.id
        : video.status === stage.name,
    [video.kanban_stage_id, video.status],
  );

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY });
    setShowMoveSubmenu(false);
  }, []);

  // Close context menu on outside click, escape, or scroll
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

  // Adjust context menu position to stay within viewport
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

  const checklistStats = (video?.checklist_stats && typeof video.checklist_stats === 'object') ? {
    total: Number(video.checklist_stats.total) || 0,
    completed: Number(video.checklist_stats.completed) || 0
  } : { total: 0, completed: 0 };
  const checklistComplete = checklistStats.completed === checklistStats.total && checklistStats.total > 0;

  // Preserve "known empty" attachments coming from the board payload.
  // Only fetch lazily when the modal/board payload does not include `attachments`.
  const hasKnownAttachments = Array.isArray(video.attachments);
  const attachmentsFromProps = hasKnownAttachments ? video.attachments : undefined;
  const attachments = hasKnownAttachments ? (attachmentsFromProps || []) : fetchedAttachments;
  const shouldFetchAttachments =
    projectId &&
    video.id &&
    !hasKnownAttachments &&
    !isFetchingAttachments &&
    fetchedAttachments.length === 0 &&
    !attachmentsFetchAttempted;

  // Get image attachments for preview. IMPORTANT: do not fallback to "first attachment as image"
  // blindly (it breaks .mp4 previews, leaving the cover blank).
  const detectedImages = attachments.filter(a => isImageFile(a.file_url, a.file_type, a.name)) || [];
  const imageAttachments = detectedImages;
  const hasImages = imageAttachments.length > 0;

  const detectedVideos = attachments.filter(a => isVideoFile(a.file_url, a.file_type, a.name));
  const hasVideos = detectedVideos.length > 0;
  const firstVideoAttachment = detectedVideos[0] ?? null;

  const hasAttachments = attachments.length > 0;
  // If we can't confidently classify attachments as video (missing file_type/name/ext),
  // and there are attachments but no image cover, assume the first attachment is a video.
  const fallbackVideoAttachment = !hasImages && hasAttachments ? attachments[0] : null;
  const effectiveVideoAttachment = firstVideoAttachment || fallbackVideoAttachment;

  // Prefer an authenticated proxy to avoid broken/inaccessible `file_url` values.
  const videoCoverSrc =
    projectId && video.id && effectiveVideoAttachment?.id
      ? `/api/projects/${projectId}/videos/${video.id}/attachments/${effectiveVideoAttachment.id}/file`
      : effectiveVideoAttachment?.file_url || null;

  const cardEmoji =
    video.show_preview !== false ? getCardEmojiFromCustomFields(video.custom_fields) : null;
  const showEmojiCover = Boolean(cardEmoji);
  const showAttachmentCover =
    video.show_preview !== false &&
    !showEmojiCover &&
    (hasImages || !!effectiveVideoAttachment);

  useEffect(() => {
    // Reset lazy attachment fetch state when switching cards.
    setFetchedAttachments([]);
    setIsFetchingAttachments(false);
    setAttachmentsFetchAttempted(false);
    // Also reset preview flags.
    setVideoLoadFailed(false);
    setShowVideoControls(false);
    setIsPreviewPlaying(false);
    setVideoObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [video.id]);

  useEffect(() => {
    if (!projectId || !video.id) return;
    if (!shouldFetchAttachments) return;

    setIsFetchingAttachments(true);
    let cancelled = false;

    apiFetch(`/api/projects/${projectId}/videos/${video.id}/attachments`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch attachments");
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.attachments) ? data.attachments : [];
        setFetchedAttachments(list);
      })
      .catch(() => {
        // If fetching fails, keep card minimal; don't break board rendering.
      })
      .finally(() => {
        if (!cancelled) {
          setIsFetchingAttachments(false);
          setAttachmentsFetchAttempted(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, video.id, shouldFetchAttachments]);

  useEffect(() => {
    // Reset video error state when switching videos/attachments.
    setVideoLoadFailed(false);
    setVideoObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setShowVideoControls(false);
    setIsPreviewPlaying(false);
  }, [videoCoverSrc]);

  const handlePlayPreview = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      setShowVideoControls(true);
      // Let React commit the controls update, then start playback.
      setTimeout(() => {
        previewVideoRef.current
          ?.play()
          .catch(() => {
            // Autoplay might be blocked; user can use controls if available.
          });
      }, 0);
    },
    [],
  );

  useEffect(() => {
    if (!videoCoverSrc) return;
    let cancelled = false;
    let localObjectUrl: string | null = null;
    (async () => {
      try {
        // Fetch via apiFetch so Authorization headers are included (video tag can't set them).
        const res = await apiFetch(videoCoverSrc, { credentials: "include" });
        if (!res.ok) throw new Error("Failed to fetch video blob");
        const blob = await res.blob();
        if (cancelled) return;
        localObjectUrl = URL.createObjectURL(blob);
        setVideoObjectUrl(localObjectUrl);
        setVideoLoadFailed(false);
      } catch {
        if (!cancelled) setVideoLoadFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
    };
  }, [videoCoverSrc]);

  // First attachment id for caching / proxy route
  const firstAttachmentId = imageAttachments[0]?.id;

  useEffect(() => {
    if (!hasImages || !firstAttachmentId || !projectId || !video.id) return;
    const cached = getAttachmentImageUrl(projectId, video.id, firstAttachmentId);
    if (cached) {
      setThumbnailObjectUrl(cached);
      setThumbnailLoadFailed(false);
      return;
    }
    setThumbnailLoadFailed(false);
    let cancelled = false;
    const url = `/api/projects/${projectId}/videos/${video.id}/attachments/${firstAttachmentId}/image`;
    apiFetch(url, { credentials: "include" })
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
  }, [projectId, video.id, hasImages, firstAttachmentId]);

  // Resolve the image URL for a given attachment
  const getImageSrc = useCallback(
    (attachment: { id: string; file_url: string }, index: number) => {
      // Prefer cached blob URL when available for the first image
      if (index === 0 && thumbnailObjectUrl) return thumbnailObjectUrl;
      if (projectId && video.id) {
        const cached = getAttachmentImageUrl(projectId, video.id, attachment.id);
        if (cached) return cached;
        // Always route via our authenticated proxy to avoid CORS / auth issues
        return `/api/projects/${projectId}/videos/${video.id}/attachments/${attachment.id}/image`;
      }
      // Fallback to raw file_url if we don't have project context
      return attachment.file_url || null;
    },
    [thumbnailObjectUrl, projectId, video.id]
  );

  const hasLabels = video.labels && video.labels.length > 0 && video.labels.some(l => l.label);

  const hasFooterMeta =
    Boolean(video.due_date) ||
    checklistStats.total > 0 ||
    Boolean(video.comment_count && video.comment_count > 0) ||
    Boolean(video.attachments && video.attachments.length > 0);
  const hasAssigneeFooter = Boolean(video.assignees && video.assignees.length > 0);

  return (
    <div
      ref={innerRef}
      {...attributes}
      {...listeners}
      data-card-id={video.id}
      style={{
        ...style,
        transform: isOverlay ? "rotate(1deg) scale(1.02)" : style?.transform,
      }}
      className={`group/card bg-white rounded-xl transition-all duration-150 border min-h-[100px] cursor-pointer
        ${isOverlay
          ? "shadow-xl z-50 border-gray-200"
          : "shadow-sm hover:shadow-md hover:bg-gray-50/50 border-gray-100 hover:border-gray-200"
        }
      `}
      onClick={(e) => {
        if (Date.now() < suppressCardOpenUntilRef.current) return;
        if ((e.target as HTMLElement).closest("[data-sortable-no-drag]")) return;
        onClick();
      }}
      onContextMenu={handleContextMenu}
    >
      {/* Cover: optional emoji (custom_fields) replaces attachment preview; else images/video in a wide frame */}
      {(showEmojiCover || showAttachmentCover) && (
        <>
          {showEmojiCover && (
            <div
              className="relative w-full overflow-hidden rounded-t-xl bg-gray-50 border-b border-gray-100 flex items-center justify-center aspect-video min-h-[80px]"
              aria-label="Card icon"
            >
              <span className="text-[2.25rem] leading-none select-none">{cardEmoji}</span>
            </div>
          )}

          {showAttachmentCover && hasImages && (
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
                      className="w-full flex-shrink-0 snap-center aspect-video bg-gray-100 relative"
                    >
                      {src ? (
                        <img
                          src={src}
                          alt={attachment.name || `Attachment ${index + 1}`}
                          className="w-full h-full object-contain"
                          loading="lazy"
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

          {showAttachmentCover && !hasImages && effectiveVideoAttachment && (
            <div className="relative w-full group/cover overflow-hidden rounded-t-xl bg-black">
              <div className="relative w-full aspect-video bg-black">
                {videoObjectUrl && !videoLoadFailed ? (
                  <video
                    ref={previewVideoRef}
                    src={videoObjectUrl}
                    className="w-full h-full object-contain"
                    muted
                    preload="metadata"
                    playsInline
                    controls={showVideoControls}
                    onPlaying={() => setIsPreviewPlaying(true)}
                    onPause={() => setIsPreviewPlaying(false)}
                    onEnded={() => setIsPreviewPlaying(false)}
                    onError={() => setVideoLoadFailed(true)}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-black">
                    <Play className="h-6 w-6 text-white fill-white/80" />
                  </div>
                )}

                {!isPreviewPlaying && videoObjectUrl && !videoLoadFailed && (
                  <button
                    type="button"
                    aria-label="Play video"
                    onClick={handlePlayPreview}
                    className="absolute inset-0 flex items-center justify-center bg-black/10"
                  >
                    <span className="rounded-full bg-white/90 p-2 shadow-sm pointer-events-none">
                      <Play className="h-5 w-5 text-black fill-black" />
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}

      <div className="px-3 py-2.5 flex flex-col flex-1 min-w-0">
        {/* Labels above title (Trello-style) so the title can use full card width */}
        {hasLabels && (
          <div className="flex items-center gap-1 flex-wrap mb-1.5">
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

        {/* Status + title column: title uses full width (no avatars beside it); footer row for meta + members */}
        <div className="flex items-start gap-2 min-w-0">
          <div className="relative shrink-0 mt-[3px]" data-sortable-no-drag>
            {stages.length > 0 && onStatusChange ? (
              <DropdownMenu modal>
                <SimpleTooltip content="Change status" side="top">
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className={`rounded-full hover:bg-blue-50 p-0.5 -m-0.5 transition-colors group/status ${checklistComplete ? 'text-blue-500' : 'text-gray-300 hover:text-blue-500'
                        }`}
                    >
                      <Circle className="h-[14px] w-[14px] stroke-[2] group-hover/status:hidden" />
                      <Check className="h-[14px] w-[14px] stroke-[2.5] hidden group-hover/status:block" />
                    </button>
                  </DropdownMenuTrigger>
                </SimpleTooltip>
                <DropdownMenuContent
                  align="start"
                  side="bottom"
                  sideOffset={4}
                  className="min-w-[140px]"
                  onCloseAutoFocus={(e) => e.preventDefault()}
                >
                  {stages.map((stage) => (
                    <DropdownMenuItem
                      key={stage.id}
                      disabled={isCardInStage(stage)}
                      className="text-[12px] gap-2"
                      onSelect={() => {
                        if (!isCardInStage(stage)) {
                          suppressCardOpenUntilRef.current = Date.now() + 400;
                          onStatusChange(stage.id, stage.name);
                        }
                      }}
                    >
                      <Circle className={`h-3 w-3 stroke-[2] ${isCardInStage(stage) ? 'text-gray-700' : 'text-gray-300'}`} />
                      <span>{stage.name}</span>
                      {isCardInStage(stage) && (
                        <Check className="h-3 w-3 ml-auto text-gray-500" />
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <SimpleTooltip content="Change status" side="top">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className={`rounded-full hover:bg-blue-50 p-0.5 -m-0.5 transition-colors group/status ${checklistComplete ? 'text-blue-500' : 'text-gray-300 hover:text-blue-500'
                    }`}
                >
                  <Circle className="h-[14px] w-[14px] stroke-[2] group-hover/status:hidden" />
                  <Check className="h-[14px] w-[14px] stroke-[2.5] hidden group-hover/status:block" />
                </button>
              </SimpleTooltip>
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <div className="flex items-start gap-0.5 min-w-0">
              <h4 className="text-[13px] font-medium text-gray-800 leading-snug min-w-0 flex-1 line-clamp-3 break-words">
                {video.title}
              </h4>
              <button
                type="button"
                data-sortable-no-drag
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  setContextMenu({ x: rect.right - 180, y: rect.bottom + 4 });
                  setShowMoveSubmenu(false);
                }}
                className="shrink-0 p-1 -mr-1 rounded-md text-gray-300 hover:text-gray-500 hover:bg-gray-100 transition-colors opacity-0 group-hover/card:opacity-100 self-start mt-0.5"
              >
                <MoreHorizontal className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </div>

            {(hasFooterMeta || hasAssigneeFooter) && (
              <div
                className={
                  hasFooterMeta && hasAssigneeFooter
                    ? "flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0"
                    : `flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 ${hasAssigneeFooter ? "justify-end" : ""}`
                }
              >
                {hasFooterMeta && (
                <div className="flex items-center gap-3 min-w-0 text-[11px] text-gray-400">
                  {video.due_date && (
                    <span className={`flex items-center gap-1 shrink-0 ${new Date(video.due_date) < new Date() ? "text-red-500" : ""}`}>
                      <Calendar className="h-3 w-3" />
                      <span>{format(new Date(video.due_date), "MMM d")}</span>
                    </span>
                  )}

                  {checklistStats.total > 0 && (
                    <span className={`flex items-center gap-1 shrink-0 ${checklistComplete ? "text-blue-500" : ""}`}>
                      <Check className="h-3 w-3" strokeWidth={2} />
                      <span>
                        {checklistStats.completed}/{checklistStats.total}
                      </span>
                    </span>
                  )}

                  {video.comment_count && video.comment_count > 0 ? (
                    <span className="flex items-center gap-1 shrink-0">
                      <svg className="h-3 w-3" viewBox="0 0 16 16" fill="currentColor">
                        <path d="M2.5 3A1.5 1.5 0 0 0 1 4.5v5A1.5 1.5 0 0 0 2.5 11H4v2.5l3.5-2.5h4A1.5 1.5 0 0 0 13 9.5v-5A1.5 1.5 0 0 0 11.5 3h-9z" />
                      </svg>
                      <span>{video.comment_count}</span>
                    </span>
                  ) : null}

                  {video.attachments && video.attachments.length > 0 && (
                    <span className="flex items-center gap-1 shrink-0">
                      <Paperclip className="h-3 w-3" />
                      <span>{video.attachments.length}</span>
                    </span>
                  )}
                </div>
                )}

                {hasAssigneeFooter && (
                  <div className="flex -space-x-1.5 shrink-0">
                    {(video.assignees ?? []).slice(0, 3).map((assignee) => {
                      const u = assignee.user;
                      const name = (u?.full_name || u?.email || "").trim();
                      const initials =
                        name.length >= 2
                          ? name.slice(0, 2).toUpperCase()
                          : name.length === 1
                            ? name[0].toUpperCase()
                            : "?";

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
                    {(video.assignees ?? []).length > 3 && (
                      <div
                        className="rounded-full bg-gray-100 flex items-center justify-center border-[1.5px] border-white"
                        style={{ width: 22, height: 22 }}
                      >
                        <span className="text-[8px] font-medium text-gray-500">+{(video.assignees ?? []).length - 3}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right-click context menu */}
      {contextMenu && typeof document !== "undefined" && createPortal(
        <div
          ref={contextMenuRef}
          className="fixed z-[200] min-w-[180px] bg-white border border-gray-200 rounded-xl shadow-xl py-1 animate-in fade-in-0 zoom-in-95 duration-100"
          style={{
            left: contextMenu.x,
            top: contextMenu.y,
          }}
        >
          {/* Open */}
          <button
            className="w-full px-3 py-2 text-left text-[13px] text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              setContextMenu(null);
              onClick();
            }}
          >
            <ExternalLink className="h-3.5 w-3.5 text-gray-400" />
            Open card
          </button>

          {/* Move to — submenu */}
          {stages.length > 0 && onStatusChange && (
            <div
              className="relative"
              onMouseEnter={() => setShowMoveSubmenu(true)}
              onMouseLeave={() => setShowMoveSubmenu(false)}
            >
              <button
                className="w-full px-3 py-2 text-left text-[13px] text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors"
              >
                <ArrowRight className="h-3.5 w-3.5 text-gray-400" />
                Move to
                <ArrowRight className="h-3 w-3 text-gray-300 ml-auto" />
              </button>
              {showMoveSubmenu && (
                <div className="absolute left-full top-0 ml-1 min-w-[150px] bg-white border border-gray-200 rounded-xl shadow-xl py-1">
                  {stages.map((stage) => (
                    <button
                      key={stage.id}
                      className={`w-full px-3 py-2 text-left text-[13px] flex items-center gap-2.5 transition-colors ${isCardInStage(stage)
                          ? "text-gray-400 cursor-default"
                          : "text-gray-700 hover:bg-gray-50"
                        }`}
                      disabled={isCardInStage(stage)}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isCardInStage(stage)) {
                          suppressCardOpenUntilRef.current = Date.now() + 400;
                          onStatusChange(stage.id, stage.name);
                          setContextMenu(null);
                        }
                      }}
                    >
                      <Circle className={`h-3 w-3 stroke-[2] ${isCardInStage(stage) ? "text-blue-500" : "text-gray-300"}`} />
                      {stage.name}
                      {isCardInStage(stage) && (
                        <Check className="h-3 w-3 ml-auto text-blue-500" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Complete */}
          {onComplete && (
            <button
              className="w-full px-3 py-2 text-left text-[13px] text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                setContextMenu(null);
                onComplete();
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-gray-400" />
              Mark as complete
            </button>
          )}

          {/* Separator */}
          {onDelete && <div className="my-1 border-t border-gray-100" />}

          {/* Delete */}
          {onDelete && (
            <button
              className="w-full px-3 py-2 text-left text-[13px] text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                setContextMenu(null);
                onDelete();
              }}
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
});

interface SortableVideoCardProps {
  video: Video;
  onClick: () => void;
  stages?: Stage[];
  onStatusChange?: StatusChangeHandler;
  onComplete?: () => void;
  onDelete?: () => void;
  projectId?: string;
}

export function SortableVideoCard({ video, onClick, stages, onStatusChange, onComplete, onDelete, projectId }: SortableVideoCardProps) {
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

  const mergedListeners = useMemo(() => {
    if (!listeners) return undefined;
    const original = (listeners as { onPointerDown?: (e: React.PointerEvent) => void })
      .onPointerDown;
    if (!original) return listeners;
    return {
      ...listeners,
      onPointerDown: (e: React.PointerEvent) => {
        if (
          (e.target as HTMLElement | null)?.closest?.("[data-sortable-no-drag]")
        ) {
          return;
        }
        original(e);
      },
    };
  }, [listeners]);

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
      onDelete={onDelete}
      projectId={projectId}
      innerRef={setRefs}
      style={style}
      attributes={attributes}
      listeners={mergedListeners}
    />
  );
}