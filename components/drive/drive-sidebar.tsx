"use client";

import { useState, useRef } from "react";
import { FolderTree, Clock, Users, Star, Trash2, Upload, File, FileText, FileImage, FileVideo, FileAudio, FolderInput, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DriveFile } from "@/lib/types/drive.types";

export type DriveSection = 'my-drive' | 'kloudboard-uploads' | 'starred' | 'shared' | 'trash';

interface RecentFile {
  id: string;
  name: string;
  mime_type?: string;
  opened_at: string;
}

interface DriveSidebarProps {
  activeSection: DriveSection;
  onSectionChange: (section: DriveSection) => void;
  onUpload?: () => void;
  onCreateFolder?: () => void;
  recentFiles?: RecentFile[];
  onOpenRecentFile?: (fileId: string) => void;
  onDropToRoot?: (fileId: string) => void;
  onDropToTrash?: (fileId: string) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
}

function getFileIcon(mimeType?: string) {
  if (mimeType?.startsWith("image/")) return <FileImage size={14} className="text-muted-foreground" />;
  if (mimeType?.startsWith("video/")) return <FileVideo size={14} className="text-muted-foreground" />;
  if (mimeType?.startsWith("audio/")) return <FileAudio size={14} className="text-muted-foreground" />;
  if (mimeType?.includes("document") || mimeType?.includes("pdf") || mimeType?.includes("text")) {
    return <FileText size={14} className="text-muted-foreground" />;
  }
  return <File size={14} className="text-muted-foreground" />;
}

function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function DriveSidebar({
  activeSection,
  onSectionChange,
  onUpload,
  onCreateFolder,
  recentFiles = [],
  onOpenRecentFile,
  onDropToRoot,
  onDropToTrash,
  searchQuery,
  onSearchChange,
}: DriveSidebarProps) {
  const [dragOverSection, setDragOverSection] = useState<string | null>(null);
  const dragLeaveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const makeDropProps = (sectionKey: string) => {
    if (!onDropToRoot) return {};
    return {
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (dragLeaveTimeout.current) {
          clearTimeout(dragLeaveTimeout.current);
          dragLeaveTimeout.current = null;
        }
        setDragOverSection(sectionKey);
      },
      onDragLeave: () => {
        dragLeaveTimeout.current = setTimeout(() => setDragOverSection(null), 50);
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        setDragOverSection(null);
        const fileId = e.dataTransfer.getData("text/plain");
        if (fileId) onDropToRoot(fileId);
      },
    };
  };

  return (
    <aside className="w-[340px] h-full flex-shrink-0 p-3 pr-0 bg-[#fbfbfb]">
      {/* Sidebar Card */}
      <div className="h-full min-h-0 flex flex-col bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
        <ScrollArea className="flex-1 min-h-0">
            <div className="px-3 pt-3 pb-1">
              <div className="group relative h-9 rounded-lg border border-gray-200 bg-gray-50/80 transition-all duration-150 focus-within:border-gray-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-gray-900/[0.04]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 transition-colors group-focus-within:text-gray-500" />
                <input
                  type="search"
                  value={searchQuery ?? ""}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  placeholder="Search files..."
                  className="h-full w-full rounded-lg border-0 bg-transparent pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none"
                />
              </div>
            </div>
          <div className="px-3 pb-4">
            {/* Main Storage Sections */}
            <div className="mb-3">
              <div className="px-2 py-1.5">
                <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Your Files</span>
              </div>
              <div className="space-y-px">
                <button
                  onClick={() => onSectionChange('my-drive')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-3 rounded-xl text-left cursor-pointer transition-all duration-75",
                    activeSection === 'my-drive'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50",
                    dragOverSection === 'my-drive' && "ring-2 ring-primary/40 bg-primary/[0.08] border border-dashed border-primary/30 shadow-sm"
                  )}
                  {...makeDropProps('my-drive')}
                >
                  {dragOverSection === 'my-drive' ? (
                    <FolderInput size={16} className="flex-shrink-0 text-primary animate-pulse" />
                  ) : (
                    <FolderTree size={16} className={cn("flex-shrink-0", activeSection === 'my-drive' ? "text-gray-700" : "text-gray-400")} />
                  )}
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-[13px] block leading-tight",
                      dragOverSection === 'my-drive' ? "font-medium text-primary" : activeSection === 'my-drive' ? "font-medium text-gray-900" : "text-gray-700"
                    )}>
                      {dragOverSection === 'my-drive' ? "Move here" : "My Storage"}
                    </span>
                    <span className={cn("text-[11px] block leading-tight mt-0.5", dragOverSection === 'my-drive' ? "text-primary/60" : activeSection === 'my-drive' ? "text-gray-500" : "text-gray-400")}>
                      {dragOverSection === 'my-drive' ? "Drop to move to root" : "Organized file structure"}
                    </span>
                  </div>
                </button>

                <button
                  onClick={() => onSectionChange('kloudboard-uploads')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-3 rounded-xl text-left cursor-pointer transition-all duration-75",
                    activeSection === 'kloudboard-uploads'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50",
                    dragOverSection === 'kloudboard-uploads' && "ring-2 ring-primary/40 bg-primary/[0.08] border border-dashed border-primary/30 shadow-sm"
                  )}
                  {...makeDropProps('kloudboard-uploads')}
                >
                  {dragOverSection === 'kloudboard-uploads' ? (
                    <FolderInput size={16} className="flex-shrink-0 text-primary animate-pulse" />
                  ) : (
                    <Upload size={16} className={cn("flex-shrink-0", activeSection === 'kloudboard-uploads' ? "text-gray-700" : "text-gray-400")} />
                  )}
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-[13px] block leading-tight",
                      dragOverSection === 'kloudboard-uploads' ? "font-medium text-primary" : activeSection === 'kloudboard-uploads' ? "font-medium text-gray-900" : "text-gray-700"
                    )}>
                      {dragOverSection === 'kloudboard-uploads' ? "Move here" : "All Uploads"}
                    </span>
                    <span className={cn("text-[11px] block leading-tight mt-0.5", dragOverSection === 'kloudboard-uploads' ? "text-primary/60" : activeSection === 'kloudboard-uploads' ? "text-gray-500" : "text-gray-400")}>
                      {dragOverSection === 'kloudboard-uploads' ? "Drop to move to root" : "Quick uploads & attachments"}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Quick Access Section - Starred, Shared, Trash */}
            <div className="mb-3">
              <div className="px-2 py-1.5">
                <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Quick Access</span>
              </div>
              <div className="space-y-px">
                <button
                  onClick={() => onSectionChange('starred')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-3 rounded-xl text-left cursor-pointer transition-all duration-75",
                    activeSection === 'starred'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50"
                  )}
                >
                  <Star size={16} className={cn("flex-shrink-0", activeSection === 'starred' ? "text-gray-700" : "text-gray-400")} />
                  <span className={cn(
                    "text-[13px]",
                    activeSection === 'starred' ? "font-medium text-gray-900" : "text-gray-700"
                  )}>
                    Starred
                  </span>
                </button>

                <button
                  onClick={() => onSectionChange('shared')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-3 rounded-xl text-left cursor-pointer transition-all duration-75",
                    activeSection === 'shared'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50"
                  )}
                >
                  <Users size={16} className={cn("flex-shrink-0", activeSection === 'shared' ? "text-gray-700" : "text-gray-400")} />
                  <span className={cn(
                    "text-[13px]",
                    activeSection === 'shared' ? "font-medium text-gray-900" : "text-gray-700"
                  )}>
                    Shared
                  </span>
                </button>

                <button
                  onClick={() => onSectionChange('trash')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-3 rounded-xl text-left cursor-pointer transition-all duration-150",
                    activeSection === 'trash'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50",
                    dragOverSection === 'trash' && "ring-2 ring-red-400/60 bg-red-50 border border-dashed border-red-300 shadow-md scale-[1.02]"
                  )}
                  onDragOver={(e) => {
                    if (!onDropToTrash) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragLeaveTimeout.current) {
                      clearTimeout(dragLeaveTimeout.current);
                      dragLeaveTimeout.current = null;
                    }
                    setDragOverSection('trash');
                  }}
                  onDragLeave={() => {
                    dragLeaveTimeout.current = setTimeout(() => setDragOverSection(null), 50);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverSection(null);
                    const fileId = e.dataTransfer.getData("text/plain");
                    if (fileId && onDropToTrash) onDropToTrash(fileId);
                  }}
                >
                  <Trash2 size={16} className={cn(
                    "flex-shrink-0 transition-colors",
                    dragOverSection === 'trash' ? "text-red-500 animate-pulse" : activeSection === 'trash' ? "text-gray-700" : "text-gray-400"
                  )} />
                  <span className={cn(
                    "text-[13px] transition-colors",
                    dragOverSection === 'trash' ? "font-semibold text-red-600" : activeSection === 'trash' ? "font-medium text-gray-900" : "text-gray-700"
                  )}>
                    {dragOverSection === 'trash' ? "Drop to delete" : "Trash"}
                  </span>
                </button>
              </div>
            </div>

            {/* Recent Files Section */}
            <div>
              <div className="px-2 py-1.5">
                <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Recent</span>
              </div>
              <div className="space-y-px">
                {recentFiles.length === 0 ? (
                  <div className="px-2 py-3 text-center">
                    <Clock size={20} className="mx-auto text-muted-foreground/30 mb-1.5" />
                    <p className="text-[11px] text-muted-foreground/50">No recent files at the moment</p>
                  </div>
                ) : (
                  recentFiles.map((file) => (
                    <button
                      key={file.id}
                      onClick={() => onOpenRecentFile?.(file.id)}
                      className="w-full flex items-center gap-2.5 py-2 px-2 rounded-lg text-left cursor-pointer transition-all duration-75 hover:bg-gray-50"
                    >
                      <div className="h-7 w-7 rounded-md bg-gray-100 flex items-center justify-center flex-shrink-0">
                        {getFileIcon(file.mime_type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <span
                          className="text-[12px] text-foreground block overflow-hidden text-ellipsis whitespace-nowrap max-w-[190px]"
                          title={file.name}
                        >
                          {file.name}
                        </span>
                        <span className="text-[10px] text-muted-foreground/60">
                          {formatRelativeTime(file.opened_at)}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </ScrollArea>
      </div>
    </aside>
  );
}
