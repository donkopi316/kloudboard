"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { uploadBoardImage } from "@/lib/supabase/upload-board-image";
import {
  Loader2,
  Plus,
  Trash2,
  GripVertical,
  Check,
  X,
  Settings2,
  Users,
  Mail,
  Smile,
} from "lucide-react";
import { EmojiStyle, Categories } from "emoji-picker-react";

const EmojiPickerBase = dynamic(() => import("emoji-picker-react"), { ssr: false });
import { Board, KanbanStage } from "@/lib/types/video.types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface BoardMemberInfo {
  user_id: string;
  email: string;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface EditBoardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  board: Board;
  /** Called with board row from PATCH when board fields were saved; use to update local list without stale GET cache. */
  onSuccess: (updatedBoard?: Board) => void;
  onDelete?: (boardId: string) => void;
  members?: BoardMemberInfo[];
}

const COLUMN_COLORS = [
  "#6b7280", "#3b82f6", "#f59e0b", "#10b981", "#8b5cf6",
  "#ef4444", "#ec4899", "#6366f1", "#14b8a6", "#f97316",
];

interface SortableStageRowProps {
  stage: KanbanStage;
  editingStageId: string | null;
  editingName: string;
  editInputRef: React.RefObject<HTMLInputElement | null>;
  onStartEdit: (stage: KanbanStage) => void;
  onEditNameChange: (name: string) => void;
  onRename: (stageId: string) => void;
  onCancelEdit: () => void;
  onDelete: (stageId: string) => void;
}

function SortableStageRow({
  stage,
  editingStageId,
  editingName,
  editInputRef,
  onStartEdit,
  onEditNameChange,
  onRename,
  onCancelEdit,
  onDelete,
}: SortableStageRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stage.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const isEditing = editingStageId === stage.id;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-2 h-7 px-2 rounded-md hover:bg-gray-50 group transition-colors"
    >
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing touch-none p-0 border-0 bg-transparent"
      >
        <GripVertical className="h-3 w-3 text-gray-300 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
      </button>

      {isEditing ? (
        <div className="flex items-center gap-1 flex-1 min-w-0">
          <Input
            ref={editInputRef}
            value={editingName}
            onChange={(e) => onEditNameChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onRename(stage.id);
              if (e.key === "Escape") onCancelEdit();
            }}
            className="h-7 text-xs flex-1"
          />
          <button
            onClick={() => onRename(stage.id)}
            className="p-1 rounded text-gray-500 hover:text-gray-700 hover:bg-gray-100"
          >
            <Check className="h-3 w-3" />
          </button>
          <button
            onClick={onCancelEdit}
            className="p-1 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <>
          <span
            className="text-[13px] text-gray-700 flex-1 truncate cursor-pointer"
            onClick={() => onStartEdit(stage)}
          >
            {stage.name}
          </span>
          <button
            onClick={() => onDelete(stage.id)}
            className="p-1 rounded text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </>
      )}
    </div>
  );
}

const AVATAR_COLORS = [
  "bg-blue-100 text-blue-600",
  "bg-purple-100 text-purple-600",
  "bg-green-100 text-green-600",
  "bg-amber-100 text-amber-600",
  "bg-pink-100 text-pink-600",
  "bg-cyan-100 text-cyan-600",
];

function getMemberInitials(member: BoardMemberInfo): string {
  if (member.full_name) {
    return member.full_name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }
  return member.email.charAt(0).toUpperCase();
}

function normalizeBoardColor(rawColor?: string | null): string | null {
  if (!rawColor) return null;
  const trimmed = rawColor.trim();
  if (!trimmed) return null;
  // If the user entered a bare 6‑digit hex code (e.g. "FF0000"), prefix with '#'
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed}`;
  }
  return trimmed;
}

export function EditBoardModal({
  open,
  onOpenChange,
  projectId,
  board,
  onSuccess,
  onDelete,
  members = [],
}: EditBoardModalProps) {
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description || "");
  const [emoji, setEmoji] = useState(board.emoji ?? "");
  const [color, setColor] = useState(board.color ?? "");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(board.image_url ?? null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [originalStages, setOriginalStages] = useState<KanbanStage[]>([]);
  const [loadingStages, setLoadingStages] = useState(false);
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [newColumnName, setNewColumnName] = useState("");
  const [addingColumn, setAddingColumn] = useState(false);
  const [showNewColumn, setShowNewColumn] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());
  const [originalMemberIds, setOriginalMemberIds] = useState<Set<string>>(new Set());
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const newColumnInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const hasLocalStagesReorderRef = useRef(false);
  const { toast } = useToast();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const setsEqual = (a: Set<string>, b: Set<string>) =>
    a.size === b.size && [...a].every((id) => b.has(id));

  const boardDirty =
    name.trim() !== board.name ||
    (description.trim() || "") !== (board.description || "") ||
    (emoji?.trim() || "") !== (board.emoji || "") ||
    (normalizeBoardColor(color) || "") !== (normalizeBoardColor(board.color) || "") ||
    (imageUrl || "").trim() !== (board.image_url || "").trim();
  const membersDirty = !setsEqual(selectedMemberIds, originalMemberIds);
  const stagesOrderDirty =
    stages.length === originalStages.length &&
    stages.map((s) => s.id).join(",") !== originalStages.map((s) => s.id).join(",");
  const hasUnsavedChanges = boardDirty || membersDirty || stagesOrderDirty;

  useEffect(() => {
    setName(board.name);
    setDescription(board.description || "");
    setEmoji(board.emoji ?? "");
    setColor(board.color ?? "");
    setImageUrl(board.image_url ?? null);
  }, [board]);

  useEffect(() => {
    if (open) {
      fetchStages();
      fetchBoardMembers();
    }
  }, [open, projectId]);

  useEffect(() => {
    if (!open) hasLocalStagesReorderRef.current = false;
  }, [open]);

  useEffect(() => {
    if (showNewColumn) {
      setTimeout(() => newColumnInputRef.current?.focus(), 50);
    }
  }, [showNewColumn]);

  useEffect(() => {
    if (editingStageId) {
      setTimeout(() => editInputRef.current?.focus(), 50);
    }
  }, [editingStageId]);

  const fetchStages = async () => {
    setLoadingStages(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/stages?board_id=${board.id}`);
      if (res.ok) {
        const data = await res.json();
        const sorted = (data.stages || []).sort((a: KanbanStage, b: KanbanStage) => a.order_index - b.order_index);
        if (!hasLocalStagesReorderRef.current) {
          setStages(sorted);
          setOriginalStages(sorted);
        }
      }
    } catch {
      // silent
    } finally {
      setLoadingStages(false);
    }
  };

  // Board members
  const fetchBoardMembers = async () => {
    setLoadingMembers(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/boards/${board.id}/members`
      );
      if (res.ok) {
        const data = await res.json();
        const ids = new Set<string>((data.members || []).map((m: { user_id: string }) => m.user_id));
        // Owner always has access
        if (board.created_by) {
          ids.add(board.created_by);
        }
        setOriginalMemberIds(ids);
        setSelectedMemberIds(new Set(ids));
      }
    } catch {
      // silent — members section will show all unchecked
    } finally {
      setLoadingMembers(false);
    }
  };

  const isOwner = (userId: string) => board.created_by === userId;

  const toggleMember = (userId: string, checked: boolean) => {
    if (isOwner(userId)) return; // Owner always has access
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(userId);
      } else {
        next.delete(userId);
      }
      return next;
    });
  };

  const allowEveryoneAccess = () => {
    setSelectedMemberIds(new Set(members.map((m) => m.user_id)));
  };

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const { url } = await uploadBoardImage(file);
      setImageUrl(url);
      toast({
        title: "Image uploaded",
        description: "Your board cover image has been uploaded.",
      });
    } catch (error: unknown) {
      console.error("Failed to upload board image:", error);
      const message =
        error instanceof Error ? error.message : "There was a problem uploading the image.";
      toast({
        title: "Image upload failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setUploadingImage(false);
      event.target.value = "";
    }
  };

  // Save all changes (board details + members)
  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    let savedBoard: Board | undefined;
    try {
      // Save board details if changed
      if (boardDirty) {
        const normalizedColor = normalizeBoardColor(color);
        const patchBody: Record<string, unknown> = {
          name: name.trim(),
          description: description.trim() || null,
          emoji: emoji?.trim() || null,
          color: normalizedColor,
        };
        const serverImg = (board.image_url || "").trim();
        const draftImg = (imageUrl ?? "").trim();
        if (draftImg !== serverImg) {
          patchBody.image_url = draftImg ? draftImg : null;
        }
        const res = await apiFetch(
          `/api/projects/${projectId}/boards/${board.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(patchBody),
          }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          toast({
            title: "Error",
            description: err.error || "Failed to update board",
            variant: "destructive",
          });
          return;
        }
        const patchJson = (await res.json().catch(() => ({}))) as {
          board?: Board;
        };
        if (patchJson.board) {
          savedBoard = patchJson.board;
        }
      }

      // Save column order if changed. Two-phase update to avoid unique constraint
      // on order_index: first move all to a temp range, then set final order.
      if (stagesOrderDirty) {
        try {
          const offset = 10000;
          for (let i = 0; i < stages.length; i++) {
            const res = await apiFetch(
              `/api/projects/${projectId}/stages/${stages[i].id}`,
              {
                method: "PATCH",
                body: JSON.stringify({ order_index: offset + i }),
              }
            );
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || "Stage update failed");
            }
          }
          for (let index = 0; index < stages.length; index++) {
            const res = await apiFetch(
              `/api/projects/${projectId}/stages/${stages[index].id}`,
              {
                method: "PATCH",
                body: JSON.stringify({ order_index: index }),
              }
            );
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || "Stage update failed");
            }
          }
        } catch (e) {
          const message =
            e instanceof Error && e.message
              ? e.message
              : "Failed to update column order";
          toast({
            title: "Error",
            description: message,
            variant: "destructive",
          });
          return;
        }
      }

      // Save member changes if changed
      if (membersDirty) {
        const toAdd = [...selectedMemberIds].filter((id) => !originalMemberIds.has(id));
        const toRemove = [...originalMemberIds].filter((id) => !selectedMemberIds.has(id));

        const results = await Promise.allSettled([
          ...toAdd.map((userId) =>
            apiFetch(`/api/projects/${projectId}/boards/${board.id}/members`, {
              method: "POST",
              body: JSON.stringify({ user_id: userId }),
            })
          ),
          ...toRemove.map((userId) =>
            apiFetch(`/api/projects/${projectId}/boards/${board.id}/members/${userId}`, {
              method: "DELETE",
            })
          ),
        ]);

        const failed = results.filter((r) => r.status === "rejected");
        if (failed.length > 0) {
          toast({
            title: "Error",
            description: `Failed to update ${failed.length} member(s)`,
            variant: "destructive",
          });
          return;
        }

        setOriginalMemberIds(new Set(selectedMemberIds));
      }

      toast({ title: "Board updated" });
      onSuccess(savedBoard);
      onOpenChange(false);
    } catch {
      toast({
        title: "Error",
        description: "Failed to save changes",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setDiscardConfirmOpen(true);
    } else {
      onOpenChange(false);
    }
  }, [hasUnsavedChanges, onOpenChange]);

  const handleDiscard = () => {
    setName(board.name);
    setDescription(board.description || "");
    setEmoji(board.emoji ?? "");
    setColor(board.color ?? "");
    setImageUrl(board.image_url ?? null);
    setSelectedMemberIds(new Set(originalMemberIds));
    setStages(originalStages);
    hasLocalStagesReorderRef.current = false;
    setDiscardConfirmOpen(false);
    onOpenChange(false);
  };

  // Columns — add
  const handleAddColumn = async () => {
    if (!newColumnName.trim()) return;
    setAddingColumn(true);
    try {
      const colorIndex = stages.length % COLUMN_COLORS.length;
      const res = await apiFetch(`/api/projects/${projectId}/stages`, {
        method: "POST",
        body: JSON.stringify({
          name: newColumnName.trim(),
          color: COLUMN_COLORS[colorIndex],
          board_id: board.id,
        }),
      });
      if (res.ok) {
        setNewColumnName("");
        setShowNewColumn(false);
        hasLocalStagesReorderRef.current = false;
        fetchStages();
        onSuccess();
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to add column",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to add column",
        variant: "destructive",
      });
    } finally {
      setAddingColumn(false);
    }
  };

  // Columns — rename
  const handleRename = async (stageId: string) => {
    if (!editingName.trim()) {
      setEditingStageId(null);
      return;
    }
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/stages/${stageId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ name: editingName.trim() }),
        }
      );
      if (res.ok) {
        setStages((prev) =>
          prev.map((s) =>
            s.id === stageId ? { ...s, name: editingName.trim() } : s
          )
        );
        onSuccess();
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to rename column",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to rename column",
        variant: "destructive",
      });
    } finally {
      setEditingStageId(null);
    }
  };

  // Columns — delete
  const handleDelete = async (stageId: string) => {
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/stages/${stageId}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setStages((prev) => prev.filter((s) => s.id !== stageId));
        onSuccess();
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to delete column",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to delete column",
        variant: "destructive",
      });
    }
  };

  // Columns — reorder (local only; persisted on Save)
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = stages.findIndex((s) => s.id === active.id);
    const newIndex = stages.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(stages, oldIndex, newIndex);
    hasLocalStagesReorderRef.current = true;
    setStages(reordered);
  };

  const handleDeleteBoard = async () => {
    setDeleting(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/boards/${board.id}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        toast({ title: "Board deleted" });
        setDeleteConfirmOpen(false);
        onOpenChange(false);
        onDelete?.(board.id);
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to delete board",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to delete board",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); else onOpenChange(true); }}>
        <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Edit Board</DialogTitle>
          <DialogDescription className="sr-only">
            Update board details and manage columns
          </DialogDescription>

          {/* Header */}
          <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <Settings2 className="h-4 w-4 text-gray-500" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-semibold text-gray-900">
                Edit board
              </h2>
              <p className="text-xs text-gray-500 truncate">{board.name}</p>
            </div>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {/* Board details */}
            <div className="px-5 py-4 space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">Name</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Board name"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">
                  Description{" "}
                  <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this board for?"
                  className="min-h-[60px] resize-none text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">
                  Board emoji{" "}
                  <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <div className="flex items-center gap-2">
                  <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 w-9 p-0 shrink-0"
                      >
                        {emoji ? (
                          <span className="text-lg leading-none">{emoji}</span>
                        ) : (
                          <Smile className="h-4 w-4 text-gray-400" />
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-auto p-0 border-0 shadow-lg overscroll-contain"
                      align="start"
                      onWheelCapture={(e) => e.stopPropagation()}
                    >
                      <EmojiPickerBase
                        onEmojiClick={(data) => {
                          setEmoji(data.emoji);
                          setEmojiOpen(false);
                        }}
                        width={320}
                        height={360}
                        searchPlaceHolder="Search emoji"
                        previewConfig={{ showPreview: false }}
                        emojiStyle={EmojiStyle.NATIVE}
                        skinTonesDisabled
                        categories={[
                          { category: Categories.SUGGESTED, name: "Frequently Used" },
                          { category: Categories.SMILEYS_PEOPLE, name: "Smileys" },
                          { category: Categories.OBJECTS, name: "Objects" },
                          { category: Categories.SYMBOLS, name: "Symbols" },
                        ]}
                      />
                    </PopoverContent>
                  </Popover>
                  {emoji && (
                    <button
                      type="button"
                      onClick={() => setEmoji("")}
                      className="text-xs text-gray-500 hover:text-gray-700 underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">
                  Board color{" "}
                  <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {COLUMN_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-7 w-7 rounded-full border transition-all ${color === c
                          ? "ring-2 ring-offset-1 ring-gray-900 border-gray-900"
                          : "border-gray-200 hover:border-gray-400"
                        }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <Input
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder="#FFFFFF"
                    className="h-8 text-xs w-28"
                  />
                  {color && (
                    <button
                      type="button"
                      onClick={() => setColor("")}
                      className="text-xs text-gray-500 hover:text-gray-700 underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="editBoardImage" className="text-xs font-medium text-gray-500">
                  Cover image{" "}
                  <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <div className="space-y-2">
                  <input
                    id="editBoardImage"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageChange}
                    disabled={saving || uploadingImage}
                    className="block w-full text-xs text-gray-500 file:mr-4 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-gray-900 file:text-white hover:file:bg-gray-800 file:cursor-pointer disabled:opacity-50"
                  />
                  {imageUrl && (
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-16 rounded-md overflow-hidden bg-gray-100 border border-gray-200">
                        <img
                          src={imageUrl}
                          alt="Board cover preview"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setImageUrl(null)}
                        className="text-xs text-gray-500 hover:text-gray-700 underline"
                        disabled={saving || uploadingImage}
                      >
                        Remove image
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Columns section */}
            <div className="border-t border-[#E4E7EB]">
              <div className="flex items-center justify-between px-5 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-gray-500">
                    Columns
                  </span>
                  <span className="text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full tabular-nums">
                    {stages.length}
                  </span>
                </div>
                {!showNewColumn && (
                  <button
                    onClick={() => setShowNewColumn(true)}
                    className="flex items-center gap-1 text-xs text-white bg-gray-900 hover:bg-gray-800 font-medium px-2.5 py-1 rounded-md transition-colors"
                  >
                    <Plus className="h-3 w-3" />
                    Add
                  </button>
                )}
              </div>

              <div className="px-5 pb-4 space-y-1">
                {loadingStages ? (
                  <div className="space-y-1">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="flex items-center gap-2 h-7 px-2">
                        <Skeleton className="h-3 w-3 rounded shrink-0" />
                        <Skeleton className="h-3.5 flex-1 rounded" />
                      </div>
                    ))}
                  </div>
                ) : stages.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-4">
                    No columns yet
                  </p>
                ) : (
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext
                      items={stages.map((s) => s.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {stages.map((stage) => (
                        <SortableStageRow
                          key={stage.id}
                          stage={stage}
                          editingStageId={editingStageId}
                          editingName={editingName}
                          editInputRef={editInputRef}
                          onStartEdit={(s) => {
                            setEditingStageId(s.id);
                            setEditingName(s.name);
                          }}
                          onEditNameChange={setEditingName}
                          onRename={handleRename}
                          onCancelEdit={() => setEditingStageId(null)}
                          onDelete={handleDelete}
                        />
                      ))}
                    </SortableContext>
                  </DndContext>
                )}

                {/* Inline add column */}
                {showNewColumn && (
                  <div className="flex items-center gap-2 h-7 px-2 rounded-md bg-gray-50">
                    <div className="h-3 w-3 shrink-0" />
                    <Input
                      ref={newColumnInputRef}
                      value={newColumnName}
                      onChange={(e) => setNewColumnName(e.target.value)}
                      placeholder="Column name"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleAddColumn();
                        if (e.key === "Escape") {
                          setShowNewColumn(false);
                          setNewColumnName("");
                        }
                      }}
                      className="h-7 text-xs flex-1"
                      disabled={addingColumn}
                    />
                    <button
                      onClick={handleAddColumn}
                      disabled={addingColumn || !newColumnName.trim()}
                      className="p-1.5 rounded-md bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-40 transition-colors"
                    >
                      {addingColumn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => {
                        setShowNewColumn(false);
                        setNewColumnName("");
                      }}
                      className="p-1.5 rounded-md bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Members section */}
            <div className="border-t border-[#E4E7EB]">
              <div className="flex items-center justify-between px-5 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-gray-500">
                    Members
                  </span>
                  <span className="text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full tabular-nums">
                    {selectedMemberIds.size}
                  </span>
                </div>
                {members.length > 0 && selectedMemberIds.size < members.length && (
                  <button
                    onClick={allowEveryoneAccess}
                    className="text-xs text-blue-600 hover:text-blue-700 font-medium transition-colors"
                  >
                    Allow everyone access
                  </button>
                )}
              </div>

              <div className="px-5 pb-4 space-y-0.5">
                {loadingMembers ? (
                  <div className="space-y-0.5">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="flex items-center gap-3 h-10 px-2">
                        <Skeleton className="h-7 w-7 rounded-full shrink-0" />
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <Skeleton className="h-3.5 w-32 rounded" />
                          <Skeleton className="h-3 w-40 rounded" />
                        </div>
                        <Skeleton className="h-5 w-9 rounded-full shrink-0" />
                      </div>
                    ))}
                  </div>
                ) : members.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-4">
                    No project members yet. Invite members in Settings to grant board access.
                  </p>
                ) : (
                  // Sort: owner first, then alphabetically
                  [...members]
                    .sort((a, b) => {
                      if (isOwner(a.user_id)) return -1;
                      if (isOwner(b.user_id)) return 1;
                      return (a.full_name || a.email).localeCompare(b.full_name || b.email);
                    })
                    .map((member, i) => {
                      const memberIsOwner = isOwner(member.user_id);
                      const isSelected = memberIsOwner || selectedMemberIds.has(member.user_id);
                      return (
                        <div
                          key={member.user_id}
                          className="flex items-center gap-3 h-10 px-2 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          <Avatar className="h-7 w-7 shrink-0">
                            <AvatarImage src={member.avatar_url || undefined} />
                            <AvatarFallback
                              className={`text-[10px] font-medium ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}
                            >
                              {getMemberInitials(member)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-[13px] text-gray-700 truncate">
                                {member.full_name || member.email}
                              </p>
                              {memberIsOwner && (
                                <span className="text-[10px] font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full shrink-0">
                                  Owner
                                </span>
                              )}
                            </div>
                            {member.full_name && (
                              <p className="text-[11px] text-gray-400 truncate">
                                {member.email}
                              </p>
                            )}
                          </div>
                          <Switch
                            checked={isSelected}
                            onCheckedChange={(checked) =>
                              toggleMember(member.user_id, checked)
                            }
                            disabled={memberIsOwner}
                            className="shrink-0"
                          />
                        </div>
                      );
                    })
                )}
              </div>
            </div>

          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center gap-2">
            {onDelete && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeleteConfirmOpen(true)}
                className="text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                <Trash2 className="mr-1.5 h-3 w-3" />
                Delete
              </Button>
            )}
            {hasUnsavedChanges && (
              <span className="text-[11px] text-amber-600 font-medium">
                Unsaved changes
              </span>
            )}
            <div className="ml-auto flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClose}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSave}
                disabled={!hasUnsavedChanges || saving || uploadingImage || !name.trim()}
                className="text-xs bg-gray-900 text-white hover:bg-gray-800"
              >
                {(saving || uploadingImage) && (
                  <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                )}
                {uploadingImage ? "Uploading..." : "Save"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={discardConfirmOpen} onOpenChange={setDiscardConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes to this board. Are you sure you want to discard them?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <Button variant="destructive" onClick={handleDiscard} className="rounded-xl">
              Discard
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={deleteConfirmOpen}
        onOpenChange={(open) => {
          setDeleteConfirmOpen(open);
          if (!open) setDeleteConfirmText("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this board?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>{board.name}</strong> and all
              its columns. Cards will be unlinked but not deleted. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-500">
              Type &quot;{board.name}&quot; to confirm
            </label>
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={board.name}
              className="h-9 text-sm"
              autoFocus
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting} className="border-0 shadow-none">Cancel</AlertDialogCancel>
            <Button
              onClick={handleDeleteBoard}
              disabled={deleteConfirmText !== board.name || deleting}
              className="rounded-xl bg-red-600 text-white hover:bg-red-700"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete board
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
