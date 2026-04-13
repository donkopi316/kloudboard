"use client";

import { useState, useEffect, useImperativeHandle, forwardRef, useRef, useMemo, useCallback } from "react";

import { apiFetch } from "@/lib/api-client";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  DragOverEvent,
  PointerSensor,
  useSensor,
  useSensors,
  pointerWithin,
  useDroppable,
} from "@dnd-kit/core";
import { createClient } from "@/lib/supabase/client";
import {
  SortableContext,
  verticalListSortingStrategy,
  horizontalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";

const MeasuringStrategy = {
  Always: 0,
  BeforeDragging: 1,
  WhileDragging: 2,
} as const;

import { KanbanStage } from "@/lib/types/video.types";
import { KanbanColumn } from "./kanban-column";
import { VideoCard } from "./VideoCard";
import { CompletedVideoCard } from "./completed-video-card";
import { VideoCompletionModal } from "./video-completion-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Check,
  Archive,
  Search,
  ChevronRight,
  ChevronLeft,
  Layout,
  Circle,
  Plus,
  X,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  useKanbanData,
  useInvalidateKanban,
  removeKanbanVideoFromCache,
  KANBAN_QUERY_KEY,
  patchKanbanAfterAttachmentCreated,
  type KanbanVideo,
} from "@/hooks/use-kanban-data";
import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import { BoardSetupWizard } from "@/components/board/board-setup-wizard";
import { cn } from "@/lib/utils";

function CompletionDropZone({
  isOver,
  isDragging,
}: {
  isOver: boolean;
  isDragging: boolean;
}) {
  const { setNodeRef } = useDroppable({ id: "__completion_zone__" });

  if (!isDragging) return null;

  return (
    <>
      {/* Soft bottom glow — offset for sidebar so it centers in content area */}
      <div
        className="fixed bottom-0 right-0 z-40 pointer-events-none transition-all duration-500 ease-out"
        style={{
          left: "272px",
          height: isOver ? "240px" : "160px",
          background: isOver
            ? "radial-gradient(ellipse 80% 100% at 50% 100%, rgba(59,130,246,0.18) 0%, transparent 70%)"
            : "radial-gradient(ellipse 80% 100% at 50% 100%, rgba(0,0,0,0.06) 0%, transparent 70%)",
        }}
      />

      {/* Drop zone — tall hitbox, offset for sidebar */}
      <div
        ref={setNodeRef}
        className="fixed bottom-0 right-0 z-50 h-[320px]"
        style={{ left: "272px" }}
      >
        {/* Floating pill label */}
        <div
          className="absolute inset-x-0 bottom-0 flex justify-center pb-5 pointer-events-none"
          style={{ animation: "completion-fade-up 0.25s cubic-bezier(0.16, 1, 0.3, 1)" }}
        >
          <div
            className={cn(
              "flex items-center gap-2.5 px-5 py-2.5 rounded-full transition-all duration-300 ease-out shadow-lg",
              isOver
                ? "bg-blue-600 shadow-blue-500/25 scale-105"
                : "bg-gray-900/80 backdrop-blur-sm shadow-black/10"
            )}
          >
            <Check
              className={cn(
                "transition-all duration-300",
                isOver ? "h-4 w-4 text-white" : "h-3.5 w-3.5 text-white/70"
              )}
              strokeWidth={2.5}
            />
            <span
              className={cn(
                "font-medium tracking-wide whitespace-nowrap transition-all duration-300",
                isOver ? "text-[14px] text-white" : "text-[13px] text-white/80"
              )}
            >
              {isOver ? "Release to complete" : "Drop here to complete"}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

// Completion celebration
function CelebrationBurst() {
  return (
    <div className="fixed inset-0 z-100 pointer-events-none flex items-center justify-center">
      {/* Backdrop pulse */}
      <div
        className="absolute inset-0 bg-black/3"
        style={{ animation: "done-backdrop 2.4s ease-out forwards" }}
      />

      {/* Card */}
      <div
        className="relative flex flex-col items-center gap-4 px-14 py-10 rounded-3xl bg-white shadow-[0_24px_80px_rgba(0,0,0,0.12),0_0_0_1px_rgba(0,0,0,0.04)]"
        style={{ animation: "done-pop 2.4s cubic-bezier(0.16, 1, 0.3, 1) forwards" }}
      >
        {/* Checkmark circle */}
        <div
          className="w-16 h-16 rounded-full bg-gray-900 flex items-center justify-center"
          style={{ animation: "done-check 2.4s cubic-bezier(0.34, 1.56, 0.64, 1) forwards" }}
        >
          <Check className="h-7 w-7 text-white" strokeWidth={2.5} />
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="text-xl font-semibold text-gray-900 tracking-tight">Done!</span>
          <span className="text-sm text-gray-400">Item completed</span>
        </div>
      </div>
    </div>
  );
}

interface Video {
  id: string;
  title: string;
  description?: string;
  status: string;
  /** Stable column id when set; required for duplicate stage titles. */
  kanban_stage_id?: string | null;
  is_completed?: boolean;
  is_archived?: boolean;
  completed_at?: string;
  created_at?: string;
  parent_name?: string;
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
  order_index?: number;
  attachments?: Array<{
    id: string;
    file_url: string;
    file_type?: string;
    name?: string;
    is_cover?: boolean;
  }>;
  attachment_count?: number;
  show_preview?: boolean;
  assignees?: Array<{
    id: string;
    user_id?: string;
    user?: {
      id: string;
      email: string;
      full_name?: string;
      avatar_url?: string;
    };
  }>;
  labels?: Array<{
    id: string;
    label?: {
      id: string;
      name: string;
      color: string;
    };
  }>;
  due_date?: string;
  comment_count?: number;
  custom_fields?: Record<string, unknown>;
}

export interface GuestFilter {
  mode: "all" | "assigned" | "label";
  userId?: string;
  labelIds?: string[];
}

export interface KanbanCurrentUser {
  id: string;
  name: string;
  avatar_url?: string | null;
}

interface KanbanBoardProps {
  projectId: string;
  boardId?: string;
  /** When provided, board uses these stages and only fetches videos (avoids duplicate stages request). */
  initialStages?: KanbanStage[];
  /** When provided in preview mode, uses these videos instead of mock data or fetching. */
  initialVideos?: Video[];
  onCreateVideo: (status?: string) => void;
  onEditVideo: (video: KanbanVideo) => void;
  onManageStages?: () => void;
  onManageChecklists?: () => void;
  previewMode?: boolean;
  can?: (permission: string) => boolean;
  /** Current logged-in user, used for guest views and ownership checks. */
  currentUser?: KanbanCurrentUser;
  /** Optional guest visibility filter; when provided, board hides cards the guest shouldn't see. */
  guestFilter?: GuestFilter;
}

export interface KanbanBoardHandle {
  startCreatingColumn: () => void;
}


export const KanbanBoard = forwardRef<KanbanBoardHandle, KanbanBoardProps>(function KanbanBoard({
  projectId,
  boardId,
  initialStages,
  initialVideos,
  onCreateVideo,
  onEditVideo,
  onManageStages,
  onManageChecklists,
  previewMode = false,
  can = () => true,
  currentUser,
  guestFilter,
}, ref) {
  const [stages, setStages] = useState<KanbanStage[]>(initialStages?.length ? initialStages : []);
  const stagesRef = useRef(stages);
  stagesRef.current = stages;
  const [videos, setVideos] = useState<Video[]>(previewMode ? (initialVideos || []) : []);
  const [archivedVideos, setArchivedVideos] = useState<Video[]>([]);
  const [activeVideo, setActiveVideo] = useState<Video | null>(null);
  const [activeStage, setActiveStage] = useState<KanbanStage | null>(null);
  /** Original stage ID when a card drag starts — needed to detect cross-column moves in handleDragEnd
   *  since handleDragOver already moves the card between columns for smooth animation. */
  const dragOriginStageRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isOverCompletionZone, setIsOverCompletionZone] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [videoToComplete, setVideoToComplete] = useState<Video | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState("");
  const [showCelebration, setShowCelebration] = useState(false);
  const [boardSearchOpen, setBoardSearchOpen] = useState(false);
  const [boardSearchQuery, setBoardSearchQuery] = useState("");
  const [boardSearchIndex, setBoardSearchIndex] = useState(0);
  const boardSearchRef = useRef<HTMLInputElement>(null);
  const [addColumnOpen, setAddColumnOpen] = useState(false);
  const [addColumnName, setAddColumnName] = useState("");
  const [addColumnLoading, setAddColumnLoading] = useState(false);
  const addColumnRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const queryClient = useQueryClient();
  const invalidateKanban = useInvalidateKanban();
  const kanbanQuery = useKanbanData(projectId, {
    enabled: !previewMode,
    boardId,
  });

  useEffect(() => {
    if (previewMode || typeof window === "undefined") return;
    const handler = (event: Event) => {
      const custom = event as CustomEvent<{
        projectId?: string;
        videoId?: string;
        attachment?: {
          id: string;
          name?: string;
          file_url?: string | null;
          file_type?: string | null;
          is_cover?: boolean;
        };
      }>;
      const d = custom.detail;
      if (!d?.projectId || d.projectId !== projectId) return;
      if (!d.videoId || !d.attachment?.id) return;
      patchKanbanAfterAttachmentCreated(queryClient, projectId, String(d.videoId), d.attachment);
    };
    window.addEventListener("fileUploadCompleted", handler as EventListener);
    return () =>
      window.removeEventListener("fileUploadCompleted", handler as EventListener);
  }, [previewMode, projectId, queryClient]);

  const prevBoardContextRef = useRef({ projectId, boardId });
  // When switching project or board, clear local state so previous columns/cards
  // don't remain visible. Do not clear on every mount (e.g. when parent only bumps refreshKey).
  useEffect(() => {
    if (previewMode) return;
    const prev = prevBoardContextRef.current;
    if (prev.projectId !== projectId || prev.boardId !== boardId) {
      prevBoardContextRef.current = { projectId, boardId };
      setError(null);
      setStages([]);
      setVideos([]);
      setArchivedVideos([]);
    }
  }, [projectId, boardId, previewMode]);

  // When not in preview mode, keep local stages/videos in sync with the shared kanban cache.
  useEffect(() => {
    if (previewMode) return;
    const data = kanbanQuery.data;
    if (!data) {
      if (kanbanQuery.isError) {
        setError("Failed to load board data. Please refresh the page.");
        setStages([]);
        setVideos([]);
        setArchivedVideos([]);
      }
      return;
    }

    console.log("[KanbanBoard] Loaded stages from kanbanQuery:", data.stages);

    setError(null);
    setStages(data.stages);
    setVideos(data.videos as unknown as Video[]);
    setArchivedVideos(data.archivedVideos as unknown as Video[]);
  }, [previewMode, kanbanQuery.data, kanbanQuery.isError]);

  // Local state is primary — it receives optimistic updates from drag/drop,
  // status changes, deletes, etc. React Query syncs into it via the effect above.
  const stagesForRender = stages;
  const videosForRender = videos;
  const archivedVideosForRender = archivedVideos;

  const createColumnInstantly = async (customName?: string) => {
    if (previewMode) return;

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const columnNumber = stagesForRender.length + 1;
      const nameFromArg =
        typeof customName === "string" ? customName.trim() : "";
      const columnName = nameFromArg || `Column ${columnNumber}`;

      const res = await apiFetch(`/api/projects/${projectId}/stages`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: columnName,
          color: "#6B7280",
          ...(boardId ? { board_id: boardId } : {}),
        }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const created = data.stage;
        if (created?.id != null && created?.name != null) {
          const newStage: KanbanStage = {
            id: created.id,
            project_id: projectId,
            board_id: boardId ?? "",
            name: created.name,
            color: created.color ?? "#6B7280",
            order_index: created.order_index ?? stagesForRender.length + 1,
            created_at: created.created_at ?? new Date().toISOString(),
            updated_at: created.updated_at ?? new Date().toISOString(),
          };
          setStages((prev) => [...prev, newStage].sort((a, b) => a.order_index - b.order_index));
          toast({ title: `"${created.name}" column added` });
        } else {
          invalidateKanban(projectId);
          toast({ title: "Column added" });
        }
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to create column",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create column",
        variant: "destructive",
      });
    }
  };

  const handleVideoStatusChange = async (videoId: string, newStatus: string, targetStageId?: string) => {
    // Update local state immediately
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? {
            ...v,
            status: newStatus,
            ...(targetStageId ? { kanban_stage_id: targetStageId } : {}),
          }
          : v
      )
    );

    if (previewMode) return;

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        // Prefer stage-id updates so duplicate stage titles don't merge in the UI.
        body: JSON.stringify(targetStageId ? { kanban_stage_id: targetStageId } : { status: newStatus }),
      });

      if (!res.ok) {
        console.error("Error updating video status");
        invalidateKanban(projectId);
      }
    } catch (error) {
      console.error("Error updating video status:", error);
      invalidateKanban(projectId);
    }
  };

  const handleVideoDelete = async (videoId: string) => {
    if (previewMode) return;

    // Optimistic removal
    setVideos((prev) => prev.filter((v) => v.id !== videoId));

    try {
      const res = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        removeKanbanVideoFromCache(queryClient, projectId, videoId);
      } else {
        invalidateKanban(projectId, boardId);
      }
    } catch {
      invalidateKanban(projectId, boardId);
    }
  };

  const renameColumn = async (stageId: string, newName: string): Promise<boolean> => {
    if (previewMode) return false;

    // Optimistically update column name immediately to avoid flicker
    setStages((prev) =>
      prev.map((s) => (s.id === stageId ? { ...s, name: newName } : s))
    );

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await apiFetch(`/api/projects/${projectId}/stages/${stageId}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ name: newName }),
      });

      if (!res.ok) {
        // Revert to server state on failure
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to rename column",
          variant: "destructive",
        });
        if (!previewMode) {
          invalidateKanban(projectId);
        }
        return false;
      }
      return true;
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to rename column",
        variant: "destructive",
      });
      if (!previewMode) {
        invalidateKanban(projectId);
      }
      return false;
    }
  };

  const deleteColumn = async (stageId: string, stageName: string) => {
    if (previewMode) return;

    // Check if column has videos
    const sameNameCount = stagesForRender.filter((s) => s.name === stageName).length;
    const columnVideos = videos.filter((v) => {
      if (v.kanban_stage_id) return String(v.kanban_stage_id) === stageId;
      // Back-compat: if there are no duplicate stage titles, status name uniquely identifies the stage.
      return sameNameCount === 1 ? v.status === stageName : false;
    });
    if (columnVideos.length > 0) {
      toast({
        title: "Cannot delete column",
        description: `This column has ${columnVideos.length} item${columnVideos.length > 1 ? 's' : ''}. Move or delete them first.`,
        variant: "destructive",
      });
      return;
    }

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await apiFetch(`/api/projects/${projectId}/stages/${stageId}`, {
        method: "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (res.ok) {
        setStages((prev) => prev.filter((s) => s.id !== stageId));
        toast({ title: "Column deleted" });
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to delete column",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete column",
        variant: "destructive",
      });
    }
  };

  useImperativeHandle(ref, () => ({
    startCreatingColumn: createColumnInstantly,
  }));

  const canMoveVideos = can("board_move_video");
  const canManageStages = can("board_manage_stages");
  const canCompleteVideo = can("board_complete_video");
  const canCreateVideo = can("board_create_video");

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: canMoveVideos ? 8 : Infinity, // Disable drag by requiring infinite distance if no permission
      },
    })
  );

  useEffect(() => {
    if (initialStages && initialStages.length > 0) {
      setStages(initialStages);
    }
  }, [initialStages]);

  // IMPORTANT: Stage titles (`stage.name`) are not unique and must never be used as the grouping key.
  // Cards should be grouped by their stable `kanban_stage_id`. For legacy rows missing that id,
  // map status → stage: use the first column with that title (lowest order_index), matching createVideo.
  const primaryStageIdByStatusName = useMemo(() => {
    const byName = new Map<string, KanbanStage[]>();
    for (const s of stagesForRender) {
      const list = byName.get(s.name) ?? [];
      list.push(s);
      byName.set(s.name, list);
    }
    const pick = new Map<string, string>();
    for (const [name, list] of byName.entries()) {
      const sorted = [...list].sort(
        (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)
      );
      if (sorted[0]) pick.set(name, sorted[0].id);
    }
    return pick;
  }, [stagesForRender]);

  const resolveStageIdForVideo = useCallback(
    (v: Video): string | null => {
      if (v.kanban_stage_id) return String(v.kanban_stage_id);
      const stageName = v.status;
      if (!stageName) return null;
      return primaryStageIdByStatusName.get(stageName) ?? null;
    },
    [primaryStageIdByStatusName]
  );

  const videosByStageId = useMemo(() => {
    const map = new Map<string, Video[]>();
    for (const v of videosForRender) {
      const key = resolveStageIdForVideo(v);
      if (!key) continue;
      const list = map.get(key);
      if (list) list.push(v);
      else map.set(key, [v]);
    }
    return map;
  }, [videosForRender, resolveStageIdForVideo]);


  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const activeId = active.id as string;

    if (activeId.startsWith("column::")) {
      const stageId = activeId.replace("column::", "");
      const stage = stagesForRender.find((s) => s.id === stageId);
      setActiveStage(stage || null);
      setActiveVideo(null);
      setIsDragging(true);
      return;
    }

    const video = videosForRender.find((v) => v.id === activeId);
    setActiveVideo(video || null);
    setActiveStage(null);
    setIsDragging(true);
    dragOriginStageRef.current = video ? (resolveStageIdForVideo(video) ?? null) : null;
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) {
      setIsOverCompletionZone(false);
      return;
    }

    const activeId = active.id as string;
    const overId = over.id as string;

    // Column drag — reorder columns in real-time (only if user can manage stages)
    if (canManageStages && activeId.startsWith("column::") && overId.startsWith("column::")) {
      const activeStageId = activeId.replace("column::", "");
      const overStageId = overId.replace("column::", "");
      if (activeStageId !== overStageId) {
        setStages((prev) => {
          const oldIndex = prev.findIndex((s) => s.id === activeStageId);
          const newIndex = prev.findIndex((s) => s.id === overStageId);
          if (oldIndex === -1 || newIndex === -1) return prev;
          return arrayMove(prev, oldIndex, newIndex);
        });
      }
      return;
    }

    // Ignore column drags over non-column targets
    if (activeId.startsWith("column::")) return;

    if (overId === "__completion_zone__" && canCompleteVideo) {
      setIsOverCompletionZone(true);
      return;
    } else {
      setIsOverCompletionZone(false);
    }

    const activeVideo = videosForRender.find((v) => v.id === activeId);
    if (!activeVideo) return;

    const activeStageId = resolveStageIdForVideo(activeVideo);
    if (!activeStageId) return;

    let overStageId: string | undefined;

    // Check if hovering over a column (column::stageId)
    if (overId.startsWith("column::")) {
      const overStageIdCandidate = overId.replace("column::", "");
      const overStage = stagesForRender.find((s) => s.id === overStageIdCandidate);
      if (overStage) overStageId = overStage.id;
    } else {
      const overVideo = videosForRender.find((v) => v.id === overId);
      if (overVideo) {
        overStageId = resolveStageIdForVideo(overVideo) ?? undefined;
      }
    }

    if (!overStageId) return;

    // Same column: reorder
    if (activeStageId === overStageId) {
      const overVideo = videosForRender.find((v) => v.id === overId);
      if (!overVideo) return;
      setVideos((prev) => {
        const sameStageVideos = prev.filter((v) => resolveStageIdForVideo(v) === activeStageId);
        const oldIndex = sameStageVideos.findIndex((v) => v.id === activeId);
        const newIndex = sameStageVideos.findIndex((v) => v.id === overId);
        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return prev;
        const reordered = arrayMove(sameStageVideos, oldIndex, newIndex);

        // Rebuild the full array preserving order of other stage groups.
        // (dnd-kit only reorders within the active stage; other stages must keep their relative order)
        const result: Video[] = [];
        const stageMap = new Map<string, Video[]>();
        for (const v of prev) {
          const stageKey = resolveStageIdForVideo(v) ?? "__unassigned__";
          if (stageKey === activeStageId) continue;
          if (!stageMap.has(stageKey)) stageMap.set(stageKey, []);
          stageMap.get(stageKey)!.push(v);
        }
        stageMap.set(activeStageId, reordered);

        // Maintain original ordering by stage-group first appearance
        const seenStageKeys = new Set<string>();
        for (const v of prev) {
          const stageKey = resolveStageIdForVideo(v) ?? "__unassigned__";
          if (!seenStageKeys.has(stageKey)) {
            seenStageKeys.add(stageKey);
            result.push(...(stageMap.get(stageKey) || []));
          }
        }
        return result;
      });
      return;
    }

    // Different column: remove from source, insert at correct position in target
    // so dnd-kit animates surrounding cards smoothly (same as same-column reorder).
    const targetStageName = stagesForRender.find((s) => s.id === overStageId)?.name;
    setVideos((prev) => {
      const movedCard = prev.find((v) => v.id === activeId);
      if (!movedCard) return prev;

      // Guard: if card is already in the target column at the right position, skip
      const currentStageId = resolveStageIdForVideo(movedCard);
      if (currentStageId === overStageId) {
        // Already in target — check if position needs updating (reorder within target)
        if (!overId.startsWith("column::")) {
          const targetCards = prev.filter((v) => resolveStageIdForVideo(v) === overStageId);
          const activeIdx = targetCards.findIndex((v) => v.id === activeId);
          const overIdx = targetCards.findIndex((v) => v.id === overId);
          if (activeIdx === -1 || overIdx === -1 || activeIdx === overIdx) return prev;
          // Reorder within the target column (card is already there)
          const reordered = arrayMove(targetCards, activeIdx, overIdx);
          const result: Video[] = [];
          const stageMap = new Map<string, Video[]>();
          for (const v of prev) {
            const key = resolveStageIdForVideo(v) ?? "__unassigned__";
            if (key === overStageId) continue;
            if (!stageMap.has(key)) stageMap.set(key, []);
            stageMap.get(key)!.push(v);
          }
          stageMap.set(overStageId!, reordered);
          const seenKeys = new Set<string>();
          for (const v of prev) {
            const key = resolveStageIdForVideo(v) ?? "__unassigned__";
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              result.push(...(stageMap.get(key) || []));
            }
          }
          return result;
        }
        return prev;
      }

      const updated = { ...movedCard, kanban_stage_id: overStageId!, status: targetStageName ?? movedCard.status };

      // Remove the card from its current position
      const without = prev.filter((v) => v.id !== activeId);

      // Build per-stage groups preserving order
      const stageMap = new Map<string, Video[]>();
      for (const v of without) {
        const key = resolveStageIdForVideo(v) ?? "__unassigned__";
        if (!stageMap.has(key)) stageMap.set(key, []);
        stageMap.get(key)!.push(v);
      }

      // Insert into target column at the hovered card's position
      const targetVideos = stageMap.get(overStageId!) || [];
      if (overId.startsWith("column::")) {
        targetVideos.push(updated);
      } else {
        const overIndex = targetVideos.findIndex((v) => v.id === overId);
        if (overIndex >= 0) {
          targetVideos.splice(overIndex, 0, updated);
        } else {
          targetVideos.push(updated);
        }
      }
      stageMap.set(overStageId!, targetVideos);

      // Rebuild flat array preserving stage-group order
      const result: Video[] = [];
      const seenStageKeys = new Set<string>();
      for (const v of prev) {
        const key = resolveStageIdForVideo(v) ?? "__unassigned__";
        if (!seenStageKeys.has(key)) {
          seenStageKeys.add(key);
          result.push(...(stageMap.get(key) || []));
        }
      }
      if (!seenStageKeys.has(overStageId!)) {
        result.push(...(stageMap.get(overStageId!) || []));
      }
      return result;
    });
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveVideo(null);
    setActiveStage(null);
    setIsDragging(false);
    setIsOverCompletionZone(false);

    if (!over) {
      dragOriginStageRef.current = null;
      if (!previewMode) {
        invalidateKanban(projectId); // revert to server state
      }
      return;
    }

    const activeId = active.id as string;

    // Column drag end — persist new order (two-phase to avoid unique constraint on order_index)
    if (activeId.startsWith("column::")) {
      dragOriginStageRef.current = null;
      if (canManageStages && !previewMode) {
        const currentStages = stagesRef.current;
        try {
          const offset = 10000;
          const bumpPromises = currentStages.map((stage, index) =>
            apiFetch(`/api/projects/${projectId}/stages/${stage.id}`, {
              method: "PATCH",
              body: JSON.stringify({ order_index: offset + index }),
            })
          );
          const bumpResults = await Promise.all(bumpPromises);
          if (bumpResults.some((res) => !res.ok)) {
            throw new Error("Stage update failed");
          }
          const normalizePromises = currentStages.map((stage, index) =>
            apiFetch(`/api/projects/${projectId}/stages/${stage.id}`, {
              method: "PATCH",
              body: JSON.stringify({ order_index: index }),
            })
          );
          const normalizeResults = await Promise.all(normalizePromises);
          if (normalizeResults.some((res) => !res.ok)) {
            throw new Error("Stage update failed");
          }
        } catch (error) {
          console.error("Error persisting column order:", error);
          toast({
            title: "Reorder failed",
            description: "Please refresh to see current order",
            variant: "destructive",
          });
          invalidateKanban(projectId); // revert on failure
        }
      }
      return;
    }

    const videoId = activeId;
    const video = videosForRender.find((v) => v.id === videoId);

    if (over.id === "__completion_zone__") {
      if (video && canCompleteVideo) {
        if (video.is_completed) {
          toast({
            title: "Already completed",
            description: "This video has already been marked as complete.",
            variant: "destructive",
          });
          return;
        }
        setVideoToComplete(video);
        setCompletionModalOpen(true);
      }
      return;
    }

    // Determine where it was dropped
    const overId = over.id as string;
    let newStageId: string | null = null;
    if (overId.startsWith("column::")) {
      const overStageId = overId.replace("column::", "");
      const overStage = stagesForRender.find((s) => s.id === overStageId);
      if (overStage) newStageId = overStage.id;
    } else {
      const overVideo = videosForRender.find((v) => v.id === overId);
      if (overVideo) newStageId = resolveStageIdForVideo(overVideo);
    }

    if (!newStageId) return;

    // Use the original stage from drag start to detect cross-column moves,
    // since handleDragOver already moved the card for smooth animation.
    const originStageId = dragOriginStageRef.current;
    dragOriginStageRef.current = null;
    const isCrossColumnMove = originStageId != null && originStageId !== newStageId;

    // Same column reorder — persist new order (same principle as Edit Board column order: two-phase PATCH)
    if (!isCrossColumnMove && video && !previewMode) {
      const sameStageVideos = videos.filter((v) => resolveStageIdForVideo(v) === newStageId);
      if (sameStageVideos.length === 0) return;
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const offset = 10000;
      try {
        const bumpPromises = sameStageVideos.map((v, index) =>
          apiFetch(`/api/projects/${projectId}/videos/${v.id}`, {
            method: "PATCH",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ order_index: offset + index }),
          })
        );
        const bumpResults = await Promise.all(bumpPromises);
        if (bumpResults.some((res) => !res.ok)) {
          throw new Error("Failed to update order");
        }
        const normalizePromises = sameStageVideos.map((v, index) =>
          apiFetch(`/api/projects/${projectId}/videos/${v.id}`, {
            method: "PATCH",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ order_index: index }),
          })
        );
        const normalizeResults = await Promise.all(normalizePromises);
        if (normalizeResults.some((res) => !res.ok)) {
          throw new Error("Failed to update order");
        }
      } catch (err) {
        console.error("Error persisting card order:", err);
        invalidateKanban(projectId);
      }
      return;
    }

    // Cross-column move - update status
    // Card was already moved to the target column in handleDragOver for smooth animation.
    // We just need to persist the change and handle errors.
    const targetStage = stagesForRender.find((s) => s.id === newStageId);
    const targetStatusName = targetStage?.name ?? video?.status ?? "";

    // Snapshot the ORIGINAL stage (before handleDragOver moved it) for rollback on failure
    const previousStageId = originStageId;
    const originStageName = stagesForRender.find((s) => s.id === originStageId)?.name;
    const previousStatus = originStageName ?? video?.status ?? "";

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        // Send both for robustness:
        // - `kanban_stage_id` keeps duplicate column titles from merging in the UI.
        // - `status` is a fallback if backend can't resolve the stage id for any reason.
        body: JSON.stringify({ kanban_stage_id: newStageId, status: targetStatusName }),
      });

      if (res.ok) {
        // Patch the React Query cache so the sync effect doesn't overwrite
        // the optimistic update with stale data.
        const queryKey = boardId
          ? [KANBAN_QUERY_KEY, projectId, boardId]
          : [KANBAN_QUERY_KEY, projectId];
        queryClient.setQueriesData<any>({ queryKey }, (old: any) => {
          if (!old) return old;
          return {
            ...old,
            videos: old.videos.map((v: any) =>
              v.id === videoId
                ? { ...v, kanban_stage_id: newStageId, status: targetStatusName }
                : v
            ),
          };
        });
      } else {
        let errBody: string | null = null;
        try {
          errBody = await res.text();
        } catch {
          errBody = null;
        }
        const msg = errBody ? errBody.slice(0, 240) : `HTTP ${res.status}`;
        console.error("Error updating video status", { resStatus: res.status, msg });
        // Revert optimistic update locally instead of full refetch
        setVideos((prev) =>
          prev.map((v) =>
            v.id === videoId
              ? { ...v, kanban_stage_id: previousStageId, status: previousStatus }
              : v
          )
        );
        toast({
          title: "Error",
          description: `Failed to move item: ${msg}`,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error updating video status:", error);
      // Revert optimistic update locally instead of full refetch
      setVideos((prev) =>
        prev.map((v) =>
          v.id === videoId
            ? { ...v, kanban_stage_id: previousStageId, status: previousStatus }
            : v
        )
      );
      toast({
        title: "Error",
        description: "Failed to move item",
        variant: "destructive",
      });
    }
  };

  const handleCompletionSuccess = () => {
    if (videoToComplete) {
      const completedId = videoToComplete.id;

      setVideos((prev) => prev.filter((v) => v.id !== completedId));
      setArchivedVideos((prev) => {
        const exists = prev.some((v) => v.id === completedId);
        return exists ? prev : [...prev, { ...videoToComplete, is_completed: true, is_archived: true, status: 'Completed' }];
      });
    }

    setVideoToComplete(null);
    setCompletionModalOpen(false);

    // Trigger celebration animation
    setShowCelebration(true);
    setTimeout(() => setShowCelebration(false), 2500);

    toast({
      title: "Item completed",
      description:
        "The item has been archived and payouts are pending approval.",
    });
  };

  const filteredArchivedVideos = archivedVideosForRender.filter((v) =>
    v.title.toLowerCase().includes(archiveSearch.toLowerCase())
  );

  // ─── Board Search (Ctrl+F) ───
  const allBoardCards = useMemo(() => {
    const results: { id: string; title: string; stage: string; completed: boolean }[] = [];
    for (const v of videosForRender) {
      results.push({ id: v.id, title: v.title, stage: v.status, completed: false });
    }
    for (const v of archivedVideosForRender) {
      results.push({ id: v.id, title: v.title, stage: "Completed", completed: true });
    }
    return results;
  }, [videosForRender, archivedVideosForRender]);

  const boardSearchResults = useMemo(() => {
    if (!boardSearchQuery.trim()) return allBoardCards;
    const q = boardSearchQuery.toLowerCase();
    return allBoardCards.filter(
      (r) => r.title.toLowerCase().includes(q) || r.stage.toLowerCase().includes(q)
    );
  }, [boardSearchQuery, allBoardCards]);

  // Intercept Ctrl+F / Cmd+F to open board search instead of browser search
  useEffect(() => {
    if (previewMode) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "f") {
        e.preventDefault();
        setBoardSearchOpen(true);
        setBoardSearchQuery("");
        setBoardSearchIndex(0);
        setTimeout(() => boardSearchRef.current?.focus(), 50);
      }
      if (e.key === "Escape" && boardSearchOpen) {
        setBoardSearchOpen(false);
        setBoardSearchQuery("");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [boardSearchOpen, previewMode]);

  const handleBoardSearchNav = (direction: "up" | "down") => {
    if (boardSearchResults.length === 0) return;
    setBoardSearchIndex((prev) => {
      if (direction === "down") return (prev + 1) % boardSearchResults.length;
      return (prev - 1 + boardSearchResults.length) % boardSearchResults.length;
    });
  };

  const handleBoardSearchSelect = (id: string, completed: boolean) => {
    if (completed) {
      setShowArchive(true);
    }
    const video =
      videosForRender.find((x) => x.id === id) ??
      archivedVideosForRender.find((x) => x.id === id);
    if (video) {
      onEditVideo(video as unknown as KanbanVideo);
    }
    setBoardSearchOpen(false);
    setBoardSearchQuery("");
  };

  const getVideosForStage = (stageId: string) => {
    return videosByStageId.get(stageId) ?? [];
  };

  if (error) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center max-w-md p-6">
            <h2 className="text-xl font-semibold mb-2">
              Database Setup Required
            </h2>
            <p className="text-muted-foreground mb-4">{error}</p>
            <div className="text-sm text-left bg-muted p-4 rounded-lg">
              <p className="font-semibold mb-2">To set up the database:</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>Go to your Supabase dashboard</li>
                <li>Click &quot;SQL Editor&quot; in the sidebar</li>
                <li>Create a new query</li>
                <li>Copy and paste the migration file content</li>
                <li>Run the query</li>
                <li>Refresh this page</li>
              </ol>
              <p className="mt-3 text-xs text-muted-foreground">
                Migration file:{" "}
                <code>
                  supabase/migrations/20250104_create_video_production_system.sql
                </code>
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full overflow-hidden relative">
      {/* Board Search (Ctrl+F) — backdrop + centered modal */}
      {boardSearchOpen && !previewMode && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/25"
            onClick={() => { setBoardSearchOpen(false); setBoardSearchQuery(""); }}
          />
          <div className="absolute top-12 left-1/2 -translate-x-1/2 z-50 w-full max-w-lg animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="mx-4 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
              {/* Search input */}
              <div className="flex items-center gap-3 px-4 h-12 border-b border-gray-100">
                <Search className="h-4 w-4 text-gray-400 shrink-0" />
                <input
                  ref={boardSearchRef}
                  type="text"
                  value={boardSearchQuery}
                  onChange={(e) => { setBoardSearchQuery(e.target.value); setBoardSearchIndex(0); }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") { e.preventDefault(); handleBoardSearchNav("down"); }
                    if (e.key === "ArrowUp") { e.preventDefault(); handleBoardSearchNav("up"); }
                    if (e.key === "Enter" && boardSearchResults.length > 0) {
                      e.preventDefault();
                      const r = boardSearchResults[boardSearchIndex];
                      handleBoardSearchSelect(r.id, r.completed);
                    }
                    if (e.key === "Escape") {
                      setBoardSearchOpen(false);
                      setBoardSearchQuery("");
                    }
                  }}
                  placeholder="Search all cards..."
                  className="flex-1 text-[14px] text-gray-900 placeholder:text-gray-400 bg-transparent outline-none"
                  autoFocus
                />
                <span className="text-[11px] text-gray-400 tabular-nums shrink-0">
                  {boardSearchResults.length} {boardSearchResults.length === 1 ? "card" : "cards"}
                </span>
                <kbd className="hidden sm:inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-mono text-gray-400">
                  esc
                </kbd>
              </div>

              {/* Results list — always visible */}
              <div className="max-h-[320px] overflow-y-auto">
                {boardSearchResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 px-4">
                    <Search className="h-5 w-5 text-gray-300 mb-2" />
                    <p className="text-sm text-gray-400">No cards found</p>
                  </div>
                ) : (
                  <div className="py-1">
                    {boardSearchResults.map((r, i) => (
                      <button
                        key={r.id}
                        onClick={() => handleBoardSearchSelect(r.id, r.completed)}
                        className={cn(
                          "w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors",
                          i === boardSearchIndex ? "bg-gray-100" : "hover:bg-gray-50"
                        )}
                      >
                        <Circle className={cn(
                          "h-3.5 w-3.5 shrink-0 stroke-[2]",
                          r.completed ? "text-blue-500" : "text-gray-300"
                        )} />
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-medium text-gray-900 truncate">
                            {r.title}
                          </p>
                        </div>
                        <span className={cn(
                          "text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0",
                          r.completed ? "bg-blue-50 text-blue-600" : "bg-gray-100 text-gray-500"
                        )}>
                          {r.stage}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer hint */}
              <div className="flex items-center gap-3 px-4 py-2 border-t border-gray-100 text-[11px] text-gray-400">
                <span className="flex items-center gap-1">
                  <kbd className="rounded bg-gray-100 px-1 py-0.5 font-mono text-[10px]">↑↓</kbd>
                  navigate
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="rounded bg-gray-100 px-1 py-0.5 font-mono text-[10px]">↵</kbd>
                  open
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      { }
      <div className="flex flex-col flex-1 w-full min-w-0 overflow-x-auto overflow-y-hidden">
        {!previewMode && (kanbanQuery.isLoading || (!kanbanQuery.data && !stages.length)) ? (
          <KanbanSkeleton />
        ) : stagesForRender.length === 0 ? (
          <div className="h-full w-full flex items-start justify-center pt-24">
            <BoardSetupWizard
              projectId={projectId}
              onColumnsCreated={() => {
                if (!previewMode) {
                  invalidateKanban(projectId);
                }
              }}
              onCreateColumn={createColumnInstantly}
            />
          </div>
        ) : (
          <div className="flex flex-1 min-h-0 w-full">
            <DndContext
              sensors={sensors}
              collisionDetection={pointerWithin}
              measuring={{
                droppable: {
                  strategy: MeasuringStrategy.Always,
                },
              }}
              autoScroll={!isOverCompletionZone}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragEnd={handleDragEnd}
            >
              <div className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden">
                <div className="inline-flex h-full pb-4 px-1.5 md:px-3">
                  <SortableContext
                    items={stagesForRender.map((s) => `column::${s.id}`)}
                    strategy={horizontalListSortingStrategy}
                  >
                    {stagesForRender.map((stage) => {
                      const stageVideos = getVideosForStage(stage.id);
                      return (
                        <SortableContext
                          key={stage.id}
                          items={stageVideos.map((v) => v.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          <KanbanColumn
                            projectId={projectId}
                            stage={stage}
                            videos={stageVideos}
                            allStages={
                              canMoveVideos
                                ? stagesForRender.map((s) => ({ id: s.id, name: s.name }))
                                : undefined
                            }
                            onVideoClick={(video) => onEditVideo(video as unknown as KanbanVideo)}
                            onAddItem={canCreateVideo ? (stageName) => onCreateVideo(stageName) : undefined}
                            onRename={canManageStages ? (newName) => renameColumn(stage.id, newName) : undefined}
                            onDelete={canManageStages ? () => deleteColumn(stage.id, stage.name) : undefined}
                            onVideoStatusChange={handleVideoStatusChange}
                            onVideoComplete={canCompleteVideo ? (videoId) => {
                              const video = videosForRender.find((v) => v.id === videoId);
                              if (video) {
                                if (video.is_completed) {
                                  toast({
                                    title: "Already completed",
                                    description: "This video has already been marked as complete.",
                                    variant: "destructive",
                                  });
                                  return;
                                }
                                setVideoToComplete(video);
                                setCompletionModalOpen(true);
                              }
                            } : undefined}
                            onVideoDelete={handleVideoDelete}
                            isDragging={isDragging && !activeStage}
                            activeVideo={activeVideo}
                            canManageStages={canManageStages}
                          />
                        </SortableContext>
                      );
                    })}
                  </SortableContext>

                  {/* Quick-add column — Trello-style inline form */}
                  {canManageStages && !previewMode && (
                    <div className="ml-1.5 md:ml-3 shrink-0 w-[240px] md:w-[280px] self-start">
                      {addColumnOpen ? (
                        <div className="rounded-xl bg-gray-100/80 p-2.5">
                          <input
                            ref={addColumnRef}
                            type="text"
                            value={addColumnName}
                            onChange={(e) => setAddColumnName(e.target.value)}
                            onKeyDown={async (e) => {
                              if (e.key === "Enter" && addColumnName.trim()) {
                                e.preventDefault();
                                setAddColumnLoading(true);
                                await createColumnInstantly(addColumnName);
                                setAddColumnName("");
                                setAddColumnLoading(false);
                                setTimeout(() => addColumnRef.current?.focus(), 50);
                              }
                              if (e.key === "Escape") {
                                setAddColumnOpen(false);
                                setAddColumnName("");
                              }
                            }}
                            placeholder="Enter column name..."
                            className="w-full px-3 py-2 rounded-lg bg-white border border-gray-200 text-[13px] text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400/20"
                            autoFocus
                            disabled={addColumnLoading}
                          />
                          <div className="flex items-center gap-2 mt-2">
                            <button
                              type="button"
                              onClick={async () => {
                                if (!addColumnName.trim()) return;
                                setAddColumnLoading(true);
                                await createColumnInstantly(addColumnName);
                                setAddColumnName("");
                                setAddColumnLoading(false);
                                setTimeout(() => addColumnRef.current?.focus(), 50);
                              }}
                              disabled={!addColumnName.trim() || addColumnLoading}
                              className="px-3 py-1.5 rounded-lg bg-blue-500 text-white text-[12px] font-medium hover:bg-blue-600 disabled:opacity-50 transition-colors"
                            >
                              Add column
                            </button>
                            <button
                              type="button"
                              onClick={() => { setAddColumnOpen(false); setAddColumnName(""); }}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-200/60 transition-colors"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAddColumnOpen(true);
                            setTimeout(() => addColumnRef.current?.focus(), 50);
                          }}
                          className="w-full h-10 flex items-center gap-2 px-3 rounded-xl bg-gray-100/60 hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-all text-[13px] font-medium"
                        >
                          <Plus className="h-4 w-4" />
                          Add another column
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Completed/Archive Section - fixed right sidebar, outside scroll */}
              {canCompleteVideo && (
                <div
                  className={cn(
                    "flex flex-col shrink-0 ml-1 mb-4 transition-all duration-300 ease-in-out rounded-xl",
                    showArchive
                      ? "w-72 bg-gray-100/80 border border-gray-200"
                      : "w-14 cursor-pointer bg-gray-100/60 hover:bg-gray-100 border border-gray-200 hover:border-gray-300 hover:shadow-sm"
                  )}
                  onClick={() => !showArchive && setShowArchive(true)}
                >
                  {showArchive ? (
                    <div className="p-3">
                      <div className="flex items-center gap-2 mb-3">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowArchive(false);
                          }}
                          className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                        <div className="h-6 w-6 rounded-lg bg-gray-100 flex items-center justify-center">
                          <Check className="h-3.5 w-3.5 text-gray-500" />
                        </div>
                        <span className="text-sm font-medium text-gray-700">
                          Completed
                        </span>
                        {archivedVideosForRender.length > 0 && (
                          <span className="ml-auto text-xs font-medium text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                            {archivedVideosForRender.length}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5 max-h-[calc(100vh-240px)] overflow-y-auto">
                        {filteredArchivedVideos.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-8 text-center">
                            <div className="h-10 w-10 rounded-xl bg-gray-100 flex items-center justify-center mb-2">
                              <Check className="h-5 w-5 text-gray-400" />
                            </div>
                            <span className="text-xs text-gray-400">
                              {archiveSearch ? "No matches" : "No completed items"}
                            </span>
                          </div>
                        ) : (
                          filteredArchivedVideos.map((video) => (
                            <CompletedVideoCard
                              key={video.id}
                              video={video}
                              projectId={projectId}
                              onClick={() => onEditVideo(video as unknown as KanbanVideo)}
                            />
                          ))
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center py-4 gap-3 group">
                      {/* Expand indicator */}
                      <div className="p-1.5 rounded-lg bg-gray-100 group-hover:bg-gray-200 transition-colors">
                        <ChevronLeft className="h-4 w-4 text-gray-400 group-hover:text-gray-600 transition-colors" />
                      </div>

                      <div className="flex-1 flex flex-col items-center justify-center gap-3">
                        {/* Icon */}
                        <div className="h-8 w-8 rounded-xl bg-gray-100 group-hover:bg-gray-200 flex items-center justify-center transition-colors">
                          <Check className="h-4 w-4 text-gray-500 group-hover:text-gray-600 transition-colors" />
                        </div>

                        {/* Label */}
                        <span className="text-[11px] font-medium text-gray-400 group-hover:text-gray-600 [writing-mode:vertical-rl] rotate-180 tracking-wider uppercase transition-colors">
                          Completed
                        </span>
                      </div>

                      {/* Count badge */}
                      {archivedVideosForRender.length > 0 && (
                        <span className="text-[11px] font-medium text-gray-500 bg-gray-100 group-hover:bg-gray-200 px-2 py-1 rounded-full tabular-nums transition-colors">
                          {archivedVideosForRender.length}
                        </span>
                      )}

                      {/* Click hint */}
                      <span className="text-[9px] text-gray-300 group-hover:text-gray-400 transition-colors">
                        Click
                      </span>
                    </div>
                  )}
                </div>
              )}

              {canCompleteVideo && (
                <CompletionDropZone
                  isOver={isOverCompletionZone}
                  isDragging={isDragging && !activeStage}
                />
              )}

              <DragOverlay
                dropAnimation={{
                  duration: 300,
                  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                {activeVideo ? (
                  <div style={{ width: '324px' }}>
                    <VideoCard
                      video={activeVideo}
                      onClick={() => { }}
                      projectId={projectId}
                      isOverlay
                    />
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>
        )}
      </div>

      { }
      {videoToComplete && (
        <VideoCompletionModal
          open={completionModalOpen}
          onOpenChange={(open) => {
            setCompletionModalOpen(open);
            if (!open) setVideoToComplete(null);
          }}
          projectId={projectId}
          videoId={videoToComplete.id}
          videoTitle={videoToComplete.title}
          currentAssignees={videoToComplete.assignees}
          onComplete={handleCompletionSuccess}
        />
      )}

      {/* Celebration burst overlay */}
      {showCelebration && <CelebrationBurst />}
    </div>
  );
});
