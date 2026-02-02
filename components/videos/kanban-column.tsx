"use client";

import { useState, useRef, useEffect } from "react";
import { useDroppable } from "@dnd-kit/core";
import { KanbanStage } from "@/lib/types/video.types";
import { SortableVideoCard } from "./VideoCard";
import { Circle, Plus, MoreHorizontal, Pencil, Check, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface Video {
  id: string;
  title: string;
  description?: string;
  status: string;
  due_date?: string;
  template?: {
    id: string;
    name: string;
    color: string;
  };
  script?: {
    id: string;
    title: string;
  };
  checklist_stats: {
    total: number;
    completed: number;
  };
  financial_summary: {
    income: number;
    expenses: number;
    net: number;
  };
  attachments?: Array<{
    id: string;
    file_url: string;
    file_type?: string;
  }>;
  assignees?: Array<{
    id: string;
    user?: {
      id: string;
      email: string;
      full_name?: string;
      avatar_url?: string;
    };
  }>;
}

interface Stage {
  id: string;
  name: string;
}

interface KanbanColumnProps {
  projectId?: string;
  stage: KanbanStage;
  videos: Video[];
  allStages?: Stage[];
  onVideoClick: (videoId: string) => void;
  onAddItem?: () => void;
  onRename?: (newName: string) => void;
  onDelete?: () => void;
  onVideoStatusChange?: (videoId: string, newStatus: string) => void;
  isDragging?: boolean;
  activeVideo?: Video | null;
}

// Ghost card placeholder - empty shell matching card dimensions
function GhostCard({ video }: { video: Video }) {
  const hasImages = video.attachments?.some(a =>
    a.file_type === 'image' || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(a.file_url)
  );
  const hasMetadata = video.due_date || (video.checklist_stats?.total > 0);

  return (
    <div className="bg-gray-100/60 border-2 border-dashed border-gray-200 rounded-xl min-h-[100px]">
      <div className="px-3 py-3">
        {/* Row 1: Mimics title row height */}
        <div className="flex items-start gap-2">
          <div className="w-[14px] h-[14px] rounded-full bg-gray-200/70 mt-[3px] flex-shrink-0" />
          <div className="flex-1 min-w-0 h-[18px] bg-gray-200/50 rounded" />
          {hasImages ? (
            <div className="w-8 h-8 rounded-lg bg-gray-200/70 flex-shrink-0" />
          ) : video.assignees && video.assignees.length > 0 ? (
            <div className="w-5 h-5 rounded-full bg-gray-200/70 flex-shrink-0" />
          ) : null}
        </div>
        {/* Row 2: Mimics metadata row height */}
        {hasMetadata && (
          <div className="h-[14px] mt-3 ml-[22px] w-20 bg-gray-200/50 rounded" />
        )}
      </div>
    </div>
  );
}

export function KanbanColumn({ projectId, stage, videos, allStages, onVideoClick, onAddItem, onRename, onDelete, onVideoStatusChange, isDragging, activeVideo }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: stage.name,
  });

  // Check if the dragged card is from this column
  const isDraggedFromThisColumn = activeVideo && videos.some(v => v.id === activeVideo.id);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(stage.name);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleSubmit = () => {
    const trimmedName = editName.trim();
    if (trimmedName && trimmedName !== stage.name && onRename) {
      onRename(trimmedName);
    } else {
      setEditName(stage.name);
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === "Escape") {
      setEditName(stage.name);
      setIsEditing(false);
    }
  };

  const [isColumnHovered, setIsColumnHovered] = useState(false);

  return (
    <div
      ref={setNodeRef}
      className="flex flex-col w-[340px] flex-shrink-0"
      onMouseEnter={() => setIsColumnHovered(true)}
      onMouseLeave={() => setIsColumnHovered(false)}
    >
      {/* Column header - Linear style */}
      <div className="flex items-center gap-1.5 mb-2.5 group">
        <Circle className="h-[14px] w-[14px] text-gray-400 flex-shrink-0 stroke-[2]" />

        {isEditing ? (
          <div className="flex items-center gap-1">
            <input
              ref={inputRef}
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={() => {
                setEditName(stage.name);
                setIsEditing(false);
              }}
              className="text-[13px] font-medium text-gray-900 bg-white border-2 border-gray-900 rounded px-2 py-1 outline-none min-w-0 w-auto shadow-sm"
            />
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleSubmit();
              }}
              className="p-1.5 bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors"
              title="Save"
            >
              <Check className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <span
            className="text-[13px] font-medium text-gray-700 cursor-pointer hover:text-gray-900"
            onClick={() => setIsEditing(true)}
          >
            {stage.name}
          </span>
        )}

        {/* Pencil icon - shows on hover */}
        {!isEditing && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="p-0.5 text-gray-400 hover:text-gray-600 transition-colors opacity-0 group-hover:opacity-100"
          >
            <Pencil className="h-[12px] w-[12px]" />
          </button>
        )}

        {/* Right side actions - count + menu */}
        <div className="flex items-center gap-1.5 ml-auto">
          <span className="text-[11px] text-gray-400 tabular-nums opacity-0 group-hover:opacity-100 transition-opacity">
            {videos.length}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="p-1 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors opacity-0 group-hover:opacity-100"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => setIsEditing(true)}>
                <Pencil className="h-4 w-4 mr-2" />
                Rename column
              </DropdownMenuItem>
              {onAddItem && (
                <DropdownMenuItem onClick={onAddItem}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add item
                </DropdownMenuItem>
              )}
              {onDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setShowDeleteDialog(true)}
                    className="text-red-600 focus:text-red-600 focus:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete column
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Cards container */}
      <div
        className={`flex-1 space-y-1.5 min-h-[200px] rounded-lg transition-colors duration-150 ${
          isOver && !isDraggedFromThisColumn ? "bg-gray-50" : ""
        }`}
      >
        {videos.map((video) => (
          <SortableVideoCard
            key={video.id}
            projectId={projectId}
            video={video}
            onClick={() => onVideoClick(video.id)}
            stages={allStages}
            onStatusChange={(newStatus) => onVideoStatusChange?.(video.id, newStatus)}
          />
        ))}

        {/* Drop placeholder - ghost card showing where it will land */}
        {isOver && isDragging && !isDraggedFromThisColumn && activeVideo && (
          <GhostCard video={activeVideo} />
        )}

        {videos.length === 0 && !isOver && (
          <div className="flex flex-col items-center justify-center py-8 px-4">
            <div className="h-8 w-8 rounded-lg bg-gray-100 flex items-center justify-center mb-2">
              <Circle className="h-4 w-4 text-gray-300" />
            </div>
            <span className="text-[11px] text-gray-400 text-center">No items yet</span>
          </div>
        )}

        {/* Add item button at bottom - shows on column hover */}
        {onAddItem && (
          <button
            type="button"
            onClick={onAddItem}
            className={`w-full mt-3 py-2.5 rounded-xl border border-dashed border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 flex items-center justify-center gap-1.5 transition-all ${
              isColumnHovered ? "opacity-100" : "opacity-0"
            }`}
          >
            <Plus className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-[11px] text-gray-400 font-medium">Add item</span>
          </button>
        )}
      </div>

      {/* Delete confirmation dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete column</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{stage.name}"? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                onDelete?.();
                setShowDeleteDialog(false);
              }}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
