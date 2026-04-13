"use client";

import { useState, useCallback, useRef } from "react";
import { DriveFile } from "@/lib/types/drive.types";
import { Checkbox } from "@/components/ui/checkbox";
import { Folder, File, FileText, FileVideo, FileAudio, FileImage, FileSpreadsheet, FileCode, Star, Users, MoreVertical, Download, Trash2, Pencil, ExternalLink, FolderInput, Share2, Link2Off, Eye, Copy, Link2 } from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { isDriveFileReviewable, formatFileSize } from "@/lib/utils/file-types";

/** Picks a colored type icon for a file row, mirroring the grid view's `getFileIcon`. */
function getRowFileIcon(mimeType?: string) {
  const cls = "h-5 w-5";
  if (!mimeType) return <File className={cn(cls, "text-gray-400")} />;
  if (mimeType.startsWith("image/")) return <FileImage className={cn(cls, "text-cyan-500")} />;
  if (mimeType.startsWith("video/")) return <FileVideo className={cn(cls, "text-purple-500")} />;
  if (mimeType.startsWith("audio/")) return <FileAudio className={cn(cls, "text-pink-500")} />;
  if (mimeType === "application/pdf") return <FileText className={cn(cls, "text-red-500")} />;
  if (mimeType.includes("spreadsheet") || mimeType.includes("excel") || mimeType === "text/csv")
    return <FileSpreadsheet className={cn(cls, "text-green-500")} />;
  if (mimeType.includes("document") || mimeType.includes("word") || mimeType === "text/plain")
    return <FileText className={cn(cls, "text-blue-500")} />;
  if (
    mimeType.includes("javascript") ||
    mimeType.includes("json") ||
    mimeType.includes("html") ||
    mimeType.includes("css")
  )
    return <FileCode className={cn(cls, "text-orange-500")} />;
  return <File className={cn(cls, "text-gray-400")} />;
}
import { useToast } from "@/hooks/use-toast";
import { getOrCreateReviewShareUrl } from "@/lib/drive/review-links";

interface DriveListViewProps {
  projectId: string;
  files: DriveFile[];
  selectedItems: Set<string>;
  onSelectItem: (id: string, shiftKey?: boolean) => void;
  onSelectAll: () => void;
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


const isFileReviewable = (f: DriveFile) => isDriveFileReviewable(f);

export function DriveListView({
  projectId,
  files,
  selectedItems,
  onSelectItem,
  onSelectAll,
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
}: DriveListViewProps) {
  const [dragOverRowId, setDragOverRowId] = useState<string | null>(null);
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const dragLeaveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { toast } = useToast();

  return (
    <div data-drive-item>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="border-b border-[#E4E7EB]">
            <th className="w-12 px-2 sm:px-4 py-2.5">
              <Checkbox
                checked={selectedItems.size === files.length && files.length > 0}
                onCheckedChange={onSelectAll}
                className="h-4 w-4"
              />
            </th>
            <th className="px-2 sm:px-3 py-2.5 text-left text-xs font-medium text-gray-500">Name</th>
            <th className="hidden w-[120px] px-2 sm:px-3 py-2.5 text-left text-xs font-medium text-gray-500 md:table-cell">
              Owner
            </th>
            <th className="hidden w-[140px] px-2 sm:px-3 py-2.5 text-left text-xs font-medium text-gray-500 lg:table-cell">
              Date modified
            </th>
            <th className="hidden w-[90px] px-2 sm:px-3 py-2.5 text-left text-xs font-medium text-gray-500 sm:table-cell">
              File size
            </th>
            <th className="w-12 px-2 sm:px-3 py-2.5"></th>
          </tr>
        </thead>
        <tbody>
          {files.map((file) => {
            return (
            <tr
              key={file.id}
              data-drive-item
              className={cn(
                "group border-b border-[#E4E7EB]/60 hover:bg-[#f8f9fa] transition-colors",
                allowFileDrag && "cursor-grab active:cursor-grabbing",
                selectedItems.has(file.id) && "bg-blue-50/40",
                dragOverRowId === file.id && file.type === "folder" && "bg-primary/[0.06] ring-1 ring-inset ring-primary/30",
                draggingRowId === file.id && "opacity-30"
              )}
              onClick={(e) => {
                const shiftKey = e.shiftKey;
                if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
                clickTimerRef.current = setTimeout(() => {
                  onSelectItem(file.id, shiftKey);
                  clickTimerRef.current = null;
                }, 200);
              }}
              onDoubleClick={() => {
                if (clickTimerRef.current) { clearTimeout(clickTimerRef.current); clickTimerRef.current = null; }
                file.type === "folder" ? onOpenFolder(file) : onPreviewFile(file);
              }}
              onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); triggerRefs.current.get(file.id)?.click(); }}
              draggable={allowFileDrag}
              onDragStart={(e) => {
                if (!allowFileDrag) return;
                e.dataTransfer.setData("text/plain", file.id);
                e.dataTransfer.effectAllowed = "move";
                // Clone the row inside a table wrapper for a proper drag preview
                const row = e.currentTarget as HTMLTableRowElement;
                const table = document.createElement("table");
                table.style.cssText = "position:fixed;left:-9999px;top:-9999px;background:white;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,0.15);overflow:hidden;border-collapse:collapse;";
                const tbody = document.createElement("tbody");
                tbody.appendChild(row.cloneNode(true));
                table.appendChild(tbody);
                document.body.appendChild(table);
                e.dataTransfer.setDragImage(table, 20, 20);
                requestAnimationFrame(() => {
                  if (document.body.contains(table)) document.body.removeChild(table);
                });
                setDraggingRowId(file.id);
              }}
              onDragEnd={() => setDraggingRowId(null)}
              onDragOver={(e) => {
                if (file.type !== "folder" || !onDropMove) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragLeaveTimeout.current) {
                  clearTimeout(dragLeaveTimeout.current);
                  dragLeaveTimeout.current = null;
                }
                setDragOverRowId(file.id);
              }}
              onDragLeave={() => {
                if (file.type !== "folder" || !onDropMove) return;
                dragLeaveTimeout.current = setTimeout(() => setDragOverRowId(null), 50);
              }}
              onDrop={(e) => {
                if (file.type !== "folder" || !onDropMove) return;
                e.preventDefault();
                setDragOverRowId(null);
                const draggedFileId = e.dataTransfer.getData("text/plain");
                if (!draggedFileId || draggedFileId === file.id) return;
                onDropMove(draggedFileId, file.id);
              }}
            >
              <td className="px-2 sm:px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                <Checkbox
                  checked={selectedItems.has(file.id)}
                  onClick={(e: React.MouseEvent) => {
                    e.stopPropagation();
                    onSelectItem(file.id, e.shiftKey);
                  }}
                  className="h-[18px] w-[18px] rounded-[6px] border-gray-300 data-[state=checked]:bg-[#3B82F6] data-[state=checked]:border-[#3B82F6] data-[state=checked]:text-white data-[state=checked]:shadow-[0_0_0_3px_rgba(59,130,246,0.18)] transition-all"
                />
              </td>
              <td className="px-2 sm:px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <div className="relative h-5 w-5 flex-shrink-0 flex items-center justify-center">
                    {file.type === "folder" ? (
                      dragOverRowId === file.id ? (
                        <FolderInput className="h-5 w-5 text-primary animate-pulse" />
                      ) : (
                        <Folder className="h-5 w-5 text-gray-500" fill="currentColor" />
                      )
                    ) : file.type === "doc" ? (
                      <FileText className="h-5 w-5 text-blue-500" />
                    ) : file.thumbnail ? (
                      <img
                        src={file.thumbnail}
                        alt={file.name}
                        className="h-5 w-5 rounded-sm object-cover"
                      />
                    ) : (
                      getRowFileIcon(file.mimeType ?? file.mime_type)
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={cn("truncate text-[13px] text-gray-900", dragOverRowId === file.id && file.type === "folder" && "text-primary")}>
                        {dragOverRowId === file.id && file.type === "folder" ? `Move into ${file.name}` : file.name}
                      </span>
                      {file.starred && (
                        <Star className="h-3.5 w-3.5 flex-shrink-0 transition-none fill-yellow-500 text-yellow-500" />
                      )}
                      {file.shared && (
                        <Users className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" />
                      )}
                    </div>
                  </div>
                </div>
              </td>
              <td className="hidden px-2 sm:px-3 py-2.5 text-[13px] text-gray-500 md:table-cell">
                {file.owner || file.uploader?.full_name || file.uploader?.email?.split("@")[0] || "me"}
              </td>
              <td className="hidden px-2 sm:px-3 py-2.5 text-[13px] text-gray-500 lg:table-cell">
                {(file.modifiedAt || file.updated_at) ? formatDistanceToNowStrict(new Date(file.modifiedAt || file.updated_at!), { addSuffix: true }) : "—"}
              </td>
              <td className="hidden px-2 sm:px-3 py-2.5 text-[13px] text-gray-500 sm:table-cell">
                {formatFileSize(file.size)}
              </td>
              <td className="px-2 sm:px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                <DropdownMenu open={menuOpenId === file.id} onOpenChange={(open) => setMenuOpenId(open ? file.id : null)}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      ref={(el) => { if (el) triggerRefs.current.set(file.id, el); }}
                      variant="ghost"
                      size="icon"
                      className={cn("h-7 w-7", menuOpenId === file.id ? "opacity-100" : "opacity-0 group-hover:opacity-100")}
                    >
                      <MoreVertical className="h-4 w-4 text-gray-500" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => file.type === "folder" ? onOpenFolder(file) : onPreviewFile(file)}>
                      <ExternalLink className="h-4 w-4 mr-2" />
                      Open
                    </DropdownMenuItem>
                    {file.type === "file" && isFileReviewable(file) && onReviewFile && (
                      <DropdownMenuItem onClick={() => onReviewFile(file)}>
                        <Eye className="h-4 w-4 mr-2" />
                        Review
                      </DropdownMenuItem>
                    )}
                    {allowShareReviewLink && file.type === "file" && isFileReviewable(file) && (
                      <DropdownMenuItem
                        onClick={async () => {
                          const url = await getOrCreateReviewShareUrl(projectId, file.id);
                          if (!url) {
                            toast({
                              title: "Could not create review link",
                              description: "Please try again in a moment.",
                              variant: "destructive",
                            });
                            return;
                          }
                          try {
                            await navigator.clipboard.writeText(url);
                            toast({
                              title: "Review link copied",
                              description: file.name,
                            });
                          } catch {
                            // Fallback: show the URL so the user can copy it manually
                            window.prompt("Review link", url);
                          }
                        }}
                      >
                        <Link2 className="h-4 w-4 mr-2" />
                        Share review link
                      </DropdownMenuItem>
                    )}
                    {file.type === "file" && onDownload && (
                      <DropdownMenuItem onClick={() => onDownload(file)}>
                        <Download className="h-4 w-4 mr-2" />
                        Download
                      </DropdownMenuItem>
                    )}
                    {onRename && (
                      <DropdownMenuItem onClick={() => onRename(file)}>
                        <Pencil className="h-4 w-4 mr-2" />
                        Rename
                      </DropdownMenuItem>
                    )}
                    {onStar && (
                      <DropdownMenuItem onClick={() => onStar(file)}>
                        <Star className={cn("h-4 w-4 mr-2 transition-none", file.starred && "fill-yellow-500 text-yellow-500")} />
                        {file.starred ? "Remove from favorites" : "Favorite"}
                      </DropdownMenuItem>
                    )}
                    {onMove && (
                      <DropdownMenuItem onClick={() => onMove(file)}>
                        <FolderInput className="h-4 w-4 mr-2" />
                        Move to...
                      </DropdownMenuItem>
                    )}
                    {onDuplicate && (
                      <DropdownMenuItem onClick={() => onDuplicate(file)}>
                        <Copy className="h-4 w-4 mr-2" />
                        Duplicate
                      </DropdownMenuItem>
                    )}
                    {file.type === "folder" && (file.shared && onUnshare ? (
                      <DropdownMenuItem onClick={() => onUnshare(file)}>
                        <Link2Off className="h-4 w-4 mr-2" />
                        Unshare
                      </DropdownMenuItem>
                    ) : !file.shared && onShare ? (
                      <DropdownMenuItem onClick={() => onShare(file)}>
                        <Share2 className="h-4 w-4 mr-2" />
                        Share
                      </DropdownMenuItem>
                    ) : null)}
                    <DropdownMenuSeparator />
                    {onDelete && (
                      <DropdownMenuItem
                        className="text-[#ef4444] focus:text-[#ef4444] focus:bg-[#FEF2F2]"
                        onClick={() => onDelete(file)}
                      >
                        <Trash2 className="h-4 w-4 mr-2 text-[#ef4444]" />
                        Delete
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
