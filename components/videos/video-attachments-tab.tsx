"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Plus,
  Trash2,
  Paperclip,
  ExternalLink,
  Image,
  Eye,
  HardDrive,
  MoreHorizontal,
} from "lucide-react";
import { VideoAttachment } from "@/lib/types/video.types";
import { formatDistanceToNow } from "date-fns";
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import { ReviewViewer } from "@/components/drive/review-viewer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface VideoAttachmentsTabProps {
  projectId: string;
  videoId: string;
}

function isImageUrl(url: string): boolean {
  return (
    /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(url) ||
    url.includes("image") ||
    url.includes("imgur") ||
    url.includes("cloudinary")
  );
}

function isVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|avi|mkv|flv|wmv)$/i.test(url);
}

function isAudioUrl(url: string): boolean {
  return /\.(mp3|wav|ogg|m4a|flac|aac|wma)$/i.test(url);
}

function isAllowedAttachment(url: string): boolean {
  const isVideo = isVideoUrl(url);
  const isAudio = isAudioUrl(url);
  return !isVideo && !isAudio;
}

function AttachmentItem({
  attachment,
  projectId,
  videoId,
  videoTitle,
  onDelete,
}: {
  attachment: VideoAttachment;
  projectId: string;
  videoId: string;
  videoTitle?: string;
  onDelete: () => void;
}) {
  const [showReview, setShowReview] = useState(false);
  const [showSaveToDrive, setShowSaveToDrive] = useState(false);
  const { toast } = useToast();

  const isImage =
    attachment.file_type === "image" || isImageUrl(attachment.file_url);
  const isReviewable = isImage;

  const fileName =
    attachment.name || attachment.file_url.split("/").pop() || "file";

  return (
    <>
      <div className="flex items-center justify-between p-3 border border-indigo-200/60 dark:border-indigo-800/40 rounded-xl group hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20 transition-colors shadow-sm">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {isImage ? (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 text-violet-600 dark:text-violet-400 shrink-0">
              <Image className="h-4 w-4" />
            </div>
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Paperclip className="h-4 w-4" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{attachment.name}</p>
            <p className="text-xs text-muted-foreground">
              Added{" "}
              {formatDistanceToNow(new Date(attachment.created_at), {
                addSuffix: true,
              })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => window.open(attachment.file_url, "_blank")}
          >
            <ExternalLink className="h-4 w-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isReviewable && (
                <DropdownMenuItem onClick={() => setShowReview(true)}>
                  <Eye className="h-4 w-4 mr-2" />
                  Review {isImage ? "Image" : "Video"}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => setShowSaveToDrive(true)}>
                <HardDrive className="h-4 w-4 mr-2" />
                Save to Drive
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-destructive">
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {showReview && (
        <ReviewViewer
          file={{
            id: attachment.id,
            name: fileName,
            type: "file",
            url: attachment.file_url,
            mimeType: isImage ? "image/*" : "video/*",
            mime_type: isImage ? "image/*" : "video/*",
          }}
          projectId={projectId}
          onClose={() => setShowReview(false)}
        />
      )}

      {showSaveToDrive && (
        <SaveToDriveModal
          open={showSaveToDrive}
          onOpenChange={setShowSaveToDrive}
          file={{
            name: fileName,
            url: attachment.file_url,
            mimeType: isImage ? "image/*" : "video/*",
          }}
          projectId={projectId}
        />
      )}
    </>
  );
}

export function VideoAttachmentsTab({
  projectId,
  videoId,
}: VideoAttachmentsTabProps) {
  const [attachments, setAttachments] = useState<VideoAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchAttachments();
  }, [projectId, videoId]);

  const fetchAttachments = async () => {
    try {
      setLoading(true);
      const response = await fetch(
        `/api/projects/${projectId}/videos/${videoId}/attachments`,
        { credentials: "include" }
      );
      if (response.ok) {
        const data = await response.json();
        setAttachments(data);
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
      const response = await fetch(
        `/api/projects/${projectId}/videos/${videoId}/attachments/${attachmentId}`,
        { method: "DELETE", credentials: "include" },
      );
      if (response.ok) {
        setAttachments(attachments.filter((a) => a.id !== attachmentId));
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

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!isAllowedAttachment(file.name)) {
      toast({
        title: "Invalid file type",
        description: "Video and audio files are not allowed as attachments",
        variant: "destructive",
      });
      return;
    }

    try {
      setUploading(true);
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(
        `/api/projects/${projectId}/videos/${videoId}/attachments`,
        {
          method: "POST",
          body: formData,
          credentials: "include",
        },
      );

      if (response.ok) {
        const newAttachment = await response.json();
        setAttachments([...attachments, newAttachment]);
        toast({
          title: "Success",
          description: "Attachment uploaded",
        });
      } else {
        toast({
          title: "Error",
          description: "Failed to upload attachment",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error uploading attachment:", error);
      toast({
        title: "Error",
        description: "Failed to upload attachment",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md">
            <Paperclip className="h-4 w-4" />
          </span>
          Attachments
        </h3>
        <div>
          <input
            id="attachment-upload"
            type="file"
            className="hidden"
            onChange={handleFileUpload}
            accept="image/*,.pdf,.doc,.docx,.txt,.zip,.rar"
          />
          <Button
            size="sm"
            disabled={uploading}
            onClick={() =>
              document.getElementById("attachment-upload")?.click()
            }
            className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 text-white border-0 shadow-md hover:shadow-lg rounded-lg transition-all font-medium"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 mr-2" />
                Add Attachment
              </>
            )}
          </Button>
        </div>
      </div>

      {attachments.length === 0 ? (
        <div className="text-center py-10 rounded-xl border border-dashed border-indigo-200/80 dark:border-indigo-800/50 bg-indigo-50/30 dark:bg-indigo-950/20">
          <Paperclip className="h-12 w-12 mx-auto mb-3 text-indigo-400 dark:text-indigo-500" />
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">No attachments yet</p>
          <p className="text-xs mt-1 text-indigo-500/80 dark:text-indigo-400/80">Click &quot;Add Attachment&quot; to upload files</p>
        </div>
      ) : (
        <div className="space-y-2">
          {attachments.map((attachment) => (
            <AttachmentItem
              key={attachment.id}
              attachment={attachment}
              projectId={projectId}
              videoId={videoId}
              onDelete={() => handleDelete(attachment.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
