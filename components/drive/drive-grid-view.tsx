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
  onDuplicate?: (file: DriveFile) => void;
  onStar?: (file: DriveFile) => void;
  onDropMove?: (fileId: string, folderId: string) => void;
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
  onDuplicate,
  onStar,
  onDropMove,
}: DriveGridViewProps) {
  const folders = files.filter((f) => f.type === "folder");
  const regularFiles = files.filter((f) => f.type === "file" || f.type === "doc");

  return (
    <div className="space-y-6">
      {folders.length > 0 && (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">Folders</h3>
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10">
            {folders.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                selected={selectedItems.has(file.id)}
                onSelect={() => onSelectItem(file.id)}
                onOpen={(f) => onOpenFolder(f)}
                onRename={onRename ? () => onRename(file) : undefined}
                onMove={onMove ? () => onMove(file) : undefined}
                onDuplicate={onDuplicate ? () => onDuplicate(file) : undefined}
                onStar={onStar ? () => onStar(file) : undefined}
                onDelete={onDelete ? () => onDelete(file) : undefined}
                onShare={!file.shared && onShare ? () => onShare(file) : undefined}
                onUnshare={file.shared && onUnshare ? () => onUnshare(file) : undefined}
                onDropMove={onDropMove ? (draggedFileId) => onDropMove(draggedFileId, file.id) : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {regularFiles.length > 0 && (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">Files</h3>
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10">
            {regularFiles.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                selected={selectedItems.has(file.id)}
                onSelect={() => onSelectItem(file.id)}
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
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
