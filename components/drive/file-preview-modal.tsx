"use client";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { DriveFile } from "@/lib/types/drive.types";
import { Download, Trash2, X, Music } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDistanceToNow } from "date-fns";

interface FilePreviewModalProps {
  file: DriveFile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete?: (file: DriveFile) => void;
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return "—";
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
}

export function FilePreviewModal({ file, open, onOpenChange, onDelete }: FilePreviewModalProps) {
  const mimeType = file.mimeType ?? file.mime_type;
  const isAudio = mimeType?.startsWith("audio/");
  
  if (isAudio) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md p-0 gap-0 border border-[#E5E7EB] rounded-2xl overflow-hidden">
          <VisuallyHidden>
            <DialogTitle>{file.name}</DialogTitle>
          </VisuallyHidden>
          
          {}
          <div className="flex items-center justify-between px-4 py-3 border-b bg-[#f9fafb] rounded-t-2xl">
            <div className="flex items-center gap-3 min-w-0">
              <div className="shrink-0 w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
                <Music className="h-5 w-5 text-blue-600" />
              </div>
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{file.name}</p>
                <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
              </div>
            </div>
            <button
              onClick={() => onOpenChange(false)}
              className="p-1.5 hover:bg-gray-100 rounded-full transition-colors"
            >
              <X className="h-5 w-5 text-gray-500" />
            </button>
          </div>

          {}
          <div className="p-4">
            <audio 
              src={file.url} 
              controls 
              className="w-full h-10"
              style={{ outline: 'none' }}
            />
          </div>

          {}
          <div className="flex items-center justify-end gap-2 px-4 py-3 border-t bg-gray-50 rounded-b-2xl">
            {file.url && (
              <Button variant="outline" size="sm" asChild>
                <a href={file.url} download={file.name} target="_blank" rel="noopener noreferrer">
                  <Download className="h-4 w-4 mr-2" />
                  Download
                </a>
              </Button>
            )}
            {onDelete && (
              <Button 
                variant="outline" 
                size="sm"
                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                onClick={() => {
                  onDelete(file);
                  onOpenChange(false);
                }}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[80vh] p-0 border border-[#E5E7EB] rounded-2xl overflow-hidden">
        <VisuallyHidden>
          <DialogTitle>{file.name}</DialogTitle>
        </VisuallyHidden>
        <div className="flex h-full flex-col">
          {}
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4 bg-[#f9fafb] rounded-t-2xl">
            <h2 className="text-base font-semibold text-gray-900 truncate pr-4">{file.name}</h2>
            <div className="flex items-center gap-1">
              {file.url && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-gray-700 hover:bg-gray-100 active:bg-gray-200"
                  asChild
                >
                  <a href={file.url} download={file.name} target="_blank" rel="noopener noreferrer">
                    <Download className="h-5 w-5" />
                  </a>
                </Button>
              )}
              {onDelete && (
                <Button 
                  variant="ghost" 
                  size="icon"
                  className="text-gray-700 hover:bg-gray-100 active:bg-gray-200"
                  onClick={() => {
                    onDelete(file);
                    onOpenChange(false);
                  }}
                >
                  <Trash2 className="h-5 w-5" />
                </Button>
              )}
              <Button 
                variant="ghost" 
                size="icon"
                className="text-gray-700 hover:bg-gray-100 active:bg-gray-200"
                onClick={() => onOpenChange(false)}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
          </div>

          {}
          <div className="flex-1 overflow-auto bg-[#f9fafb] p-8">
            <div className="mx-auto max-w-3xl rounded-2xl bg-white border border-[#E5E7EB] p-8 shadow-sm">
              {mimeType?.startsWith("image/") && file.url ? (
                <img src={file.url} alt={file.name} className="w-full rounded-lg" />
              ) : mimeType?.startsWith("video/") && file.url ? (
                <video src={file.url} controls className="w-full rounded-lg" />
              ) : mimeType === "application/pdf" && file.url ? (
                <iframe src={file.url} className="w-full h-[500px] rounded-lg" />
              ) : (
                <div className="mx-auto w-full max-w-2xl rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-6 py-10 text-center">
                  <p className="text-sm font-medium text-[#64748B]">
                    Preview not available for this file type
                  </p>
                </div>
              )}
            </div>
          </div>

          {}
          <div className="border-t border-[#E5E7EB] px-6 py-4 bg-[#f9fafb] rounded-b-2xl">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="font-medium text-[#64748B]">Type</dt>
                <dd className="mt-1 text-gray-900">{mimeType || "Unknown"}</dd>
              </div>
              <div>
                <dt className="font-medium text-[#64748B]">Size</dt>
                <dd className="mt-1 text-gray-900">{formatFileSize(file.size)}</dd>
              </div>
              <div>
                <dt className="font-medium text-[#64748B]">Owner</dt>
                <dd className="mt-1 text-gray-900">{file.owner || file.uploader?.full_name || file.uploader?.email?.split("@")[0] || "Unknown"}</dd>
              </div>
              <div>
                <dt className="font-medium text-[#64748B]">Modified</dt>
                <dd className="mt-1 text-gray-900">{(file.modifiedAt || file.updated_at) ? formatDistanceToNow(new Date(file.modifiedAt || file.updated_at!), { addSuffix: true }) : "Unknown"}</dd>
              </div>
            </dl>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
