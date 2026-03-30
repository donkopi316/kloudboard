"use client";

import { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import {
  X,
  Eye,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  FileCode,
  File,
  Upload,
  Loader2,
} from "lucide-react";
import { VideoAttachment } from "@/lib/types/video.types";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { UploadModal } from "@/components/drive/upload-modal";
import { getAttachmentImageUrl, setAttachmentImageUrl } from "@/lib/attachment-image-cache";
import { inferMimeTypeFromFileName } from "@/lib/utils/file-types";
import type { DriveFile } from "@/lib/types/drive.types";
import { DismissableLayerBranch } from "@radix-ui/react-dismissable-layer";
import { FocusScope } from "@radix-ui/react-focus-scope";
import { ReviewViewer } from "@/components/drive/review-viewer";

interface VideoAttachmentsTabProps {
  projectId: string;
  videoId: string;
  videoTitle?: string;
  boardName?: string;
  initialAttachments?: VideoAttachment[];
  previewMode?: boolean;
  onChange?: (detail?: { kind: "attachment_added"; fileName: string }) => void;
}

function getFileExtension(url: string): string {
  const match = url.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
  return match ? match[1].toLowerCase() : "";
}

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico"];
const VIDEO_EXTENSIONS = ["mp4", "webm", "mov", "avi", "mkv", "flv", "wmv"];

function getExtensionFromName(name: string): string {
  const match = (name || "").match(/\.([a-zA-Z0-9]+)$/);
  return match ? match[1].toLowerCase() : "";
}

function isImageFileName(fileName: string): boolean {
  return IMAGE_EXTENSIONS.includes(getExtensionFromName(fileName));
}

function isVideoFileName(fileName: string): boolean {
  return VIDEO_EXTENSIONS.includes(getExtensionFromName(fileName));
}

function isImageUrl(url: string): boolean {
  const ext = getFileExtension(url);
  return (
    IMAGE_EXTENSIONS.includes(ext) ||
    url.includes("image") ||
    url.includes("imgur") ||
    url.includes("cloudinary")
  );
}

function isVideoUrl(url: string): boolean {
  const ext = getFileExtension(url);
  return ["mp4", "webm", "mov", "avi", "mkv", "flv", "wmv"].includes(ext);
}

function isAudioUrl(url: string): boolean {
  const ext = getFileExtension(url);
  return ["mp3", "wav", "ogg", "m4a", "flac", "aac", "wma"].includes(ext);
}

function isPdfUrl(url: string): boolean {
  return getFileExtension(url) === "pdf";
}

function isArchiveUrl(url: string): boolean {
  const ext = getFileExtension(url);
  return ["zip", "rar", "7z", "tar", "gz"].includes(ext);
}

function isCodeUrl(url: string): boolean {
  const ext = getFileExtension(url);
  return ["js", "ts", "tsx", "jsx", "py", "rb", "java", "cpp", "c", "h", "css", "html", "json", "xml", "yaml", "yml"].includes(ext);
}

function isTextUrl(url: string): boolean {
  const ext = getFileExtension(url);
  return ["txt", "md", "rtf", "doc", "docx"].includes(ext);
}

function mimeTypeForReview(fileName: string, fileType: string | null | undefined): string | undefined {
  const t = (fileType || "").trim();
  if (t && t !== "application/octet-stream") return t;
  return inferMimeTypeFromFileName(fileName) || t || undefined;
}

function getFileType(url: string, fileType?: string, fileName?: string): "image" | "video" | "audio" | "pdf" | "archive" | "code" | "text" | "other" {
  if (fileType === "image" || (typeof fileType === "string" && fileType.startsWith("image/")) || isImageUrl(url) || (fileName && isImageFileName(fileName))) return "image";
  if (
    fileType === "video" ||
    (typeof fileType === "string" && fileType.startsWith("video/")) ||
    isVideoUrl(url) ||
    (fileName && isVideoFileName(fileName))
  ) return "video";
  if (isAudioUrl(url)) return "audio";
  if (isPdfUrl(url)) return "pdf";
  if (isArchiveUrl(url)) return "archive";
  if (isCodeUrl(url)) return "code";
  if (isTextUrl(url)) return "text";
  return "other";
}

function getFileIcon(type: string) {
  switch (type) {
    case "image": return FileImage;
    case "video": return FileVideo;
    case "audio": return FileAudio;
    case "pdf": return FileText;
    case "archive": return FileArchive;
    case "code": return FileCode;
    case "text": return FileText;
    default: return File;
  }
}

function getFileColor(): string {
  return "text-gray-500 bg-gray-100";
}

function getFileLabel(type: string): string {
  switch (type) {
    case "image": return "Image";
    case "video": return "Video";
    case "audio": return "Audio";
    case "pdf": return "PDF";
    case "archive": return "Archive";
    case "code": return "Code";
    case "text": return "Document";
    default: return "File";
  }
}

function AttachmentCard({
  attachment,
  projectId,
  videoId,
  onDelete,
  onReview,
  previewMode,
}: {
  attachment: VideoAttachment;
  projectId: string;
  videoId: string;
  onDelete: () => void;
  onReview: () => void;
  previewMode?: boolean;
}) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [videoError, setVideoError] = useState(false);
  const [videoMetadataReady, setVideoMetadataReady] = useState(false);
  const fileName = attachment.name || (attachment.file_url ? attachment.file_url.split("/").pop() : "") || "file";
  const fileType = getFileType(attachment.file_url || "", attachment.file_type, fileName);
  const isImage = fileType === "image";
  const isVideo = fileType === "video";
  const Icon = getFileIcon(fileType);
  const colorClass = getFileColor();
  const label = getFileLabel(fileType);

  // Fetch image via backend proxy; also try for "other" type (may be image with missing metadata)
  const tryAsImage = isImage || fileType === "other";
  const videoSrc =
    projectId && videoId && attachment.id
      ? `/api/projects/${projectId}/videos/${videoId}/attachments/${attachment.id}/file`
      : null;

  useEffect(() => {
    if (!tryAsImage || !attachment.id || !projectId || !videoId) return;
    // Check cache first
    const cached = getAttachmentImageUrl(projectId, videoId, attachment.id);
    if (cached) {
      setImageSrc(cached);
      setImageError(false);
      return;
    }
    // Start loading
    setImageError(false);
    let cancelled = false;
    const url = `/api/projects/${projectId}/videos/${videoId}/attachments/${attachment.id}/image`;
    apiFetch(url, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch');
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const objectUrl = URL.createObjectURL(blob);
        setAttachmentImageUrl(projectId, videoId, attachment.id, objectUrl);
        setImageSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setImageError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attachment.id, projectId, videoId, tryAsImage]);

  useEffect(() => {
    setVideoError(false);
    setVideoMetadataReady(false);
  }, [attachment.id]);

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = () => {
    onDelete();
    setShowDeleteConfirm(false);
  };

  const handleReviewClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onReview();
  };

  return (
    <>
      <div className="relative group rounded-xl overflow-hidden border border-gray-200 bg-white hover:border-gray-300 transition-all">
        {/* Action buttons - top right */}
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
          <SimpleTooltip content="Review" side="bottom">
            <button
              onClick={handleReviewClick}
              className="p-1.5 bg-white hover:bg-gray-100 rounded-md shadow-md transition-colors"
            >
              <Eye className="h-3.5 w-3.5 text-gray-600" />
            </button>
          </SimpleTooltip>
          <SimpleTooltip content="Delete" side="bottom">
            <button
              onClick={handleDeleteClick}
              className={`p-1.5 bg-white rounded-md shadow-md transition-colors ${previewMode ? "opacity-50" : "hover:bg-red-50"
                }`}
              disabled={previewMode}
            >
              <X className={`h-3.5 w-3.5 ${previewMode ? "text-gray-400" : "text-gray-500 hover:text-red-500"}`} />
            </button>
          </SimpleTooltip>
        </div>

        {/* Preview area */}
        <div className="h-28 flex items-center justify-center cursor-pointer relative overflow-hidden bg-gray-50">
          {tryAsImage && imageSrc && !imageError ? (
            <img
              src={imageSrc}
              alt={fileName}
              className="w-full h-full object-cover"
              onError={() => setImageError(true)}
            />
          ) : tryAsImage && !imageError && !imageSrc ? (
            <div className="w-14 h-14 rounded-xl flex items-center justify-center bg-gray-100">
              <Loader2 className="h-7 w-7 text-gray-400 animate-spin" />
            </div>
          ) : isVideo && videoSrc && !videoError ? (
            <div className="relative w-full h-full min-h-[7rem]">
              <video
                src={videoSrc}
                className="w-full h-full object-cover"
                muted
                preload="metadata"
                playsInline
                onLoadedMetadata={() => setVideoMetadataReady(true)}
                onError={() => setVideoError(true)}
              />
              {!videoMetadataReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-50">
                  <Loader2 className="h-7 w-7 text-gray-400 animate-spin" />
                </div>
              )}
            </div>
          ) : isVideo ? (
            <div className="w-14 h-14 rounded-xl flex items-center justify-center bg-gray-100">
              <Icon className="h-7 w-7 text-gray-400" />
            </div>
          ) : (
            <div className={`w-14 h-14 rounded-xl flex items-center justify-center ${colorClass}`}>
              <Icon className="h-7 w-7" />
            </div>
          )}
        </div>

        {/* File info */}
        <div className="p-3 border-t border-gray-100">
          <p className="text-[12px] font-medium text-gray-800 truncate mb-1" title={fileName}>
            {fileName}
          </p>
          <div className="flex items-center justify-between">
            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${colorClass}`}>
              <Icon className="h-2.5 w-2.5" />
              {label}
            </span>
            <button
              onClick={handleReviewClick}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 transition-colors"
            >
              <Eye className="h-2.5 w-2.5" />
              Review
            </button>
          </div>
        </div>
      </div>

      {/* AlertDialog portals above parent card Dialog (z-210); inline z-50 overlay sat behind the card */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent className="max-w-sm rounded-xl border-gray-200 p-5 shadow-xl sm:max-w-sm">
          <AlertDialogHeader className="space-y-2 text-left">
            <AlertDialogTitle className="text-[15px] font-semibold text-gray-900">
              Delete attachment?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[13px] text-gray-500">
              Are you sure you want to delete{" "}
              <span className="font-medium text-gray-700">{fileName}</span>? This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex gap-2 justify-end pt-2">
            <AlertDialogCancel className="mt-0 border-0 shadow-none text-[13px]">
              Cancel
            </AlertDialogCancel>
            <Button
              size="sm"
              className="bg-red-600 text-white hover:bg-red-700 text-[13px]"
              onClick={handleConfirmDelete}
            >
              Delete
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function VideoAttachmentsTab({
  projectId,
  videoId,
  videoTitle,
  initialAttachments,
  previewMode = false,
  onChange,
}: VideoAttachmentsTabProps) {
  const [attachments, setAttachments] = useState<VideoAttachment[]>(initialAttachments || []);
  const [loading, setLoading] = useState(!initialAttachments && !previewMode);
  const [dragOver, setDragOver] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [seedFiles, setSeedFiles] = useState<File[]>([]);
  const [driveFolders, setDriveFolders] = useState<DriveFile[]>([]);
  const [reviewFile, setReviewFile] = useState<{ id: string; name: string; type: "file"; mime_type?: string; url: string } | null>(null);
  const reviewPortalLayerRef = useRef<HTMLDivElement | null>(null);
  const { toast } = useToast();

  // Dialog hideOthers() may tag this portal root after mount; clear so the review UI stays interactive.
  useLayoutEffect(() => {
    if (!reviewFile) return;
    const strip = () => {
      const root = reviewPortalLayerRef.current;
      if (!root) return;
      let el: HTMLElement | null = root;
      while (el && el !== document.body) {
        if (el.hasAttribute("data-aria-hidden")) {
          el.removeAttribute("aria-hidden");
          el.removeAttribute("data-aria-hidden");
        }
        el = el.parentElement;
      }
    };
    strip();
    const t = window.setTimeout(strip, 0);
    const r = requestAnimationFrame(strip);
    return () => {
      window.clearTimeout(t);
      cancelAnimationFrame(r);
    };
  }, [reviewFile]);

  const fetchAttachments = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent === true;
    try {
      if (!silent) setLoading(true);
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/attachments`,
        { credentials: "include" },
      );
      if (response.ok) {
        const data = await response.json();
        const list = Array.isArray(data?.attachments) ? data.attachments : Array.isArray(data) ? data : [];
        setAttachments(list);
      } else if (!silent) {
        toast({
          title: "Error",
          description: "Failed to load attachments",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error fetching attachments:", error);
      if (!silent) {
        toast({
          title: "Error",
          description: "Failed to load attachments",
          variant: "destructive",
        });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [projectId, videoId, toast]);

  const fetchDriveFoldersForModal = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/projects/${projectId}/drive/files`);
      if (!res.ok) {
        setDriveFolders([]);
        return;
      }
      const data = await res.json();
      const mapped: DriveFile[] = (data.files || []).map((file: Record<string, unknown>) => ({
        ...file,
        mimeType: file.mime_type,
        modifiedAt: file.updated_at ? new Date(String(file.updated_at)) : undefined,
        modifiedBy: "You",
        owner: "You",
      })) as DriveFile[];
      setDriveFolders(mapped);
    } catch {
      setDriveFolders([]);
    }
  }, [projectId]);

  // Hydrate list only when the card context changes. Do not depend on `initialAttachments`:
  // after upload, `fileUploadCompleted` refetches here, but the parent can re-render with a new
  // `video.attachments` array reference that is still stale — that would overwrite the fresh list.
  useEffect(() => {
    if (previewMode) return;
    if (!projectId || !videoId) return;

    if (initialAttachments != null) {
      setAttachments(initialAttachments);
      setLoading(false);
    } else {
      void fetchAttachments();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional; see comment above
  }, [projectId, videoId, previewMode, fetchAttachments]);

  useEffect(() => {
    if (!uploadModalOpen || previewMode) return;
    void fetchDriveFoldersForModal();
  }, [uploadModalOpen, previewMode, fetchDriveFoldersForModal]);

  useEffect(() => {
    if (previewMode || typeof window === "undefined") return;
    const handler = (event: Event) => {
      const custom = event as CustomEvent<{
        projectId?: string;
        videoId?: string;
        fileName?: string;
        attachment?: {
          id: string;
          name?: string;
          file_url?: string | null;
          file_type?: string | null;
          is_cover?: boolean;
        };
      }>;
      const d = custom.detail;
      const sameProject =
        String(d?.projectId ?? "") === String(projectId ?? "");
      const sameVideo =
        String(d?.videoId ?? "") === String(videoId ?? "");
      if (sameProject && sameVideo) {
        const att = d.attachment;
        if (att?.id) {
          setAttachments((prev) => {
            if (prev.some((a) => a.id === att.id)) return prev;
            const name =
              att.name ||
              (typeof d.fileName === "string" && d.fileName.trim()
                ? d.fileName.trim()
                : "file");
            return [
              ...prev,
              {
                id: att.id,
                video_id: videoId,
                uploaded_by: "",
                name,
                file_url: att.file_url ?? "",
                file_type: att.file_type ?? undefined,
                is_cover: Boolean(att.is_cover),
                created_at: new Date().toISOString(),
              },
            ];
          });
          setLoading(false);
        }
        void fetchAttachments({ silent: true });
        const fileName =
          typeof d.fileName === "string" && d.fileName.trim()
            ? d.fileName.trim()
            : "";
        onChange?.(
          fileName
            ? { kind: "attachment_added" as const, fileName }
            : undefined,
        );
      }
    };
    window.addEventListener("fileUploadCompleted", handler as EventListener);
    return () => window.removeEventListener("fileUploadCompleted", handler as EventListener);
  }, [projectId, videoId, previewMode, fetchAttachments, onChange]);

  const openAttachmentUpload = useCallback(
    (files?: File[]) => {
      if (previewMode) return;
      setSeedFiles(files?.length ? Array.from(files) : []);
      setUploadModalOpen(true);
    },
    [previewMode],
  );

  const handleDelete = async (attachmentId: string) => {
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/attachments/${attachmentId}`,
        { method: "DELETE", credentials: "include" },
      );
      if (response.ok) {
        setAttachments(attachments.filter((a) => a.id !== attachmentId));
        onChange?.();
        toast({
          title: "Success",
          description: "Attachment deleted",
        });
      } else {
        toast({
          title: "Error",
          description: "Failed to delete attachment",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error deleting attachment:", error);
      toast({
        title: "Error",
        description: "Failed to delete attachment",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-36 bg-gray-100 rounded-xl animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <>
      <UploadModal
        open={uploadModalOpen}
        onOpenChange={(o) => {
          if (!o) setSeedFiles([]);
          setUploadModalOpen(o);
        }}
        projectId={projectId}
        folders={driveFolders}
        videoId={videoId}
        initialFiles={seedFiles}
        onStorageLimitHit={() =>
          toast({
            title: "Storage limit reached",
            description: "Free up space or upgrade your plan to upload more.",
            variant: "destructive",
          })
        }
      />

      {attachments.length > 0 && !previewMode && (
        <div className="mb-3">
          <span className="text-xs text-gray-500">
            {attachments.length} attachment{attachments.length !== 1 ? "s" : ""}
          </span>
        </div>
      )}

      {attachments.length === 0 ? (
        !previewMode ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setDragOver(false);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(false);
              const list = e.dataTransfer.files;
              if (list?.length) openAttachmentUpload(Array.from(list));
            }}
          >
            <button
              type="button"
              onClick={() => openAttachmentUpload()}
              className={`w-full py-8 border-2 border-dashed rounded-xl transition-all flex flex-col items-center gap-2 group ${dragOver
                ? "border-blue-300 bg-blue-50/60"
                : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                }`}
            >
              <div className="h-10 w-10 rounded-full bg-gray-100 group-hover:bg-gray-200 flex items-center justify-center transition-colors">
                <Upload className="h-5 w-5 text-gray-400" />
              </div>
              <span className="text-[13px] text-gray-500">
                Drop files here or click to add attachments
              </span>
              <span className="text-[11px] text-gray-400">
                Same flow as Drive — choose folder, then upload
              </span>
            </button>
          </div>
        ) : (
          <p className="text-[13px] text-gray-400 py-4 text-center">No attachments</p>
        )
      ) : (
        <div className="space-y-3">
          {/* Attachments grid */}
          <div className="grid grid-cols-3 gap-3">
            {attachments.map((attachment) => (
              <AttachmentCard
                key={attachment.id}
                attachment={attachment}
                projectId={projectId}
                videoId={videoId}
                onDelete={() => handleDelete(attachment.id)}
                onReview={() => {
                  const name = attachment.name || "file";
                  setReviewFile({
                    id: attachment.id,
                    name,
                    type: "file",
                    mime_type: mimeTypeForReview(name, attachment.file_type),
                    url: `/api/projects/${projectId}/videos/${videoId}/attachments/${attachment.id}/file`,
                  });
                }}
                previewMode={previewMode}
              />
            ))}

            {!previewMode && (
              <div
                className="h-full min-h-[156px]"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOver(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOver(false);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOver(false);
                  const list = e.dataTransfer.files;
                  if (list?.length) openAttachmentUpload(Array.from(list));
                }}
              >
                <button
                  type="button"
                  onClick={() => openAttachmentUpload()}
                  className={`h-full min-h-[156px] w-full border-2 border-dashed rounded-xl transition-all flex flex-col items-center justify-center gap-2 ${dragOver
                    ? "border-blue-300 bg-blue-50/60"
                    : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                    }`}
                >
                  <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                    <Upload className="h-4 w-4 text-gray-400" />
                  </div>
                  <span className="text-[11px] text-gray-400">Add file</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Portal: escape dialog transform so fixed = viewport. pointer-events-auto: modal Dialog sets
          body to pointer-events:none; only DismissableLayers get auto — without this, clicks pass
          through to the card overlay and close the card. DismissableLayerBranch: clicks on the
          viewer are not treated as "outside" the card dialog, so they do not dismiss it.
          FocusScope: pause the video card Dialog's trapped FocusScope as soon as this subtree
          mounts (before ReviewViewer's inner scope), so the comment field can receive focus. */}
      {reviewFile &&
        typeof document !== "undefined" &&
        createPortal(
          <DismissableLayerBranch ref={reviewPortalLayerRef} className="fixed inset-0 z-220 pointer-events-auto">
            <FocusScope asChild>
              <div className="h-full w-full">
                <ReviewViewer
                  key={reviewFile.id}
                  file={reviewFile}
                  projectId={projectId}
                  onClose={() => setReviewFile(null)}
                  videoContext={{ videoId, videoTitle: videoTitle || "" }}
                />
              </div>
            </FocusScope>
          </DismissableLayerBranch>,
          document.body,
        )}

    </>
  );
}
