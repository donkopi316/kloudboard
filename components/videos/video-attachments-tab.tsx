"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { apiFetch, getBackendUrl, getAuthHeaders } from "@/lib/api-client";
import {
  X,
  Image as ImageIcon,
  Eye,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  FileCode,
  File,
  Upload,
  HardDrive,
  Loader2,
} from "lucide-react";
import { VideoAttachment } from "@/lib/types/video.types";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import { getAttachmentImageUrl, setAttachmentImageUrl } from "@/lib/attachment-image-cache";
import { MAX_FILE_SIZE_BYTES, isFileTooLarge } from "@/lib/file-upload";
import dynamic from "next/dynamic";

const ReviewViewer = dynamic(
  () => import("@/components/drive/review-viewer").then((m) => ({ default: m.ReviewViewer })),
  { ssr: false }
);

interface VideoAttachmentsTabProps {
  projectId: string;
  videoId: string;
  videoTitle?: string;
  boardName?: string;
  initialAttachments?: VideoAttachment[];
  previewMode?: boolean;
  onChange?: () => void;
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

function getFileColor(type: string): string {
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
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const fileName = attachment.name || (attachment.file_url ? attachment.file_url.split("/").pop() : "") || "file";
  const fileType = getFileType(attachment.file_url || "", attachment.file_type, fileName);
  const isImage = fileType === "image";
  const isVideo = fileType === "video";
  const Icon = getFileIcon(fileType);
  const colorClass = getFileColor(fileType);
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
    // If user clicks through different attachments, reset error so video can retry.
    setVideoError(false);
    setVideoObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [attachment.id]);

  useEffect(() => {
    if (!isVideo || !videoSrc) return;
    let cancelled = false;
    let localObjectUrl: string | null = null;

    (async () => {
      try {
        const res = await apiFetch(videoSrc, { credentials: "include" });
        if (!res.ok) throw new Error("Failed to fetch video blob");
        const blob = await res.blob();
        if (cancelled) return;
        localObjectUrl = URL.createObjectURL(blob);
        setVideoObjectUrl(localObjectUrl);
        setVideoError(false);
      } catch {
        if (!cancelled) setVideoError(true);
      }
    })();

    return () => {
      cancelled = true;
      if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
    };
  }, [isVideo, videoSrc]);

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
          ) : isVideo && videoSrc && videoObjectUrl && !videoError ? (
            <video
              src={videoObjectUrl}
              className="w-full h-full object-cover"
              muted
              preload="metadata"
              playsInline
              onError={() => setVideoError(true)}
            />
          ) : isVideo && videoSrc && !videoError ? (
            <div className="w-14 h-14 rounded-xl flex items-center justify-center bg-gray-100">
              <Loader2 className="h-7 w-7 text-gray-400 animate-spin" />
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

      {/* Delete confirmation dialog */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setShowDeleteConfirm(false)}
          />
          <div className="relative bg-white rounded-xl shadow-xl p-5 max-w-sm mx-4">
            <h3 className="text-[15px] font-semibold text-gray-900 mb-2">
              Delete attachment?
            </h3>
            <p className="text-[13px] text-gray-500 mb-4">
              Are you sure you want to delete "{fileName}"? This action cannot be undone.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 text-[13px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-[13px] font-medium text-white bg-red-500 hover:bg-red-600 rounded-lg transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function VideoAttachmentsTab({
  projectId,
  videoId,
  videoTitle,
  boardName,
  initialAttachments,
  previewMode = false,
  onChange,
}: VideoAttachmentsTabProps) {
  const [attachments, setAttachments] = useState<VideoAttachment[]>(initialAttachments || []);
  const [loading, setLoading] = useState(!initialAttachments && !previewMode);
  const [uploading, setUploading] = useState(false);
  const [showDriveSync, setShowDriveSync] = useState(false);
  const [selectedForSync, setSelectedForSync] = useState<VideoAttachment | null>(null);
  const [driveFolderId, setDriveFolderId] = useState<string | null>(null);
  const [reviewFile, setReviewFile] = useState<{ id: string; name: string; type: "file"; mime_type?: string; url: string } | null>(null);
  const folderIdCacheRef = useRef<Record<string, string>>({});
  const { toast } = useToast();

  useEffect(() => {
    if (!previewMode && !initialAttachments) {
      fetchAttachments();
    } else if (initialAttachments) {
      setAttachments(initialAttachments);
      setLoading(false);
    }
  }, [projectId, videoId, previewMode, initialAttachments]);

  // Auto-create folder structure: {boardName}/{cardTitle}/ in Drive
  const ensureAutoFolder = useCallback(async (boardName: string, cardTitle: string): Promise<string | null> => {
    const cacheKey = `${boardName}/${cardTitle}`;
    if (folderIdCacheRef.current[cacheKey]) return folderIdCacheRef.current[cacheKey];

    try {
      // Fetch existing folders
      const foldersRes = await apiFetch(`/api/projects/${projectId}/drive/folders`);
      if (!foldersRes.ok) return null;
      const { folders: allFolders } = await foldersRes.json();
      const folderList: { id: string; name: string; parent_id: string | null }[] = allFolders || [];

      // Find or create board folder (root level)
      let boardFolder = folderList.find((f) => f.name === boardName && !f.parent_id);
      if (!boardFolder) {
        const authHeaders = await getAuthHeaders();
        const res = await fetch(`${getBackendUrl()}/api/projects/${projectId}/drive/files`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders },
          body: JSON.stringify({ name: boardName, parentId: null }),
        });
        if (res.ok) {
          const data = await res.json();
          boardFolder = { id: data.id || data.file?.id, name: boardName, parent_id: null };
        }
      }
      if (!boardFolder?.id) return null;

      // Find or create card folder (inside board folder)
      let cardFolder = folderList.find((f) => f.name === cardTitle && f.parent_id === boardFolder!.id);
      if (!cardFolder) {
        const authHeaders = await getAuthHeaders();
        const res = await fetch(`${getBackendUrl()}/api/projects/${projectId}/drive/files`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders },
          body: JSON.stringify({ name: cardTitle, parentId: boardFolder.id }),
        });
        if (res.ok) {
          const data = await res.json();
          cardFolder = { id: data.id || data.file?.id, name: cardTitle, parent_id: boardFolder.id };
        }
      }
      if (!cardFolder?.id) return null;

      folderIdCacheRef.current[cacheKey] = cardFolder.id;
      return cardFolder.id;
    } catch (error) {
      console.error("Failed to ensure auto-folder:", error);
      return null;
    }
  }, [projectId]);

  const fetchAttachments = async () => {
    try {
      setLoading(true);
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/attachments`,
        { credentials: "include" },
      );
      if (response.ok) {
        const data = await response.json();
        const list = Array.isArray(data?.attachments) ? data.attachments : Array.isArray(data) ? data : [];
        setAttachments(list);
      } else {
        toast({
          title: "Error",
          description: "Failed to load attachments",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error fetching attachments:", error);
      toast({
        title: "Error",
        description: "Failed to load attachments",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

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

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (isFileTooLarge(file, MAX_FILE_SIZE_BYTES)) {
      toast({
        title: "File too large",
        description: `Maximum file size is ${Math.floor(MAX_FILE_SIZE_BYTES / (1024 * 1024))}MB`,
        variant: "destructive",
      });
      event.target.value = "";
      return;
    }

    event.target.value = "";

    try {
      setUploading(true);

      // 1. Upload as card attachment
      const formData = new FormData();
      formData.append("file", file);

      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/attachments`,
        { method: "POST", body: formData, credentials: "include" },
      );

      if (!response.ok) {
        let description = "Failed to upload attachment";
        try {
          const contentType = response.headers.get("content-type") ?? "";
          if (contentType.includes("application/json")) {
            const data = await response.json();
            const msg = data?.message ?? data?.error;
            if (msg && typeof msg === "string") description = msg;
          }
        } catch {
          // ignore
        }
        toast({ title: "Error", description, variant: "destructive" });
        return;
      }

      const newAttachment = await response.json();
      setAttachments((prev) => [...prev, newAttachment]);
      onChange?.();

      // 2. Copy to Drive — auto-create folder structure if board context available
      let targetFolderId: string | null = null;
      if (boardName && videoTitle) {
        targetFolderId = await ensureAutoFolder(boardName, videoTitle);
      }

      try {
        await fetch(
          `/api/projects/${projectId}/drive/copy-from-url`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sourceUrl: newAttachment.file_url,
              fileName: file.name,
              parentId: targetFolderId,
            }),
          }
        );
      } catch (error) {
        console.error("Failed to copy attachment to Drive:", error);
      }

      const folderPath = boardName && videoTitle && targetFolderId
        ? `Saved to Drive > ${boardName} > ${videoTitle}`
        : "Saved to Drive > All Uploads";
      toast({ title: "Uploaded", description: folderPath });
    } catch (error) {
      console.error("Error uploading attachment:", error);
      toast({ title: "Error", description: "Failed to upload attachment", variant: "destructive" });
    } finally {
      setUploading(false);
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
      <input
        id="attachment-upload"
        type="file"
        className="hidden"
        onChange={handleFileUpload}
        accept="image/*,video/*,.pdf,.doc,.docx,.txt,.zip,.rar"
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
          <button
            disabled={uploading}
            onClick={() => document.getElementById("attachment-upload")?.click()}
            className="w-full py-8 border-2 border-dashed border-gray-200 rounded-xl hover:border-gray-300 hover:bg-gray-50 transition-all flex flex-col items-center gap-2 group"
          >
            <div className="h-10 w-10 rounded-full bg-gray-100 group-hover:bg-gray-200 flex items-center justify-center transition-colors">
              <Upload className="h-5 w-5 text-gray-400" />
            </div>
            <span className="text-[13px] text-gray-500">
              {uploading ? "Uploading..." : "Drop files here or click to upload"}
            </span>
            <span className="text-[11px] text-gray-400">
              Images, videos, PDFs, documents, and more
            </span>
          </button>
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
                onReview={() => setReviewFile({
                  id: attachment.id,
                  name: attachment.name || "file",
                  type: "file",
                  mime_type: attachment.file_type,
                  url: `/api/projects/${projectId}/videos/${videoId}/attachments/${attachment.id}/file`,
                })}
                previewMode={previewMode}
              />
            ))}

            {/* Add more card */}
            {!previewMode && (
              <button
                disabled={uploading}
                onClick={() => document.getElementById("attachment-upload")?.click()}
                className="h-full min-h-[156px] border-2 border-dashed border-gray-200 rounded-xl hover:border-gray-300 hover:bg-gray-50 transition-all flex flex-col items-center justify-center gap-2"
              >
                <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                  <Upload className="h-4 w-4 text-gray-400" />
                </div>
                <span className="text-[11px] text-gray-400">
                  {uploading ? "Uploading..." : "Add file"}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Review Viewer Overlay */}
      {reviewFile && (
        <ReviewViewer
          file={reviewFile}
          projectId={projectId}
          onClose={() => setReviewFile(null)}
          videoContext={{ videoId, videoTitle: videoTitle || "" }}
        />
      )}

      {/* Save to Drive Modal for syncing all attachments */}
      {showDriveSync && selectedForSync && (
        <SaveToDriveModal
          open={showDriveSync}
          onOpenChange={setShowDriveSync}
          projectId={projectId}
          file={{
            name: `${videoTitle || "Video"} Attachments`,
            url: selectedForSync.file_url,
          }}
          onSaved={async (folderId) => {
            setDriveFolderId(folderId);
            // Sync all attachments to the selected folder
            try {
              for (const attachment of attachments) {
                await fetch(
                  `/api/projects/${projectId}/drive/copy-from-url`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      sourceUrl: attachment.file_url,
                      fileName: attachment.name,
                      parentId: folderId,
                    }),
                  }
                );
              }
              toast({
                title: "Synced to Drive",
                description: `${attachments.length} attachment${attachments.length !== 1 ? "s" : ""} synced to Drive`,
              });
            } catch (error) {
              toast({
                title: "Sync partially failed",
                description: "Some files may not have been synced",
                variant: "destructive",
              });
            }
          }}
        />
      )}
    </>
  );
}
