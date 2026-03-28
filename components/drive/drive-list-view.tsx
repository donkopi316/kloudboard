"use client";

import { useState, useCallback, useRef } from "react";
import { DriveFile } from "@/lib/types/drive.types";
import { Checkbox } from "@/components/ui/checkbox";
import { Folder, File, FileText, Star, Users, MoreVertical, Download, Trash2, Pencil, ExternalLink, FolderInput, Share2, Link2Off, Eye, GripVertical, Copy, Link2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { isReviewable, formatFileSize } from "@/lib/utils/file-types";
import { useToast } from "@/hooks/use-toast";
import { getOrCreateReviewShareUrl } from "@/lib/drive/review-links";

interface DriveListViewProps {
  projectId: string;
  files: DriveFile[];
  selectedItems: Set<string>;
  onSelectItem: (id: string) => void;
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


const isFileReviewable = (f: DriveFile) =>
  isReviewable(f.mime_type || f.mimeType);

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
    <div className="rounded-lg border border-[#E4E7EB]">
      <table className="w-full">
        <thead className="border-b border-[#E4E7EB] bg-gray-50/50">
          <tr>
            <th className="w-10 px-3 py-2.5">
              <Checkbox
                checked={selectedItems.size === files.length && files.length > 0}
                onCheckedChange={onSelectAll}
                className="h-3.5 w-3.5"
              />
            </th>
            <th className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground">Name</th>
            <th className="hidden px-3 py-2.5 text-left text-xs font-medium text-muted-foreground md:table-cell">
              Owner
            </th>
            <th className="hidden px-3 py-2.5 text-left text-xs font-medium text-muted-foreground lg:table-cell">
              Last modified
            </th>
            <th className="hidden px-3 py-2.5 text-left text-xs font-medium text-muted-foreground sm:table-cell">
              Size
            </th>
            <th className="w-10 px-3 py-2.5"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E4E7EB]">
          {files.map((file) => {
            return (
            <tr
              key={file.id}
              className={cn(
                "group hover:bg-gray-50 transition-all duration-75",
                allowFileDrag && "cursor-grab active:cursor-grabbing",
                dragOverRowId === file.id && file.type === "folder" && "bg-primary/[0.06] ring-1 ring-inset ring-primary/30",
                draggingRowId === file.id && "opacity-30"
              )}
              onClick={() => {
                if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
                clickTimerRef.current = setTimeout(() => {
                  onSelectItem(file.id);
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
              <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-1">
                  <GripVertical className="h-3.5 w-3.5 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 -ml-1" />
                  <Checkbox
                    checked={selectedItems.has(file.id)}
                    onCheckedChange={() => onSelectItem(file.id)}
                    className="h-3.5 w-3.5"
                  />
                </div>
              </td>
              <td className="px-3 py-2">
                <div className="flex items-center gap-2">
                  {file.type === "folder" ? (
                    dragOverRowId === file.id ? (
                      <FolderInput className="h-4 w-4 text-primary animate-pulse" />
                    ) : (
                      <Folder className="h-4 w-4 text-primary" fill="currentColor" />
                    )
                  ) : file.type === "doc" ? (
                    <FileText className="h-4 w-4 text-blue-500" />
                  ) : (
                    <div className="relative h-6 w-6 flex-shrink-0 flex items-center justify-center">
                      {file.thumbnail ? (
                        <img
                          src={file.thumbnail}
                          alt={file.name}
                          className="h-full w-full rounded object-cover"
                        />
                      ) : (
                        <File className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={cn("truncate text-xs font-medium", dragOverRowId === file.id && file.type === "folder" && "text-primary")}>
                        {dragOverRowId === file.id && file.type === "folder" ? `Move into ${file.name}` : file.name}
                      </span>
                      {file.starred && (
                        <Star className="h-3 w-3 flex-shrink-0 transition-none fill-yellow-500 text-yellow-500" />
                      )}
                      {file.shared && (
                        <Users className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                      )}
                    </div>
                  </div>
                </div>
              </td>
              <td className="hidden px-3 py-2 text-sm text-muted-foreground md:table-cell">
                {file.owner || file.uploader?.full_name || file.uploader?.email?.split("@")[0] || "Unknown"}
              </td>
              <td className="hidden px-3 py-2 text-sm text-muted-foreground lg:table-cell">
                {(file.modifiedAt || file.updated_at) ? formatDistanceToNow(new Date(file.modifiedAt || file.updated_at!), { addSuffix: true }) : "—"}
              </td>
              <td className="hidden px-3 py-2 text-sm text-muted-foreground sm:table-cell">
                {formatFileSize(file.size)}
              </td>
              <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                <DropdownMenu open={menuOpenId === file.id} onOpenChange={(open) => setMenuOpenId(open ? file.id : null)}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      ref={(el) => { if (el) triggerRefs.current.set(file.id, el); }}
                      variant="ghost"
                      size="icon"
                      className={cn("h-6 w-6", menuOpenId === file.id ? "opacity-100" : "opacity-0 group-hover:opacity-100")}
                    >
                      <MoreVertical className="h-3 w-3" />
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
