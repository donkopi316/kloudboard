"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Eye, HardDrive, Download, MoreHorizontal, MessageSquare } from "lucide-react";
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import { ReviewViewer } from "@/components/drive/review-viewer";
import { cn } from "@/lib/utils";
import {
  getReviewLabel,
  isDriveFileReviewable,
  resolveDriveFileMimeType,
} from "@/lib/utils/file-types";

interface AttachmentActionsProps {
  attachment: {
    id: string;
    name: string;
    url: string;
    mimeType?: string;
    mime_type?: string;
  };
  projectId: string;
  variant?: "icons" | "dropdown";
  size?: "sm" | "default";
  onSavedToDrive?: (folderId: string | null, fileName: string) => void;
  onReviewComplete?: (annotatedUrl?: string) => void;
  className?: string;
}

export function AttachmentActions({
  attachment,
  projectId,
  variant = "icons",
  size = "sm",
  onSavedToDrive,
  onReviewComplete,
  className,
}: AttachmentActionsProps) {
  const [saveToDriveOpen, setSaveToDriveOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  const rawMime = attachment.mimeType || attachment.mime_type || "";
  const effectiveMime =
    resolveDriveFileMimeType(attachment.name, rawMime) || rawMime;
  const isReviewable = isDriveFileReviewable(attachment);
  const reviewLabel = getReviewLabel(effectiveMime);

  const handleDownload = () => {
    const a = document.createElement("a");
    a.href = attachment.url;
    a.download = attachment.name;
    a.click();
  };

  const handleReviewClose = () => {
    setReviewOpen(false);
    onReviewComplete?.();
  };

  if (variant === "dropdown") {
    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className={cn("h-8 w-8", className)}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {isReviewable && (
              <DropdownMenuItem onClick={() => setReviewOpen(true)}>
                <Eye className="h-4 w-4 mr-2" />
                {reviewLabel}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => setSaveToDriveOpen(true)}>
              <HardDrive className="h-4 w-4 mr-2" />
              Save to Drive
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleDownload}>
              <Download className="h-4 w-4 mr-2" />
              Download
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <SaveToDriveModal
          open={saveToDriveOpen}
          onOpenChange={setSaveToDriveOpen}
          projectId={projectId}
          file={{
            name: attachment.name,
            url: attachment.url,
            mimeType: effectiveMime,
          }}
          onSaved={onSavedToDrive}
        />

        {reviewOpen && (
          <ReviewViewer
            key={attachment.id}
            file={{
              id: attachment.id,
              name: attachment.name,
              type: "file",
              mime_type: effectiveMime,
              url: attachment.url,
            }}
            projectId={projectId}
            onClose={handleReviewClose}
          />
        )}
      </>
    );
  }

  return (
    <TooltipProvider>
      <div className={cn("flex items-center gap-1", className)}>
        {isReviewable && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size={size === "sm" ? "icon" : "default"}
                className={cn(size === "sm" && "h-7 w-7")}
                onClick={() => setReviewOpen(true)}
              >
                <Eye className={cn(size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>{reviewLabel}</p>
            </TooltipContent>
          </Tooltip>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size={size === "sm" ? "icon" : "default"}
              className={cn(size === "sm" && "h-7 w-7")}
              onClick={() => setSaveToDriveOpen(true)}
            >
              <HardDrive className={cn(size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Save to Drive</p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size={size === "sm" ? "icon" : "default"}
              className={cn(size === "sm" && "h-7 w-7")}
              onClick={handleDownload}
            >
              <Download className={cn(size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Download</p>
          </TooltipContent>
        </Tooltip>

        <SaveToDriveModal
          open={saveToDriveOpen}
          onOpenChange={setSaveToDriveOpen}
          projectId={projectId}
          file={{
            name: attachment.name,
            url: attachment.url,
            mimeType: effectiveMime,
          }}
          onSaved={onSavedToDrive}
        />

        {reviewOpen && (
          <ReviewViewer
            key={attachment.id}
            file={{
              id: attachment.id,
              name: attachment.name,
              type: "file",
              mime_type: effectiveMime,
              url: attachment.url,
            }}
            projectId={projectId}
            onClose={handleReviewClose}
          />
        )}
      </div>
    </TooltipProvider>
  );
}
