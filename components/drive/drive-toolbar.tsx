"use client";

import {
  Grid3x3,
  List,
  ArrowUpDown,
  FolderPlus,
  Upload,
  X,
  Plus,
  FileText,
  FileUp,
  FolderUp,
  MessageCircle,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ViewMode, SortBy, SortOrder } from "@/lib/types/drive.types";
import { cn } from "@/lib/utils";
import type { DriveSection } from "./drive-sidebar";

interface DriveToolbarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  sortBy: SortBy;
  onSortByChange: (sort: SortBy) => void;
  sortOrder: SortOrder;
  onSortOrderChange: (order: SortOrder) => void;
  selectedCount: number;
  onClearSelection: () => void;
  onUpload?: () => void;
  onUploadFolder?: () => void;
  onUploadForReview?: () => void;
  onCreateFolder?: () => void;
  onCreateDocument?: () => void;
  onDownloadSelected?: () => void;
  onDeleteSelected?: () => void;
  folderPath?: { id: string; name: string }[];
  onNavigateToFolder?: (index: number) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  showNewButton?: boolean;
  showDownloadSelected?: boolean;
  section?: DriveSection;
  onEmptyTrash?: () => void;
  isEmptyingTrash?: boolean;
}

export function DriveToolbar({
  viewMode,
  onViewModeChange,
  sortBy,
  onSortByChange,
  sortOrder,
  onSortOrderChange,
  selectedCount,
  onClearSelection,
  onUpload,
  onUploadFolder,
  onUploadForReview,
  onCreateFolder,
  onCreateDocument,
  onDownloadSelected,
  onDeleteSelected,
  folderPath = [],
  onNavigateToFolder,
  searchQuery = "",
  onSearchChange,
  showNewButton = true,
  showDownloadSelected = true,
  section,
  isEmptyingTrash,
  onEmptyTrash,
}: DriveToolbarProps) {
  return (
    <div className="flex flex-col border-b border-[#E4E7EB]">
      <div className="flex h-14 items-center justify-between gap-4 px-5">
        <div className="flex items-center gap-2">
          {selectedCount > 0 ? (
            <>
              <Button
                size="sm"
                onClick={onClearSelection}
                className="h-8 gap-2 bg-gray-900 text-white hover:bg-gray-800"
              >
                <X className="h-4 w-4" />
                <span className="font-medium">{selectedCount} selected</span>
              </Button>
              {showDownloadSelected && onDownloadSelected && (
                <Button
                  size="sm"
                  onClick={onDownloadSelected}
                  className="h-8 bg-gray-100 text-gray-800 hover:bg-gray-200 font-medium shadow-none"
                >
                  Download
                </Button>
              )}
              {onDeleteSelected && (
                <Button
                  size="sm"
                  onClick={onDeleteSelected}
                  className="h-8 bg-red-50 text-red-600 hover:bg-red-100 font-medium shadow-none"
                >
                  Delete
                </Button>
              )}
            </>
          ) : (
            <>
              {showNewButton && (onCreateFolder || onCreateDocument || onUpload) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="sm"
                      className="h-9 gap-2 bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
                    >
                      <Plus className="h-4 w-4" />
                      <span className="hidden sm:inline">New</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    {onCreateFolder && (
                      <DropdownMenuItem onSelect={() => onCreateFolder()}>
                        <FolderPlus className="h-4 w-4 mr-3 text-gray-500" />
                        New folder
                      </DropdownMenuItem>
                    )}
                    {(onUpload || onUploadFolder) && onCreateFolder && <DropdownMenuSeparator />}
                    {onUpload && (
                      <DropdownMenuItem onSelect={() => onUpload()}>
                        <FileUp className="h-4 w-4 mr-3 text-gray-500" />
                        File upload
                      </DropdownMenuItem>
                    )}
                    {onUploadFolder && (
                      <DropdownMenuItem onSelect={() => onUploadFolder()}>
                        <FolderUp className="h-4 w-4 mr-3 text-gray-500" />
                        Folder upload
                      </DropdownMenuItem>
                    )}
                    {(onCreateDocument || onUploadForReview) && (onUpload || onUploadFolder || onCreateFolder) && (
                      <DropdownMenuSeparator />
                    )}
                    {onCreateDocument && (
                      <DropdownMenuItem onSelect={() => onCreateDocument()}>
                        <FileText className="h-4 w-4 mr-3 text-blue-500" />
                        Document
                      </DropdownMenuItem>
                    )}
                    {onUploadForReview && (
                      <DropdownMenuItem onSelect={() => onUploadForReview()}>
                        <MessageCircle className="h-4 w-4 mr-3 text-gray-500" />
                        Review asset
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {onUpload && !showNewButton && (
                <Button
                  size="sm"
                  onClick={onUpload}
                  className="h-9 gap-2 bg-gray-900 text-white hover:bg-gray-800 shadow-sm"
                >
                  <Upload className="h-4 w-4" />
                  <span className="hidden sm:inline">Upload</span>
                </Button>
              )}
              {section === "trash" && onEmptyTrash && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 border-destructive/30 text-destructive hover:text-destructive hover:bg-destructive/5"
                  onClick={onEmptyTrash}
                  disabled={isEmptyingTrash}
                >
                  {isEmptyingTrash ? "Emptying…" : "Empty Trash"}
                </Button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="group relative h-9 w-64 rounded-lg border border-gray-200 bg-gray-50/80 transition-all duration-150 focus-within:border-gray-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-gray-900/[0.04]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 transition-colors group-focus-within:text-gray-500" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              placeholder="Search files..."
              className="h-full w-full border-0 bg-transparent pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-9 gap-1.5 rounded-lg border border-gray-200 bg-white px-3 font-medium text-gray-700 shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-gray-500" />
                <span className="hidden sm:inline">Sort</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => onSortByChange("name")}>
                Name {sortBy === "name" && "✓"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSortByChange("modified")}>
                Last modified {sortBy === "modified" && "✓"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSortByChange("size")}>
                Size {sortBy === "size" && "✓"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSortByChange("type")}>
                Type {sortBy === "type" && "✓"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onSortOrderChange("asc")}>
                Ascending {sortOrder === "asc" && "✓"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSortOrderChange("desc")}>
                Descending {sortOrder === "desc" && "✓"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="flex h-9 items-center gap-0.5 rounded-lg border border-gray-200 bg-gray-100/80 p-0.5">
            <button
              type="button"
              onClick={() => onViewModeChange("grid")}
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              className={cn(
                "flex h-7 w-8 items-center justify-center rounded-md transition-all duration-150",
                viewMode === "grid"
                  ? "bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.06),0_0_0_1px_rgba(0,0,0,0.04)]"
                  : "text-gray-500 hover:text-gray-800",
              )}
            >
              <Grid3x3 className="h-4 w-4" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("list")}
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              className={cn(
                "flex h-7 w-8 items-center justify-center rounded-md transition-all duration-150",
                viewMode === "list"
                  ? "bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.06),0_0_0_1px_rgba(0,0,0,0.04)]"
                  : "text-gray-500 hover:text-gray-800",
              )}
            >
              <List className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
