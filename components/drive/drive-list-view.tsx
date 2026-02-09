"use client";

import { DriveFile } from "@/lib/types/drive.types";
import { Checkbox } from "@/components/ui/checkbox";
import { Folder, File, Star, Users, MoreVertical, Trash2, Download, Pencil } from "lucide-react";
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

interface DriveListViewProps {
  files: DriveFile[];
  selectedItems: Set<string>;
  onSelectItem: (id: string) => void;
  onSelectAll: () => void;
  onOpenFolder: (folder: DriveFile) => void;
  onPreviewFile: (file: DriveFile) => void;
  onStar?: (file: DriveFile) => void;
  onDownload?: (file: DriveFile) => void;
  onRename?: (file: DriveFile) => void;
  onDelete?: (file: DriveFile) => void;
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return "—";
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
}

export function DriveListView({
  files,
  selectedItems,
  onSelectItem,
  onSelectAll,
  onOpenFolder,
  onPreviewFile,
  onStar,
  onDownload,
  onRename,
  onDelete,
}: DriveListViewProps) {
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
          {files.map((file) => (
            <tr
              key={file.id}
              className="group hover:bg-gray-50 cursor-pointer"
              onClick={() => file.type === "file" && onPreviewFile(file)}
              onDoubleClick={() => file.type === "folder" && onOpenFolder(file)}
            >
              <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                <Checkbox
                  checked={selectedItems.has(file.id)}
                  onCheckedChange={() => onSelectItem(file.id)}
                  className="h-3.5 w-3.5"
                />
              </td>
              <td className="px-3 py-2">
                <div className="flex items-center gap-2">
                  {file.type === "folder" ? (
                    <Folder className="h-4 w-4 text-primary" fill="currentColor" />
                  ) : (
                    <div className="relative h-6 w-6 flex-shrink-0">
                      {(file.thumbnail || (file.url && ((file.mime_type || file.mimeType)?.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg|ico)(\?|$)/i.test(file.name)))) ? (
                        <img
                          src={file.thumbnail || file.url}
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
                      <span className="truncate text-xs font-medium">
                        {file.name}
                      </span>
                      {file.type === "file" && onStar ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); onStar(file); }}
                          className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-yellow-500 hover:bg-yellow-50 transition-colors"
                          title={file.starred ? "Unstar" : "Star"}
                          aria-label={file.starred ? "Unstar" : "Star"}
                        >
                          <Star className={cn("h-3 w-3 flex-shrink-0", file.starred && "fill-yellow-500 text-yellow-500")} />
                        </button>
                      ) : file.starred ? (
                        <Star className="h-3 w-3 flex-shrink-0 fill-yellow-500 text-yellow-500" />
                      ) : null}
                      {file.shared && (
                        <Users className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                      )}
                    </div>
                  </div>
                </div>
              </td>
              <td className="hidden px-3 py-2 text-sm text-muted-foreground md:table-cell">
                {file.owner || file.uploader?.full_name || "Unknown"}
              </td>
              <td className="hidden px-3 py-2 text-sm text-muted-foreground lg:table-cell">
                {(file.modifiedAt || file.updated_at) ? formatDistanceToNow(new Date(file.modifiedAt || file.updated_at!), { addSuffix: true }) : "—"}
              </td>
              <td className="hidden px-3 py-2 text-sm text-muted-foreground sm:table-cell">
                {formatFileSize(file.size)}
              </td>
              <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 opacity-0 group-hover:opacity-100"
                    >
                      <MoreVertical className="h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => file.type === "file" ? onPreviewFile(file) : onOpenFolder(file)}>Open</DropdownMenuItem>
                    {file.type === "file" && onStar && (
                      <DropdownMenuItem onClick={() => onStar(file)}>
                        <Star className={cn("h-4 w-4 mr-2", file.starred && "fill-yellow-500 text-yellow-500")} />
                        {file.starred ? "Unstar" : "Star"}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem>Share</DropdownMenuItem>
                    {file.type === "file" && onDownload && (
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onDownload(file); }}>
                        <Download className="h-4 w-4 mr-2" />
                        Download
                      </DropdownMenuItem>
                    )}
                    {onRename && (
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onRename(file); }}>
                        <Pencil className="h-4 w-4 mr-2" />
                        Rename
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    {onDelete && (
                      <DropdownMenuItem
                        className="text-red-600 focus:text-red-600 focus:bg-red-50"
                        onClick={(e) => { e.stopPropagation(); onDelete(file); }}
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
