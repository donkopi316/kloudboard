"use client";

import { DriveFile, ViewMode } from "@/lib/types/drive.types";
import { DriveGridView } from "./drive-grid-view";
import { DriveListView } from "./drive-list-view";
import { EmptyState } from "./empty-state";
import { DriveSection } from "./drive-sidebar";

interface DriveContentProps {
  projectId: string;
  files: DriveFile[];
  viewMode: ViewMode;
  selectedItems: Set<string>;
  onSelectItem: (id: string) => void;
  onSelectAll: () => void;
  onOpenFolder: (folder: DriveFile) => void;
  onPreviewFile: (file: DriveFile) => void;
  onReviewFile?: (file: DriveFile) => void;
  onUpload?: () => void;
  onCreateFolder?: () => void;
  onDownload?: (file: DriveFile) => void;
  onRename?: (file: DriveFile) => void;
  onDelete?: (file: DriveFile) => void;
  onShare?: (file: DriveFile) => void;
  onUnshare?: (file: DriveFile) => void;
  onMove?: (file: DriveFile) => void;
  onDuplicate?: (file: DriveFile) => void;
  onStar?: (file: DriveFile) => void;
  onDropMove?: (fileId: string, folderId: string) => void;
  /** When false, hide "Share review link" and disable row/file drag-and-drop moves. */
  allowShareReviewLink?: boolean;
  allowFileDrag?: boolean;
  section?: DriveSection;
}

export function DriveContent({
  projectId,
  files,
  viewMode,
  selectedItems,
  onSelectItem,
  onSelectAll,
  onOpenFolder,
  onPreviewFile,
  onReviewFile,
  onUpload,
  onCreateFolder,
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
  section = 'my-drive',
}: DriveContentProps) {
  if (files.length === 0) {
    return (
      <div className="flex-1 flex overflow-auto">
        <div className="flex-1 flex items-center justify-center">
          <EmptyState
            onUpload={onUpload}
            onCreateFolder={onCreateFolder}
            section={section}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-5">
      {viewMode === "grid" ? (
        <DriveGridView
          projectId={projectId}
          files={files}
          selectedItems={selectedItems}
          onSelectItem={onSelectItem}
          onOpenFolder={onOpenFolder}
          onPreviewFile={onPreviewFile}
          onReviewFile={onReviewFile}
          onDownload={onDownload}
          onRename={onRename}
          onDelete={onDelete}
          onShare={onShare}
          onUnshare={onUnshare}
          onMove={onMove}
          onDuplicate={onDuplicate}
          onStar={onStar}
          onDropMove={onDropMove}
          allowShareReviewLink={allowShareReviewLink}
          allowFileDrag={allowFileDrag}
        />
      ) : (
        <DriveListView
          projectId={projectId}
          files={files}
          selectedItems={selectedItems}
          onSelectItem={onSelectItem}
          onSelectAll={onSelectAll}
          onOpenFolder={onOpenFolder}
          onPreviewFile={onPreviewFile}
          onReviewFile={onReviewFile}
          onDownload={onDownload}
          onRename={onRename}
          onDelete={onDelete}
          onShare={onShare}
          onUnshare={onUnshare}
          onMove={onMove}
          onDuplicate={onDuplicate}
          onStar={onStar}
          onDropMove={onDropMove}
          allowShareReviewLink={allowShareReviewLink}
          allowFileDrag={allowFileDrag}
        />
      )}
    </div>
  );
}
