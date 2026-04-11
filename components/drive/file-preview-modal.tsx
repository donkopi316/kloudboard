"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { DriveFile } from "@/lib/types/drive.types";
import { Download, Trash2, X, Music, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDistanceToNow } from "date-fns";
import { formatFileSize } from "@/lib/utils/file-types";

interface FilePreviewModalProps {
  file: DriveFile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete?: (file: DriveFile) => void;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;
const ZOOM_FACTOR = 1.25;

function ImagePreview({ url, alt }: { url: string; alt: string }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(z * ZOOM_FACTOR, MAX_ZOOM));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => Math.max(z / ZOOM_FACTOR, MIN_ZOOM));
  }, []);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // Wheel zoom — intercept and use custom zoom instead of browser zoom
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // ctrlKey is true for pinch-to-zoom on trackpad
    if (e.ctrlKey || e.metaKey) {
      const delta = -e.deltaY;
      const factor = delta > 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR;
      setZoom((z) => Math.min(Math.max(z * factor, MIN_ZOOM), MAX_ZOOM));
    } else {
      // Regular scroll → pan
      setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
    }
  }, []);

  // Attach wheel listener with { passive: false } to allow preventDefault
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      if (ctrlOrMeta) {
        const rect = el.getBoundingClientRect();
        const cursorX = e.clientX - rect.left - rect.width / 2;
        const cursorY = e.clientY - rect.top - rect.height / 2;
        const delta = -e.deltaY;
        const factor = delta > 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR;
        setZoom((prevZoom) => {
          const newZoom = Math.min(Math.max(prevZoom * factor, MIN_ZOOM), MAX_ZOOM);
          const scale = newZoom / prevZoom;
          setPan((p) => ({
            x: cursorX - scale * (cursorX - p.x),
            y: cursorY - scale * (cursorY - p.y),
          }));
          return newZoom;
        });
      } else {
        setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
      }
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    setIsPanning(true);
    panStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [pan]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isPanning) return;
    setPan({ x: e.clientX - panStart.current.x, y: e.clientY - panStart.current.y });
  }, [isPanning]);

  const handlePointerUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === "=" || e.key === "+") { e.preventDefault(); handleZoomIn(); }
        if (e.key === "-") { e.preventDefault(); handleZoomOut(); }
        if (e.key === "0") { e.preventDefault(); handleResetView(); }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleZoomIn, handleZoomOut, handleResetView]);

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div className="relative flex-1 overflow-hidden bg-[#f9fafb]">
      {/* Zoomable image area */}
      <div
        ref={containerRef}
        className="h-full w-full overflow-hidden cursor-grab active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div
          className="h-full w-full flex items-center justify-center"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
            transition: isPanning ? "none" : "transform 0.15s ease-out",
          }}
        >
          <img
            src={url}
            alt={alt}
            className="max-w-full max-h-full rounded-lg select-none pointer-events-none"
            draggable={false}
          />
        </div>
      </div>

      {/* Zoom controls — bottom center */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-white/90 backdrop-blur-sm border border-[#E4E7EB] rounded-lg px-1 py-0.5 shadow-sm">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleZoomOut}>
          <ZoomOut className="h-3.5 w-3.5" />
        </Button>
        <span className="text-xs font-medium text-gray-600 w-10 text-center tabular-nums">{zoomPercent}%</span>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleZoomIn}>
          <ZoomIn className="h-3.5 w-3.5" />
        </Button>
        <div className="h-4 w-px bg-[#E4E7EB]" />
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleResetView}>
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function FilePreviewModal({ file, open, onOpenChange, onDelete }: FilePreviewModalProps) {
  const mimeType = file.mimeType ?? file.mime_type;
  const isAudio = mimeType?.startsWith("audio/");
  const isImage = mimeType?.startsWith("image/");

  if (isAudio) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md p-0 gap-0 border border-[#E5E7EB] rounded-2xl overflow-hidden">
          <VisuallyHidden>
            <DialogTitle>{file.name}</DialogTitle>
          </VisuallyHidden>

          {/* Header */}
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

          {/* Player */}
          <div className="p-4">
            <audio
              src={file.url}
              controls
              className="w-full h-10"
              style={{ outline: 'none' }}
            />
          </div>

          {/* Footer */}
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
          {/* Header */}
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

          {/* Content */}
          {isImage && file.url ? (
            <ImagePreview url={file.url} alt={file.name} />
          ) : (
            <div className="flex-1 overflow-auto bg-[#f9fafb] p-8">
              <div className="mx-auto max-w-3xl rounded-2xl bg-white border border-[#E5E7EB] p-8 shadow-sm">
                {mimeType?.startsWith("video/") && file.url ? (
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
          )}

          {/* Footer metadata */}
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
