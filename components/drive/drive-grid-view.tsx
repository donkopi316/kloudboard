"use client";

import { DriveFile } from "@/lib/types/drive.types";
import { FileCard } from "./file-card";

interface DriveGridViewProps {
  projectId: string;
  files: DriveFile[];
  selectedItems: Set<string>;
  onSelectItem: (id: string) => void;
  onOpenFolder: (folder: DriveFile) => void;
  onPreviewFile: (file: DriveFile) => void;
  onReviewFile?: (file: DriveFile) => void;
  onDownload?: (file: DriveFile) => void;
  onRename?: (file: DriveFile) => void;
  onDelete?: (file: DriveFile) => void;
  onShare?: (file: DriveFile) => void;
  onUnshare?: (file: DriveFile) => void;
  onMove?: (file: DriveFile) => void;
  onStar?: (file: DriveFile) => void;
}

const isKloudboardDoc = (file: DriveFile) =>
  file.type === "doc" || file.mime_type?.startsWith("application/kloudboard.");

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
  onStar,
}: DriveGridViewProps) {
  const folders = files.filter((f) => f.type === "folder");
  const regularFiles = files.filter((f) => f.type === "file" || f.type === "doc");

  return (
    <div className="space-y-6">
      {folders.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-medium text-muted-foreground">Folders</h3>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10">
            {folders.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                selected={selectedItems.has(file.id)}
                onSelect={() => onSelectItem(file.id)}
                onOpen={(f) => onOpenFolder(f)}
                onRename={onRename ? () => onRename(file) : undefined}
                onDelete={onDelete ? () => onDelete(file) : undefined}
                onShare={!file.shared && onShare ? () => onShare(file) : undefined}
                onUnshare={file.shared && onUnshare ? () => onUnshare(file) : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {regularFiles.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-medium text-muted-foreground">Files</h3>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10">
            {regularFiles.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                selected={selectedItems.has(file.id)}
                onSelect={() => onSelectItem(file.id)}
                onOpen={(fileToOpen) => onPreviewFile(fileToOpen)}
                docHref={isKloudboardDoc(file) ? `/dashboard/projects/${projectId}/drive/doc/${file.id}` : undefined}
                projectId={projectId}
                onReview={onReviewFile ? () => onReviewFile(file) : undefined}
                onDownload={onDownload ? () => onDownload(file) : undefined}
                onRename={onRename ? () => onRename(file) : undefined}
                onDelete={onDelete ? () => onDelete(file) : undefined}
                onMove={onMove ? () => onMove(file) : undefined}
                onStar={onStar ? () => onStar(file) : undefined}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
