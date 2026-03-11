"use client";

import React from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ReviewViewerProps {
  file: {
    id: string;
    name: string;
    type: "file" | "folder" | "doc";
    mimeType?: string;
    mime_type?: string;
    url?: string;
    /**
     * Optional original source URL to use when copying this file into Drive.
     * For example, a raw B2 chat-attachment URL, while `url` may be a proxied
     * API route used only for displaying the media in the browser.
     */
    sourceUrlForDrive?: string;
  };
  projectId: string;
  onClose: () => void;
  viewOnly?: boolean;
  onSaveToReview?: (fileId: string, fileName: string) => void;
  channelId?: string;
  messageId?: string;
  videoContext?: {
    videoId: string;
    videoTitle?: string;
  };
}

/**
 * Lightweight replacement for the original, very large ReviewViewer.
 * It focuses on reliable previewing (image / video / generic file)
 * so that the dashboard and chat can build and run without parse errors.
 */
export function ReviewViewer({ file, onClose }: ReviewViewerProps) {
  const mime = file.mimeType || file.mime_type || "";
  const url = file.url || file.sourceUrlForDrive || "";

  if (!url) {
    return null;
  }

  const isImage =
    mime.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|svg)$/i.test(url);

  const isVideo =
    mime.startsWith("video/") ||
    /\.(mp4|mov|webm|m4v|ogg)$/i.test(url);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
      <div
        className={cn(
          "relative flex h-[90vh] w-[90vw] max-w-5xl flex-col rounded-2xl bg-white shadow-xl"
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-gray-900">
              {file.name}
            </p>
            <p className="text-xs text-gray-500">Preview</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-gray-500 hover:text-gray-900"
            onClick={onClose}
            aria-label="Close review viewer"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden bg-gray-50">
          <div className="flex h-full items-center justify-center p-4">
            {isImage ? (
              <img
                src={url}
                alt={file.name}
                className="max-h-full max-w-full rounded-lg shadow-md"
              />
            ) : isVideo ? (
              <video
                src={url}
                controls
                className="max-h-full max-w-full rounded-lg shadow-md bg-black"
              />
            ) : (
              <div className="text-center text-sm text-gray-600">
                <p className="mb-1 font-medium">Preview not available</p>
                <p className="mb-3">
                  This file type can't be previewed here. You can open it in a
                  new tab.
                </p>
                <Button
                  size="sm"
                  onClick={() => {
                    window.open(url, "_blank", "noopener,noreferrer");
                  }}
                >
                  Open in new tab
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

