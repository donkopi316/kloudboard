"use client";

import { useState, useEffect } from "react";
import { format } from "date-fns";
import { Check, Loader2, File } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { getAttachmentImageUrl, setAttachmentImageUrl } from "@/lib/attachment-image-cache";

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico"];

function isImageFile(url: string, fileType?: string, fileName?: string): boolean {
  if (fileType === "image") return true;
  if (typeof fileType === "string" && fileType.startsWith("image/")) return true;
  const urlExt = (url || "").match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1]?.toLowerCase();
  if (urlExt && IMAGE_EXTENSIONS.includes(urlExt)) return true;
  const nameExt = (fileName || "").match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
  if (nameExt && IMAGE_EXTENSIONS.includes(nameExt)) return true;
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
}

export function CompletedVideoCard({ video, projectId, onClick }: CompletedVideoCardProps) {
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [directUrlFailed, setDirectUrlFailed] = useState(false);

  // Get first image attachment (try cover, then any image; also try first attachment as potential image)
  const imageAttachments = video.attachments?.filter((a) =>
    isImageFile(a.file_url, a.file_type, a.name)
  ) || [];
  const firstImage = imageAttachments.length > 0
    ? imageAttachments[0]
    : video.attachments?.[0]; // Try first attachment as potential image

  const hasThumbnail = imageAttachments.length > 0 || (video.attachments?.length ?? 0) > 0;
  const imageCount =
    video.attachments?.filter((a) => isImageFile(a.file_url, a.file_type, a.name)).length || 0;

  const completedDate = video.completed_at || video.archived_at || video.updated_at;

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

        {/* Thumbnail - fetch via auth proxy */}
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
      </div>
    </div>
  );
}
