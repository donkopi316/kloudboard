"use client";

import { DriveFile, ViewMode } from "@/lib/types/drive.types";
import { DriveGridView } from "./drive-grid-view";
import { DriveListView } from "./drive-list-view";
import { EmptyState } from "./empty-state";
import { DriveSection } from "./drive-sidebar";

interface DriveContentProps {
  files: DriveFile[];
  viewMode: ViewMode;
  selectedItems: Set<string>;
  onSelectItem: (id: string) => void;
  onSelectAll: () => void;
  onOpenFolder: (folder: DriveFile) => void;
  onPreviewFile: (file: DriveFile) => void;
  onReviewFile?: (file: DriveFile) => void;
  onUpload: () => void;
  onCreateFolder: () => void;
  onDownload?: (file: DriveFile) => void;
  onRename?: (file: DriveFile) => void;
  onDelete?: (file: DriveFile) => void;
  onShare?: (file: DriveFile) => void;
  onMove?: (file: DriveFile) => void;
  section?: DriveSection;
}

export function DriveContent({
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
  onMove,
  section = 'my-drive',
}: DriveContentProps) {
  if (files.length === 0) {
    return (
      <div className="flex-1 overflow-auto">
        <EmptyState onUpload={onUpload} onCreateFolder={onCreateFolder} section={section} />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-5">
      {viewMode === "grid" ? (
        <DriveGridView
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
          onMove={onMove}
        />
      ) : (
        <DriveListView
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
          onMove={onMove}
        />
      )}
    </div>
  );
}
