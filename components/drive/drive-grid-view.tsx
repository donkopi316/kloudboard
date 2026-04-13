"use client";

import { useState, useRef, useCallback } from "react";
import { DriveFile } from "@/lib/types/drive.types";
import { FileCard } from "./file-card";
import { Folder, MoreVertical, Star, Users, ExternalLink, Pencil, Trash2, Share2, FolderInput, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface DriveGridViewProps {
  projectId: string;
  files: DriveFile[];
  selectedItems: Set<string>;
  onSelectItem: (id: string, shiftKey?: boolean) => void;
  onOpenFolder: (folder: DriveFile) => void;
  onPreviewFile: (file: DriveFile) => void;
  onReviewFile?: (file: DriveFile) => void;
  onDownload?: (file: DriveFile) => void;
  onRename?: (file: DriveFile) => void;
  onDelete?: (file: DriveFile) => void;
  onShare?: (file: DriveFile) => void;
  onUnshare?: (file: DriveFile) => void;
  onMove?: (file: DriveFile) => void;
  onDuplicate?: (file: DriveFile) => void;
  onStar?: (file: DriveFile) => void;
  onDropMove?: (fileId: string, folderId: string) => void;
  allowShareReviewLink?: boolean;
  allowFileDrag?: boolean;
}

const isKloudboardDoc = (file: DriveFile) =>
  file.type === "doc" || file.mime_type?.startsWith("application/kloudboard.");

/** Compact folder row — Google Drive style */
function FolderRow({
  file,
  selected,
  onSelect,
  onOpen,
  onRename,
  onDelete,
  onShare,
  onUnshare,
  onMove,
  onDuplicate,
  onStar,
  onDropMove,
  allowDrag = true,
}: {
  file: DriveFile;
  selected: boolean;
  onSelect: (shiftKey?: boolean) => void;
  onOpen: () => void;
  onRename?: () => void;
  onDelete?: () => void;
  onShare?: () => void;
  onUnshare?: () => void;
  onMove?: () => void;
  onDuplicate?: () => void;
  onStar?: () => void;
  onDropMove?: (draggedFileId: string) => void;
  allowDrag?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragLeaveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  const handleDragStart = useCallback((e: React.DragEvent) => {
    if (!allowDrag) return;
    e.dataTransfer.setData("text/plain", file.id);
    e.dataTransfer.effectAllowed = "move";
    setIsDragging(true);
  }, [allowDrag, file.id]);

  const handleDragEnd = useCallback(() => setIsDragging(false), []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!onDropMove) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragLeaveTimeout.current) { clearTimeout(dragLeaveTimeout.current); dragLeaveTimeout.current = null; }
    setIsDragOver(true);
  }, [onDropMove]);

  const handleDragLeave = useCallback(() => {
    if (!onDropMove) return;
    dragLeaveTimeout.current = setTimeout(() => setIsDragOver(false), 50);
  }, [onDropMove]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    if (!onDropMove) return;
    e.preventDefault();
    setIsDragOver(false);
    const draggedFileId = e.dataTransfer.getData("text/plain");
    if (!draggedFileId || draggedFileId === file.id) return;
    onDropMove(draggedFileId);
  }, [onDropMove, file.id]);

  return (
    <div
      ref={rowRef}
      data-drive-item
      className={cn(
        "group flex items-center gap-3 px-4 h-[60px] rounded-xl border transition-all cursor-pointer",
        "hover:bg-gray-50",
        selected && !isDragOver && "border-primary/40 bg-primary/[0.04]",
        !selected && !isDragOver && "border-transparent",
        isDragOver && "border-primary ring-2 ring-primary/25 bg-primary/[0.06]",
        isDragging && "opacity-30"
      )}
      onClick={(e) => {
        const shiftKey = e.shiftKey;
        if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
        clickTimerRef.current = setTimeout(() => {
          onSelect(shiftKey);
          clickTimerRef.current = null;
        }, 200);
      }}
      onDoubleClick={() => {
        if (clickTimerRef.current) { clearTimeout(clickTimerRef.current); clickTimerRef.current = null; }
        onOpen();
      }}
      draggable={allowDrag}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <Folder className="h-6 w-6 text-gray-700 shrink-0" fill="currentColor" />
      <span className="flex-1 min-w-0 truncate text-[13px] font-medium text-gray-900">{file.name}</span>

      <div className="flex items-center gap-1 shrink-0">
        {file.shared && <Users className="h-3.5 w-3.5 text-gray-400" />}
        {onStar && (
          <button
            onClick={(e) => { e.stopPropagation(); onStar(); }}
            className="rounded p-1 text-gray-400 hover:text-yellow-500 hover:bg-yellow-50 transition-colors opacity-0 group-hover:opacity-100"
          >
            <Star className={cn("h-3.5 w-3.5 transition-none", file.starred && "fill-yellow-500 text-yellow-500 !opacity-100")} />
          </button>
        )}

        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={cn("h-7 w-7 rounded-lg transition-opacity", menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100")}
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onOpen()}>
                <ExternalLink className="h-4 w-4 mr-2" /> Open
              </DropdownMenuItem>
              {onRename && (
                <DropdownMenuItem onClick={() => onRename()}>
                  <Pencil className="h-4 w-4 mr-2" /> Rename
                </DropdownMenuItem>
              )}
              {onMove && (
                <DropdownMenuItem onClick={() => onMove()}>
                  <FolderInput className="h-4 w-4 mr-2" /> Move to...
                </DropdownMenuItem>
              )}
              {onDuplicate && (
                <DropdownMenuItem onClick={() => onDuplicate()}>
                  <Copy className="h-4 w-4 mr-2" /> Duplicate
                </DropdownMenuItem>
              )}
              {!file.shared && onShare && (
                <DropdownMenuItem onClick={() => onShare()}>
                  <Share2 className="h-4 w-4 mr-2" /> Share
                </DropdownMenuItem>
              )}
              {file.shared && onUnshare && (
                <DropdownMenuItem onClick={() => onUnshare()}>
                  <Share2 className="h-4 w-4 mr-2" /> Unshare
                </DropdownMenuItem>
              )}
              {onDelete && (
                <DropdownMenuItem className="text-[#ef4444] focus:text-[#ef4444] focus:bg-[#FEF2F2]" onClick={() => onDelete()}>
                  <Trash2 className="h-4 w-4 mr-2 text-[#ef4444]" /> Delete
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}

export function DriveGridView({
  projectId,
  files,
  selectedItems,
  onSelectItem,
  onOpenFolder,
  onPreviewFile,
  onReviewFile,
  onDownload,
  onRename,
  onDelete,
  onShare,
  onUnshare,
  onMove,
  onDuplicate,
  onStar,
  onDropMove,
  allowShareReviewLink = true,
  allowFileDrag = true,
}: DriveGridViewProps) {
  const folders = files.filter((f) => f.type === "folder");
  const regularFiles = files.filter((f) => f.type === "file" || f.type === "doc");

  return (
    <div className="space-y-6">
      {/* Folders — compact rows, Google Drive style */}
      {folders.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">Folders</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {folders.map((file) => (
              <FolderRow
                key={file.id}
                file={file}
                selected={selectedItems.has(file.id)}
                onSelect={(shiftKey?: boolean) => onSelectItem(file.id, shiftKey)}
                onOpen={() => onOpenFolder(file)}
                onRename={onRename ? () => onRename(file) : undefined}
                onMove={onMove ? () => onMove(file) : undefined}
                onDuplicate={onDuplicate ? () => onDuplicate(file) : undefined}
                onStar={onStar ? () => onStar(file) : undefined}
                onDelete={onDelete ? () => onDelete(file) : undefined}
                onShare={!file.shared && onShare ? () => onShare(file) : undefined}
                onUnshare={file.shared && onUnshare ? () => onUnshare(file) : undefined}
                onDropMove={onDropMove ? (draggedFileId) => onDropMove(draggedFileId, file.id) : undefined}
                allowDrag={allowFileDrag}
              />
            ))}
          </div>
        </div>
      )}

      {/* Files — fixed grid, consistent sizing */}
      {regularFiles.length > 0 && (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">Files</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {regularFiles.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                selected={selectedItems.has(file.id)}
                onSelect={(shiftKey?: boolean) => onSelectItem(file.id, shiftKey)}
                onOpen={(fileToOpen) => onPreviewFile(fileToOpen)}
                docHref={isKloudboardDoc(file) ? `/projects/${projectId}/drive/doc/${file.id}` : undefined}
                projectId={projectId}
                onReview={onReviewFile ? () => onReviewFile(file) : undefined}
                onDownload={onDownload ? () => onDownload(file) : undefined}
                onRename={onRename ? () => onRename(file) : undefined}
                onDelete={onDelete ? () => onDelete(file) : undefined}
                onMove={onMove ? () => onMove(file) : undefined}
                onDuplicate={onDuplicate ? () => onDuplicate(file) : undefined}
                onStar={onStar ? () => onStar(file) : undefined}
                allowDrag={allowFileDrag}
                allowShareReviewLink={allowShareReviewLink}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
