"use client";

import { FolderTree, Clock, Users, Star, Trash2, Upload, Plus, File, FileText, FileImage, FileVideo, FileAudio } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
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
  onUpload: () => void;
  onCreateFolder: () => void;
  recentFiles?: RecentFile[];
  onOpenRecentFile?: (fileId: string) => void;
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
  onOpenRecentFile
}: DriveSidebarProps) {
  return (
    <aside className="w-[340px] h-full flex-shrink-0 p-3 pr-0 bg-[#fbfbfb]">
      {/* Sidebar Card */}
      <div className="h-full min-h-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        {/* Fixed top: Header, Actions, Your Files, Quick Access */}
        <div className="flex-shrink-0 overflow-hidden">
          <div className="px-4 pt-4 pb-3">
            <h1 className="text-lg font-semibold text-foreground">Storage</h1>
          </div>

          <div className="px-3 pb-3 flex items-center gap-2">
            {activeSection === 'my-drive' && (
              <Button
                variant="outline"
                onClick={onCreateFolder}
                className="h-10 gap-2 flex-1"
              >
                <Plus size={16} />
                New
              </Button>
            )}
            <Button
              variant="dark"
              onClick={onUpload}
              className="h-10 gap-2 flex-1"
            >
              <Upload size={16} />
              Upload
            </Button>
          </div>

          <div className="px-3 pb-2">
            <div className="mb-3">
              <div className="px-2 py-1.5">
                <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Your Files</span>
              </div>
              <div className="space-y-px">
                <button
                  onClick={() => onSectionChange('my-drive')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
                    activeSection === 'my-drive'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50"
                  )}
                >
                  <div className={cn(
                    "h-9 w-9 rounded-full flex items-center justify-center",
                    activeSection === 'my-drive' ? "bg-gray-200" : "bg-gray-100"
                  )}>
                    <FolderTree size={16} className="text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-[13px] block",
                      activeSection === 'my-drive' ? "font-medium text-foreground" : "text-foreground"
                    )}>
                      My Storage
                    </span>
                    <span className="text-[11px] text-muted-foreground/50">
                      Organized file structure
                    </span>
                  </div>
                </button>

                <button
                  onClick={() => onSectionChange('kloudboard-uploads')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
                    activeSection === 'kloudboard-uploads'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50"
                  )}
                >
                  <div className={cn(
                    "h-9 w-9 rounded-full flex items-center justify-center",
                    activeSection === 'kloudboard-uploads' ? "bg-gray-200" : "bg-gray-100"
                  )}>
                    <Upload size={16} className="text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-[13px] block",
                      activeSection === 'kloudboard-uploads' ? "font-medium text-foreground" : "text-foreground"
                    )}>
                      All Uploads
                    </span>
                    <span className="text-[11px] text-muted-foreground/50">
                      Quick uploads & attachments
                    </span>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <div className="px-2 py-1.5">
                <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Quick Access</span>
              </div>
              <div className="space-y-px">
                <button
                  onClick={() => onSectionChange('starred')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
                    activeSection === 'starred'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50"
                  )}
                >
                  <div className={cn(
                    "h-9 w-9 rounded-full flex items-center justify-center",
                    activeSection === 'starred' ? "bg-gray-200" : "bg-gray-100"
                  )}>
                    <Star size={16} className="text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-[13px] block",
                      activeSection === 'starred' ? "font-medium text-foreground" : "text-foreground"
                    )}>
                      Starred
                    </span>
                  </div>
                </button>

                <button
                  onClick={() => onSectionChange('shared')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
                    activeSection === 'shared'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50"
                  )}
                >
                  <div className={cn(
                    "h-9 w-9 rounded-full flex items-center justify-center",
                    activeSection === 'shared' ? "bg-gray-200" : "bg-gray-100"
                  )}>
                    <Users size={16} className="text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-[13px] block",
                      activeSection === 'shared' ? "font-medium text-foreground" : "text-foreground"
                    )}>
                      Shared
                    </span>
                  </div>
                </button>

                <button
                  onClick={() => onSectionChange('trash')}
                  className={cn(
                    "w-full flex items-center gap-3 py-2.5 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
                    activeSection === 'trash'
                      ? "bg-gray-100"
                      : "hover:bg-gray-50"
                  )}
                >
                  <div className={cn(
                    "h-9 w-9 rounded-full flex items-center justify-center",
                    activeSection === 'trash' ? "bg-gray-200" : "bg-gray-100"
                  )}>
                    <Trash2 size={16} className="text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-[13px] block",
                      activeSection === 'trash' ? "font-medium text-foreground" : "text-foreground"
                    )}>
                      Trash
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Recent section header - fixed, does not scroll */}
            <div className="px-2 py-1.5 pt-3">
              <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Recent</span>
            </div>
          </div>
        </div>

        {/* Scrollable: recent file list only, with visible scrollbar on the right */}
        <div
          className={cn(
            "flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1",
            "[scrollbar-gutter:stable]",
            "[scrollbar-width:thin] [scrollbar-color:theme(colors.gray.300)_transparent]",
            "[&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent",
            "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300",
            "[&::-webkit-scrollbar-thumb]:hover:bg-gray-400"
          )}
        >
          <div className="px-3 pb-4">
            <div className="space-y-px">
              {recentFiles.length === 0 ? (
                <div className="px-2 py-3 text-center">
                  <Clock size={20} className="mx-auto text-muted-foreground/30 mb-1.5" />
                  <p className="text-[11px] text-muted-foreground/50">No recent files</p>
                </div>
              ) : (
                recentFiles.map((file) => (
                  <button
                    key={file.id}
                    onClick={() => onOpenRecentFile?.(file.id)}
                    className="w-full flex items-center gap-2.5 py-2 px-2 rounded-lg text-left cursor-pointer transition-all duration-150 hover:bg-gray-50"
                  >
                    <div className="h-7 w-7 rounded-md bg-gray-100 flex items-center justify-center shrink-0">
                      {getFileIcon(file.mime_type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="text-[12px] text-foreground block truncate">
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
      </div>
    </aside>
  );
}
