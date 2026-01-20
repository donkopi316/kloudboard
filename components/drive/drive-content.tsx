"use client";

import { DriveFile, ViewMode } from "@/lib/types/drive.types";
import { DriveGridView } from "./drive-grid-view";
import { DriveListView } from "./drive-list-view";
import { EmptyState } from "./empty-state";

interface DriveContentProps {
  files: DriveFile[];
  viewMode: ViewMode;
  selectedItems: Set<string>;
  onSelectItem: (id: string) => void;
  onSelectAll: () => void;
  onOpenFolder: (id: string) => void;
  onPreviewFile: (file: DriveFile) => void;
  onUpload: () => void;
  onCreateFolder: () => void;
  onDownload?: (file: DriveFile) => void;
  onRename?: (file: DriveFile) => void;
  onDelete?: (file: DriveFile) => void;
  onShare?: (file: DriveFile) => void;
}

export function DriveContent({
  files,
  viewMode,
  selectedItems,
  onSelectItem,
  onSelectAll,
  onOpenFolder,
  onPreviewFile,
  onUpload,
  onCreateFolder,
  onDownload,
  onRename,
  onDelete,
  onShare,
}: DriveContentProps) {
  if (files.length === 0) {
    return (
      <div className="flex-1 overflow-auto">
        <EmptyState onUpload={onUpload} onCreateFolder={onCreateFolder} />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-4">
      {viewMode === "grid" ? (
        <DriveGridView
          files={files}
          selectedItems={selectedItems}
          onSelectItem={onSelectItem}
          onOpenFolder={onOpenFolder}
          onPreviewFile={onPreviewFile}
          onDownload={onDownload}
          onRename={onRename}
          onDelete={onDelete}
          onShare={onShare}
        />
      ) : (
        <DriveListView
          files={files}
          selectedItems={selectedItems}
          onSelectItem={onSelectItem}
          onSelectAll={onSelectAll}
          onOpenFolder={onOpenFolder}
          onPreviewFile={onPreviewFile}
        />
      )}
    </div>
  );
}
