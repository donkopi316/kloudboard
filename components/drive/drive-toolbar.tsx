"use client";

import {
  Grid3x3,
  List,
  ArrowUpDown,
  FolderPlus,
  Upload,
  X,
  ChevronRight,
  Home,
  Plus,
  FileText,
  Search,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ViewMode, SortBy, SortOrder } from "@/lib/types/drive.types";
import { cn } from "@/lib/utils";

interface DriveToolbarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  sortBy: SortBy;
  onSortByChange: (sort: SortBy) => void;
  sortOrder: SortOrder;
  onSortOrderChange: (order: SortOrder) => void;
  selectedCount: number;
  onClearSelection: () => void;
  onUpload: () => void;
  onCreateFolder: () => void;
  onCreateDocument?: () => void;
  onDownloadSelected?: () => void;
  onDeleteSelected?: () => void;
  folderPath?: { id: string; name: string }[];
  onNavigateToFolder?: (index: number) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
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
}: DriveToolbarProps) {
  return (
    <div className="flex flex-col border-b border-[#e2e5e9]">
      { }
      {folderPath.length > 0 && (
        <div className="flex items-center gap-1 px-6 py-2 text-sm border-b bg-muted/30">
          <button
            onClick={() => onNavigateToFolder?.(-1)}
            className="flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors"
          >
            <Home className="h-4 w-4" />
            <span>Drive</span>
          </button>
          {folderPath.map((folder, index) => (
            <div
              key={`${folder.id}-${index}`}
              className="flex items-center gap-1"
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
              <button
                onClick={() => onNavigateToFolder?.(index)}
                className={cn(
                  "hover:text-foreground transition-colors",
                  index === folderPath.length - 1
                    ? "text-foreground font-medium"
                    : "text-muted-foreground",
                )}
              >
                {folder.name}
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex h-14 items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-2">
          {selectedCount > 0 ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearSelection}
                className="h-9 gap-2"
              >
                <X className="h-4 w-4" />
                <span>{selectedCount} selected</span>
              </Button>
              <div className="h-6 w-px bg-border" />
              <Button
                variant="ghost"
                size="sm"
                className="h-9"
                onClick={onDownloadSelected}
              >
                Download
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-9 text-destructive hover:text-destructive"
                onClick={onDeleteSelected}
              >
                Delete
              </Button>
            </>
          ) : (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-[29px] gap-2 !rounded-[5px] border-[#E0E7ED] bg-white text-[#1A202C] hover:bg-gray-50 hover:border-gray-300 active:bg-gray-100 cursor-pointer shadow-none hover:shadow-none"
                  >
                    <Plus className="h-4 w-4 text-[#1A202C]" />
                    <span className="hidden sm:inline">New</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  <DropdownMenuItem onClick={onCreateFolder}>
                    <FolderPlus className="h-4 w-4 mr-2" />
                    New Folder
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onCreateDocument?.()}>
                    <FileText className="h-4 w-4 mr-2 text-blue-500" />
                    Document
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                size="sm"
                onClick={onUpload}
                className="h-[29px] gap-2 !rounded-[5px] border-0 bg-[#2563EB] text-white shadow-none hover:shadow-none hover:bg-[#1d4ed8] active:bg-[#1e40af]"
              >
                <Upload className="h-4 w-4 text-white" />
                <span className="hidden sm:inline">Upload</span>
              </Button>
            </>
          )}
        </div>

        { }
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C2CAD4]" />
          <Input
            type="text"
            placeholder="Search files..."
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            className="h-9 w-full pl-9 pr-8 bg-white border-[#E4E7EB] placeholder:text-[#C2CAD4] rounded-[5px] shadow-none"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange?.("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-[29px] gap-2 !rounded-[5px] border-[#E4E7EB] bg-white text-[#6B7280] hover:bg-gray-50 hover:border-gray-300 shadow-none hover:shadow-none"
              >
                <ArrowUpDown className="h-4 w-4 text-[#6B7280]" />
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
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="flex items-center rounded-[5px] border border-[#E4E7EB] overflow-hidden shadow-none">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onViewModeChange("grid")}
              className={cn(
                "h-[27px] w-[27px] rounded-r-none border-0 shadow-none hover:shadow-none",
                viewMode === "grid" ? "bg-[#F3F4F6]" : "bg-white",
              )}
            >
              <Grid3x3
                className={cn(
                  "h-4 w-4",
                  viewMode === "grid" ? "text-[#374151]" : "text-[#6B7280]",
                )}
              />
            </Button>
            <div className="h-6 w-px bg-[#E4E7EB]" />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onViewModeChange("list")}
              className={cn(
                "h-[27px] w-[27px] rounded-l-none border-0 shadow-none hover:shadow-none",
                viewMode === "list" ? "bg-[#F3F4F6]" : "bg-white",
              )}
            >
              <List
                className={cn(
                  "h-4 w-4",
                  viewMode === "list" ? "text-[#374151]" : "text-[#6B7280]",
                )}
              />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
