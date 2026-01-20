"use client";

import { DriveFile } from "@/lib/types/drive.types";
import { FileCard } from "./file-card";

interface DriveGridViewProps {
  files: DriveFile[];
  selectedItems: Set<string>;
  onSelectItem: (id: string) => void;
  onOpenFolder: (id: string) => void;
  onPreviewFile: (file: DriveFile) => void;
  onDownload?: (file: DriveFile) => void;
  onRename?: (file: DriveFile) => void;
  onDelete?: (file: DriveFile) => void;
  onShare?: (file: DriveFile) => void;
}

export function DriveGridView({
  files,
  selectedItems,
  onSelectItem,
  onOpenFolder,
  onPreviewFile,
  onDownload,
  onRename,
  onDelete,
  onShare,
}: DriveGridViewProps) {
  const folders = files.filter((f) => f.type === "folder");
  const regularFiles = files.filter((f) => f.type === "file");

  return (
    <div className="space-y-4">
      {folders.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-medium text-muted-foreground">Folders</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10">
            {folders.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                selected={selectedItems.has(file.id)}
                onSelect={() => onSelectItem(file.id)}
                onOpen={() => onOpenFolder(file.id)}
                onRename={() => onRename?.(file)}
                onDelete={() => onDelete?.(file)}
                onShare={() => onShare?.(file)}
              />
            ))}
          </div>
        </div>
      )}

      {regularFiles.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-medium text-muted-foreground">Files</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10">
            {regularFiles.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                selected={selectedItems.has(file.id)}
                onSelect={() => onSelectItem(file.id)}
                onOpen={() => onPreviewFile(file)}
                onDownload={() => onDownload?.(file)}
                onRename={() => onRename?.(file)}
                onDelete={() => onDelete?.(file)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
