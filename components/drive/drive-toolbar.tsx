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
        <div className="flex items-center gap-3">
          {selectedCount > 0 ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearSelection}
                className="h-9 gap-2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
                <span>{selectedCount} selected</span>
              </Button>
              <div className="h-6 w-px bg-[#E4E7EB]" />
              {showDownloadSelected && onDownloadSelected && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9"
                  onClick={onDownloadSelected}
                >
                  Download
                </Button>
              )}
              {onDeleteSelected && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 text-destructive hover:text-destructive"
                  onClick={onDeleteSelected}
                >
                  Delete
                </Button>
              )}
            </>
          ) : (
            <>
              {showNewButton && (onCreateFolder || onCreateDocument) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 gap-2 border-[#E4E7EB]"
                    >
                      <Plus className="h-4 w-4" />
                      <span className="hidden sm:inline">New</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    {onUpload && (
                      <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setTimeout(onUpload, 0); }}>
                        <Upload className="h-4 w-4 mr-2" />
                        Upload File
                      </DropdownMenuItem>
                    )}
                    {onCreateFolder && (
                      <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setTimeout(onCreateFolder, 0); }}>
                        <FolderPlus className="h-4 w-4 mr-2" />
                        New Folder
                      </DropdownMenuItem>
                    )}
                    {onCreateDocument && (
                      <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setTimeout(onCreateDocument, 0); }}>
                        <FileText className="h-4 w-4 mr-2 text-blue-500" />
                        Document
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {onUpload && !showNewButton && (
                <Button
                  size="sm"
                  onClick={onUpload}
                  className="h-9 gap-2 bg-gray-900 text-white hover:bg-gray-800"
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

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              placeholder="Search files..."
              className="h-9 w-48 pl-8 text-sm border-[#E4E7EB]"
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-2 border-[#E4E7EB]"
              >
                <ArrowUpDown className="h-4 w-4" />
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

          <div className="flex items-center rounded-md border border-[#E4E7EB] overflow-hidden">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onViewModeChange("grid")}
              className={cn(
                "h-9 w-9 rounded-none",
                viewMode === "grid" ? "bg-gray-100" : "bg-white hover:bg-gray-50",
              )}
            >
              <Grid3x3
                className={cn(
                  "h-4 w-4",
                  viewMode === "grid" ? "text-gray-900" : "text-muted-foreground",
                )}
              />
            </Button>
            <div className="h-5 w-px bg-[#E4E7EB]" />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onViewModeChange("list")}
              className={cn(
                "h-9 w-9 rounded-none",
                viewMode === "list" ? "bg-gray-100" : "bg-white hover:bg-gray-50",
              )}
            >
              <List
                className={cn(
                  "h-4 w-4",
                  viewMode === "list" ? "text-gray-900" : "text-muted-foreground",
                )}
              />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
