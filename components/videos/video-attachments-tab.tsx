"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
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
  FolderOpen,
  Folder,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { VideoAttachment } from "@/lib/types/video.types";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import { getAttachmentImageUrl, setAttachmentImageUrl } from "@/lib/attachment-image-cache";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { MAX_FILE_SIZE_BYTES, isFileTooLarge } from "@/lib/file-upload";
import { useUploadContextSafe } from "@/contexts/upload-context";

interface VideoAttachmentsTabProps {
  projectId: string;
  videoId: string;
  videoTitle?: string;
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
  previewMode,
}: {
  attachment: VideoAttachment;
  projectId: string;
  videoId: string;
  onDelete: () => void;
  previewMode?: boolean;
}) {
  const router = useRouter();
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
    // Files are automatically uploaded to drive's "All Uploads" section
    // Navigate directly to drive with the file id for review
    const driveFileId = (attachment as any).drive_file_id || attachment.id;
    router.push(`/drive?review=${driveFileId}`);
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
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${colorClass}`}>
            <Icon className="h-2.5 w-2.5" />
            {label}
          </span>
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
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [folders, setFolders] = useState<{ id: string; name: string; parent_id: string | null }[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const { toast } = useToast();
  const uploadContext = useUploadContextSafe();
  const pendingDriveUploadRef = useRef<null | {
    fileName: string;
    fileSize: number;
    lastModified: number;
  }>(null);

  useEffect(() => {
    if (!previewMode && !initialAttachments) {
      fetchAttachments();
    } else if (initialAttachments) {
      setAttachments(initialAttachments);
      setLoading(false);
    }
  }, [projectId, videoId, previewMode, initialAttachments]);

  useEffect(() => {
    if (!showFolderPicker) return;
    async function fetchFolders() {
      setLoadingFolders(true);
      try {
        const response = await apiFetch(`/api/projects/${projectId}/drive/folders`);
        if (response.ok) {
          const data = await response.json();
          setFolders(data.folders || []);
        }
      } catch (error) {
        console.error("Error fetching folders:", error);
      } finally {
        setLoadingFolders(false);
      }
    }
    fetchFolders();
  }, [showFolderPicker, projectId]);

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

  useEffect(() => {
    if (!uploadContext) return;
    const handleUploadCompleted = (event: Event) => {
      const detail = (event as CustomEvent).detail as
        | undefined
        | {
            projectId?: string;
            videoId?: string;
            fileName?: string;
            fileSize?: number;
            lastModified?: number;
          };

      if (!detail) return;
      if (detail.projectId !== projectId) return;
      if (detail.videoId !== videoId) return;
      if (!pendingDriveUploadRef.current) return;

      const { fileName, fileSize, lastModified } = pendingDriveUploadRef.current;
      if (
        detail.fileName === fileName &&
        detail.fileSize === fileSize &&
        detail.lastModified === lastModified
      ) {
        pendingDriveUploadRef.current = null;
        setUploading(false);
        fetchAttachments();
        onChange?.();
        toast({ title: "Success", description: "Attachment uploaded" });
      }
    };

    window.addEventListener("fileUploadCompleted", handleUploadCompleted as EventListener);
    return () => {
      window.removeEventListener(
        "fileUploadCompleted",
        handleUploadCompleted as EventListener,
      );
    };
  }, [fetchAttachments, onChange, projectId, toast, uploadContext, videoId]);

  useEffect(() => {
    if (!uploadContext) return;
    if (!pendingDriveUploadRef.current) return;

    const pending = pendingDriveUploadRef.current;
    const matching = uploadContext.uploads.find((u) => {
      if (u.videoId !== videoId) return false;
      return (
        u.file.name === pending.fileName &&
        u.file.size === pending.fileSize &&
        u.file.lastModified === pending.lastModified
      );
    });

    if (matching?.status === "error") {
      pendingDriveUploadRef.current = null;
      setUploading(false);
      toast({
        title: "Error",
        description: matching.error || "Failed to upload attachment",
        variant: "destructive",
      });
    }
  }, [toast, uploadContext?.uploads, videoId]);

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

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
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

    setPendingFile(file);
    setSelectedFolder(null);
    setShowFolderPicker(true);
    event.target.value = "";
  };

  const handleConfirmUpload = async () => {
    if (!pendingFile) return;

    try {
      setUploading(true);

      if (!uploadContext) {
        throw new Error("Upload system not available");
      }

      pendingDriveUploadRef.current = {
        fileName: pendingFile.name,
        fileSize: pendingFile.size,
        lastModified: pendingFile.lastModified,
      };

      // Upload directly to Drive via the shared signed-URL pipeline.
      // `UploadContext` will only mark this upload complete after it creates the
      // corresponding `video_attachments` row via `/attachments/from-drive`.
      uploadContext.addUploads(
        [pendingFile],
        projectId,
        selectedFolder ?? null,
        { videoId },
      );

      toast({
        title: "Upload started",
        description: "Attachment is uploading in the background.",
      });
    } catch (error) {
      console.error("Error uploading attachment:", error);
      toast({ title: "Error", description: "Failed to upload attachment", variant: "destructive" });
    } finally {
      setPendingFile(null);
      setShowFolderPicker(false);
      setSelectedFolder(null);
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

      {/* Folder destination picker for new attachments */}
      <Dialog
        open={showFolderPicker}
        onOpenChange={(open) => {
          if (!open && !uploading) {
            setPendingFile(null);
            setShowFolderPicker(false);
            setSelectedFolder(null);
          }
        }}
      >
        <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Choose destination folder</DialogTitle>
          <DialogDescription className="sr-only">Select a Drive folder to save the attachment</DialogDescription>

          {/* Header */}
          <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <FolderOpen className="h-4 w-4 text-gray-500" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-gray-900">Choose destination</h2>
              <p className="text-sm text-gray-500">
                {pendingFile ? `Save "${pendingFile.name}" to Drive` : "Select a folder"}
              </p>
            </div>
          </div>

          {/* Content */}
          <div className="px-5 py-4">
            {loadingFolders ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
              </div>
            ) : (
              <ScrollArea className="h-[260px]">
                <div className="space-y-1">
                  {/* All Uploads (root) */}
                  <button
                    onClick={() => setSelectedFolder(null)}
                    className={cn(
                      "w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-left transition-all duration-150",
                      selectedFolder === null
                        ? "bg-primary/10 border border-primary"
                        : "hover:bg-accent border border-transparent"
                    )}
                  >
                    <div className={cn(
                      "h-9 w-9 rounded-lg flex items-center justify-center",
                      selectedFolder === null ? "bg-primary/20" : "bg-gray-100"
                    )}>
                      <Upload size={18} className={cn(
                        selectedFolder === null ? "text-primary" : "text-gray-400"
                      )} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className={cn(
                        "text-sm block font-medium",
                        selectedFolder === null ? "text-primary" : "text-gray-900"
                      )}>
                        All Uploads
                      </span>
                      <span className="text-xs text-gray-500">Root level (no folder)</span>
                    </div>
                    {selectedFolder === null && (
                      <ChevronRight size={16} className="text-primary" />
                    )}
                  </button>

                  {/* Folder list */}
                  {folders.map((folder) => (
                    <button
                      key={folder.id}
                      onClick={() => setSelectedFolder(folder.id)}
                      className={cn(
                        "w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-left transition-all duration-150",
                        selectedFolder === folder.id
                          ? "bg-primary/10 border border-primary"
                          : "hover:bg-accent border border-transparent"
                      )}
                    >
                      <div className={cn(
                        "h-9 w-9 rounded-lg flex items-center justify-center",
                        selectedFolder === folder.id ? "bg-primary/20" : "bg-gray-100"
                      )}>
                        <Folder size={18} className={cn(
                          selectedFolder === folder.id ? "text-primary" : "text-gray-400"
                        )} fill="currentColor" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className={cn(
                          "text-sm block truncate",
                          selectedFolder === folder.id ? "text-primary font-medium" : "text-gray-900"
                        )}>
                          {folder.name}
                        </span>
                      </div>
                      {selectedFolder === folder.id && (
                        <ChevronRight size={16} className="text-primary" />
                      )}
                    </button>
                  ))}

                  {folders.length === 0 && (
                    <div className="py-8 text-center">
                      <Folder className="h-10 w-10 mx-auto text-gray-300 mb-2" />
                      <p className="text-sm text-gray-500">No folders yet</p>
                      <p className="text-xs text-gray-400 mt-1">File will be uploaded to All Uploads</p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setPendingFile(null);
                setShowFolderPicker(false);
                setSelectedFolder(null);
              }}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-gray-900 text-white hover:bg-gray-800"
              disabled={uploading}
              onClick={handleConfirmUpload}
            >
              {uploading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Upload here
            </Button>
          </div>
        </DialogContent>
      </Dialog>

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
