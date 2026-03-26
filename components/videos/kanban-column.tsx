"use client";

import { useState, useRef, useEffect, memo } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { KanbanStage } from "@/lib/types/video.types";
import { SortableVideoCard } from "./VideoCard";
import { Plus, MoreHorizontal, Pencil, Check, Trash2, GripVertical, Loader2 } from "lucide-react";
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
  kanban_stage_id?: string | null;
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
  onVideoClick: (video: Video) => void;
  onAddItem?: (stageName: string) => void;
  /** Resolves true when the backend persisted the new name */
  onRename?: (newName: string) => Promise<boolean>;
  onDelete?: () => void;
  onVideoStatusChange?: (
    videoId: string,
    newStatus: string,
    targetStageId?: string,
  ) => void;
  onVideoComplete?: (videoId: string) => void;
  onVideoDelete?: (videoId: string) => void;
  isDragging?: boolean;
  activeVideo?: Video | null;
  isHighlighted?: boolean;
  canManageStages?: boolean;
}

// Ghost card placeholder - clean drop target indicator
function GhostCard({
  video,
  isEmptyColumnDrop,
}: {
  video: Video;
  /** Match dashed "Add item" min height so empty columns do not jump when dragging over */
  isEmptyColumnDrop?: boolean;
}) {
  const hasImages = video.attachments?.some(a =>
    a.file_type === 'image' || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(a.file_url)
  );

  const minHeightClass = hasImages
    ? "min-h-[180px]"
    : isEmptyColumnDrop
      ? "min-h-[100px]"
      : "min-h-[72px]";

  return (
    <div
      className={`w-full rounded-xl border border-dashed border-blue-300/60 bg-blue-50/30 transition-all ${minHeightClass}`}
    />
  );
}

const DEFAULT_STAGE_COLOR = "#6b7280";

function StageColorDot({ color }: { color: string }) {
  const bg = color?.trim() || DEFAULT_STAGE_COLOR;
  return (
    <div
      className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/10"
      style={{ backgroundColor: bg }}
      title="Column color"
      aria-hidden
    />
  );
}

function KanbanColumnInner({ projectId, stage, videos, allStages, onVideoClick, onAddItem, onRename, onDelete, onVideoStatusChange, onVideoComplete, onVideoDelete, isDragging, activeVideo, isHighlighted, canManageStages }: KanbanColumnProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isColumnDragging,
    isOver,
  } = useSortable({
    id: `column::${stage.id}`,
    data: { type: "column", stage },
  });

  const columnStyle = {
    transform: CSS.Transform.toString(transform ? { ...transform, scaleX: 1, scaleY: 1 } : null),
    transition,
  };

  // Check if the dragged card is from this column
  const isDraggedFromThisColumn = activeVideo && videos.some(v => v.id === activeVideo.id);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(stage.name);
  const [isRenameSaving, setIsRenameSaving] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const headerEditRef = useRef<HTMLDivElement>(null);
  /** True during pointer path to Save — blur often fires with relatedTarget=null before mousedown. */
  const commitIntentRef = useRef(false);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      commitIntentRef.current = false;
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  useEffect(() => {
    if (!isEditing) setEditName(stage.name);
  }, [stage.name, isEditing]);

  const handleSubmit = async () => {
    commitIntentRef.current = false;
    const trimmedName = editName.trim();
    if (trimmedName && trimmedName !== stage.name && canManageStages && onRename) {
      setIsRenameSaving(true);
      try {
        const ok = await onRename(trimmedName);
        if (ok) setIsEditing(false);
      } finally {
        setIsRenameSaving(false);
      }
    } else {
      setEditName(stage.name);
      setIsEditing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!isRenameSaving) void handleSubmit();
    } else if (e.key === "Escape") {
      if (isRenameSaving) return;
      setEditName(stage.name);
      setIsEditing(false);
    }
  };

  const [isColumnHovered, setIsColumnHovered] = useState(false);

  if (isColumnDragging) {
    return (
      <div ref={setNodeRef} style={columnStyle} className="px-3 flex-shrink-0 self-stretch">
        <div className="flex flex-col w-[340px] rounded-xl px-2.5 py-2.5 bg-blue-50/60 ring-2 ring-blue-400 ring-inset">
          {/* Header */}
          <div className="flex items-center gap-1.5 mb-2.5">
            <StageColorDot color={stage.color} />
            <span className="text-[13px] font-medium text-blue-600">
              {stage.name}
            </span>
            <span className="ml-auto text-[11px] text-blue-400 tabular-nums">
              {videos.length}
            </span>
          </div>
          {/* Cards - rendered with reduced opacity */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 opacity-50">
            {videos.map((video) => (
              <SortableVideoCard
                key={video.id}
                projectId={projectId}
                video={video}
                onClick={() => { }}
                stages={allStages}
              />
            ))}
            {videos.length === 0 && (
              <div className="flex items-center justify-center min-h-[100px] rounded-xl border border-dashed border-blue-200 bg-blue-50/30">
                <span className="text-[11px] text-blue-400">No cards</span>
              </div>
            )}
          </div>
          {/* Add card button */}
          {onAddItem && (
            <div className="mt-2 w-full py-2 rounded-lg flex items-center justify-center gap-1.5 text-blue-400 opacity-50">
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span className="text-[12px] font-medium">Add card</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div ref={setNodeRef} style={columnStyle} className="px-3 flex-shrink-0 self-stretch">
      <div
        className={`flex flex-col w-[340px] rounded-xl px-2.5 py-2.5 transition-all duration-150 ${isOver && isDragging && !isDraggedFromThisColumn
          ? "bg-gray-100 ring-2 ring-gray-300 ring-inset"
          : "bg-gray-100/80"
          }`}
        onMouseEnter={() => setIsColumnHovered(true)}
        onMouseLeave={() => setIsColumnHovered(false)}
      >
        {/* Column header - Linear style */}
        <div className="flex items-center gap-1.5 mb-2.5 group">
          {canManageStages && (
            <button
              type="button"
              className="p-0.5 -ml-1 cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity touch-none"
              {...attributes}
              {...listeners}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          )}
          <StageColorDot color={stage.color} />

          {isEditing ? (
            <div
              ref={headerEditRef}
              className="flex items-center gap-1"
              onPointerDownCapture={(e) => {
                const t = e.target as HTMLElement | null;
                if (t?.closest?.('button[title="Save"]')) {
                  commitIntentRef.current = true;
                }
              }}
            >
              <input
                ref={inputRef}
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={(e) => {
                  if (isRenameSaving) return;
                  if (commitIntentRef.current) {
                    return;
                  }
                  const next = e.relatedTarget as Node | null;
                  if (next && headerEditRef.current?.contains(next)) {
                    return;
                  }
                  setEditName(stage.name);
                  setIsEditing(false);
                }}
                disabled={isRenameSaving}
                className="box-border h-5 min-h-0 leading-5 text-[13px] font-medium text-gray-900 bg-white border border-gray-900 rounded px-1.5 py-0 outline-none min-w-0 w-auto shadow-sm disabled:opacity-60"
              />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (!isRenameSaving) void handleSubmit();
                }}
                disabled={isRenameSaving}
                aria-busy={isRenameSaving}
                className="h-5 w-5 shrink-0 p-0 bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors disabled:opacity-80 disabled:pointer-events-none flex items-center justify-center"
                title="Save"
              >
                {isRenameSaving ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                ) : (
                  <Check className="h-3 w-3" aria-hidden />
                )}
              </button>
            </div>
          ) : (
            <span
              className={`text-[13px] font-medium leading-5 text-gray-700 ${canManageStages ? "cursor-pointer hover:text-gray-900" : ""}`}
              onClick={() => canManageStages && setIsEditing(true)}
            >
              {stage.name}
            </span>
          )}

          {/* Pencil icon - shows on hover */}
          {!isEditing && canManageStages && (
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
                {canManageStages && (
                  <DropdownMenuItem onClick={() => setIsEditing(true)}>
                    <Pencil className="h-4 w-4 mr-2" />
                    Rename column
                  </DropdownMenuItem>
                )}
                {onAddItem && (
                  <DropdownMenuItem onClick={() => onAddItem(stage.name)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add item
                  </DropdownMenuItem>
                )}
                {canManageStages && onDelete && (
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
        <div className="overflow-y-auto space-y-1.5 rounded-lg">
          {videos.map((video) => (
            <SortableVideoCard
              key={video.id}
              projectId={projectId}
              video={video}
              onClick={() => onVideoClick(video)}
              stages={allStages}
              onStatusChange={(targetStageId, targetName) =>
                onVideoStatusChange?.(video.id, targetName, targetStageId)
              }
              onComplete={onVideoComplete ? () => onVideoComplete(video.id) : undefined}
              onDelete={onVideoDelete ? () => onVideoDelete(video.id) : undefined}
            />
          ))}

          {/* Drop placeholder - ghost card showing where it will land */}
          {isOver && isDragging && !isDraggedFromThisColumn && activeVideo && (
            <GhostCard video={activeVideo} isEmptyColumnDrop={videos.length === 0} />
          )}

          {videos.length === 0 && !isOver && (
            onAddItem ? (
              <button
                type="button"
                onClick={() => onAddItem(stage.name)}
                className="w-full min-h-[100px] rounded-xl border border-dashed border-gray-200 bg-gray-50/50 flex flex-col items-center justify-center gap-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span className="text-[12px] font-medium">Add item</span>
              </button>
            ) : (
              <div className="flex items-center justify-center min-h-[100px] rounded-xl border border-dashed border-gray-200 bg-gray-50/50">
                <span className="text-[11px] text-gray-400">No items</span>
              </div>
            )
          )}
        </div>

        {/* Add item button (only when there are existing items) */}
        {onAddItem && videos.length > 0 && (
          <button
            type="button"
            onClick={() => onAddItem(stage.name)}
            className="mt-2 w-full py-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-200/70 flex items-center justify-center gap-1.5 transition-colors flex-shrink-0"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            <span className="text-[12px] font-medium">Add item</span>
          </button>
        )}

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
    </div>
  );
}

export const KanbanColumn = memo(KanbanColumnInner);
