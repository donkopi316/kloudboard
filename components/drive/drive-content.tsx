"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Upload, FolderPlus } from "lucide-react";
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

/* ------------------------------------------------------------------ */
/*  Background context menu (right-click on empty space)              */
/* ------------------------------------------------------------------ */

interface ContextMenuState {
  x: number;
  y: number;
}

function BackgroundContextMenu({
  position,
  onClose,
  onUpload,
  onCreateFolder,
}: {
  position: ContextMenuState;
  onClose: () => void;
  onUpload?: () => void;
  onCreateFolder?: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on outside click or scroll
  useEffect(() => {
    function handleClose(e: MouseEvent | Event) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handleClose);
    document.addEventListener("scroll", onClose, true);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClose);
      document.removeEventListener("scroll", onClose, true);
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  // Adjust position so menu stays within viewport
  useEffect(() => {
    if (!menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (rect.right > vw) {
      menuRef.current.style.left = `${vw - rect.width - 8}px`;
    }
    if (rect.bottom > vh) {
      menuRef.current.style.top = `${vh - rect.height - 8}px`;
    }
  }, [position]);

  const hasItems = onUpload || onCreateFolder;
  if (!hasItems) return null;

  return createPortal(
    <div
      ref={menuRef}
      className="fixed z-50 min-w-[160px] rounded-md border border-[#E4E7EB] bg-white py-1 shadow-md animate-in fade-in-0 zoom-in-95"
      style={{ left: position.x, top: position.y }}
    >
      {onUpload && (
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
          onClick={() => { onClose(); onUpload(); }}
        >
          <Upload className="h-4 w-4 text-gray-500" />
          Upload File
        </button>
      )}
      {onCreateFolder && (
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
          onClick={() => { onClose(); onCreateFolder(); }}
        >
          <FolderPlus className="h-4 w-4 text-gray-500" />
          New Folder
        </button>
      )}
    </div>,
    document.body,
  );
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
  const [bgMenu, setBgMenu] = useState<ContextMenuState | null>(null);

  const closeBgMenu = useCallback(() => setBgMenu(null), []);

  /** Only show the context menu when right-clicking on empty space,
   *  not on a file row / card. We walk up the DOM from the click
   *  target and bail out if any ancestor (up to the container) is
   *  marked as a drive item. */
  const handleContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!onUpload && !onCreateFolder) return;
      // Walk up from the click target to the container — if we hit an
      // element marked [data-drive-item] it means the user clicked on
      // a file/folder, so we let the row's own context menu handle it.
      let el = e.target as HTMLElement | null;
      while (el && el !== e.currentTarget) {
        if (el.hasAttribute("data-drive-item")) return;
        el = el.parentElement;
      }
      e.preventDefault();
      setBgMenu({ x: e.clientX, y: e.clientY });
    },
    [onUpload, onCreateFolder],
  );

  if (files.length === 0) {
    return (
      <div
        className="flex-1 flex overflow-auto"
        onContextMenu={handleContextMenu}
      >
        {bgMenu && (
          <BackgroundContextMenu
            position={bgMenu}
            onClose={closeBgMenu}
            onUpload={onUpload}
            onCreateFolder={onCreateFolder}
          />
        )}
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
    <div
      className="flex-1 overflow-auto p-5"
      onContextMenu={handleContextMenu}
    >
      {bgMenu && (
        <BackgroundContextMenu
          position={bgMenu}
          onClose={closeBgMenu}
          onUpload={onUpload}
          onCreateFolder={onCreateFolder}
        />
      )}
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
