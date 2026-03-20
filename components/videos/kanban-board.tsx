"use client";

import { useState, useEffect, useImperativeHandle, forwardRef, useRef, useMemo, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";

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
  Plus,
  Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  useKanbanData,
  useInvalidateKanban,
  KANBAN_QUERY_KEY,
  type KanbanData,
} from "@/hooks/use-kanban-data";
import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import { BoardSetupWizard } from "@/components/board/board-setup-wizard";
import { cn } from "@/lib/utils";

/** Resolve which column a card belongs to; duplicate stage titles require `kanban_stage_id`. */
function effectiveStageIdForVideo(
  v: { status: string; kanban_stage_id?: string | null | undefined },
  stages: KanbanStage[],
): string {
  const sid =
    typeof v.kanban_stage_id === "string" ? v.kanban_stage_id.trim() : "";
  if (sid) return sid;
  const matches = stages
    .filter((s) => s.name === v.status)
    .sort((a, b) => a.order_index - b.order_index);
  return matches[0]?.id ?? "";
}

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
  /** Stable column id when set; avoids merging cards across same-named columns */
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
  /** When this value changes, the board refetches stages and videos (e.g. after creating an item). */
  refreshTrigger?: number;
  /** When provided, board uses these stages and only fetches videos (avoids duplicate stages request). */
  initialStages?: KanbanStage[];
  /** When provided in preview mode, uses these videos instead of mock data or fetching. */
  initialVideos?: Video[];
  onCreateVideo: (status?: string) => void;
  onEditVideo: (videoId: string, initialVideo?: Record<string, unknown> | null) => void;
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
  refreshTrigger,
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
  const [error, setError] = useState<string | null>(null);
  const [isOverCompletionZone, setIsOverCompletionZone] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [videoToComplete, setVideoToComplete] = useState<Video | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState("");
  const [showCelebration, setShowCelebration] = useState(false);
  const [addingColumn, setAddingColumn] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const invalidateKanban = useInvalidateKanban();
  const kanbanQuery = useKanbanData(projectId, {
    enabled: !previewMode,
    boardId,
  });

  const kanbanQueryKey = useMemo(
    () =>
      boardId
        ? ([KANBAN_QUERY_KEY, projectId, boardId] as const)
        : ([KANBAN_QUERY_KEY, projectId] as const),
    [projectId, boardId],
  );

  const patchKanbanVideoStatusInCache = useCallback(
    (
      videoId: string,
      newStatus: string,
      kanbanStageId?: string | null,
    ) => {
      if (previewMode) return;
      queryClient.setQueryData<KanbanData>(kanbanQueryKey, (old) => {
        if (!old) return old;
        return {
          ...old,
          videos: old.videos.map((v) => {
            if (v.id !== videoId) return v;
            const next: KanbanData["videos"][number] = { ...v, status: newStatus };
            if (kanbanStageId !== undefined) {
              (next as { kanban_stage_id?: string | null }).kanban_stage_id =
                kanbanStageId;
            }
            return next;
          }),
        };
      });
    },
    [previewMode, queryClient, kanbanQueryKey],
  );

  const replaceKanbanVideosInCache = useCallback(
    (nextVideos: Video[]) => {
      if (previewMode) return;
      queryClient.setQueryData<KanbanData>(kanbanQueryKey, (old) => {
        if (!old) return old;
        return { ...old, videos: nextVideos as KanbanData["videos"] };
      });
    },
    [previewMode, queryClient, kanbanQueryKey],
  );

  const appendStageToKanbanCache = useCallback(
    (stage: KanbanStage) => {
      if (previewMode) return;
      queryClient.setQueryData<KanbanData>(kanbanQueryKey, (old) => {
        if (!old) return old;
        const next = [...old.stages, stage].sort(
          (a, b) => a.order_index - b.order_index,
        );
        return { ...old, stages: next };
      });
    },
    [previewMode, queryClient, kanbanQueryKey],
  );

  useEffect(() => {
    if (previewMode) return;

    const handleUploadCompleted = (event: Event) => {
      const detail = (event as CustomEvent).detail as
        | undefined
        | {
          projectId?: string;
          parentId?: string;
          videoId?: string;
          storagePath?: string;
          fileName?: string;
          fileSize?: number;
          lastModified?: number;
        };

      if (!detail) return;
      if (!detail.projectId || detail.projectId !== projectId) return;
      // Only trigger kanban refresh when the upload is tied to a specific board video.
      if (!detail.videoId) return;

      // Force a fresh query so `VideoCard` receives updated `video.attachments`.
      invalidateKanban(projectId, boardId);
    };

    window.addEventListener("fileUploadCompleted", handleUploadCompleted as EventListener);
    return () => {
      window.removeEventListener(
        "fileUploadCompleted",
        handleUploadCompleted as EventListener,
      );
    };
  }, [previewMode, projectId, boardId, invalidateKanban]);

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

  // Render-time sources: when React Query has data ready, prefer it
  // to avoid a 1-frame mismatch caused by local state clearing.
  const stagesForRender = kanbanQuery.data?.stages ?? stages;
  const videosForRender =
    (kanbanQuery.data?.videos as unknown as Video[] | undefined) ?? videos;
  const archivedVideosForRender =
    (kanbanQuery.data?.archivedVideos as unknown as Video[] | undefined) ??
    archivedVideos;

  const createColumnInstantly = async () => {
    if (previewMode || addingColumn) return;

    setAddingColumn(true);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const columnNumber = stagesForRender.length + 1;
      const columnName = `Column ${columnNumber}`;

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
          appendStageToKanbanCache(newStage);
          setStages((prev) =>
            [...prev, newStage].sort((a, b) => a.order_index - b.order_index),
          );
        } else {
          invalidateKanban(projectId);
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
    } finally {
      setAddingColumn(false);
    }
  };

  const handleVideoStatusChange = async (
    videoId: string,
    newStatus: string,
    targetStageId?: string,
  ) => {
    const nameMatches = stagesForRender.filter((s) => s.name === newStatus);
    const resolvedStageId =
      targetStageId ??
      (nameMatches.length === 1 ? nameMatches[0].id : undefined);

    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? {
              ...v,
              status: newStatus,
              ...(resolvedStageId
                ? { kanban_stage_id: resolvedStageId }
                : {}),
            }
          : v,
      ),
    );
    patchKanbanVideoStatusInCache(videoId, newStatus, resolvedStageId);

    if (previewMode) return;

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const patchBody = resolvedStageId
        ? { kanban_stage_id: resolvedStageId }
        : { status: newStatus };

      const res = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(patchBody),
      });

      if (!res.ok) {
        console.error("Error updating video status");
        invalidateKanban(projectId, boardId);
      }
    } catch (error) {
      console.error("Error updating video status:", error);
      invalidateKanban(projectId, boardId);
    }
  };

  const renameColumn = async (
    stageId: string,
    newName: string,
    /** Header title before edit — guarantees we never skip PATCH when cache/state is out of sync */
    previousTitle: string,
  ): Promise<boolean> => {
    if (previewMode) return false;

    const trimmed = newName.trim();
    if (!trimmed) return false;

    const cached = queryClient.getQueryData<KanbanData>(kanbanQueryKey);
    const stageList = cached?.stages ?? stagesRef.current;
    const fromRow = stageList.find((s) => s.id === stageId);
    const oldName = (fromRow?.name ?? previousTitle).trim();
    if (!oldName || oldName === trimmed) return false;

    const nameDupes = (cached?.stages ?? stageList).filter((s) => s.name === oldName)
      .length;

    // Optimistically update stage title; only touch cards in *this* column (by stage id).
    queryClient.setQueryData<KanbanData>(kanbanQueryKey, (old) => {
      if (!old) return old;
      const bumpVideo = (v: KanbanData["videos"][number]) => {
        if ((v as { kanban_stage_id?: string }).kanban_stage_id === stageId) {
          return { ...v, status: trimmed };
        }
        if (
          !(v as { kanban_stage_id?: string }).kanban_stage_id &&
          v.status === oldName &&
          nameDupes <= 1
        ) {
          return { ...v, status: trimmed };
        }
        return v;
      };
      return {
        ...old,
        stages: old.stages.map((s) => (s.id === stageId ? { ...s, name: trimmed } : s)),
        videos: old.videos.map(bumpVideo),
        archivedVideos: old.archivedVideos.map(bumpVideo),
      };
    });

    setStages((prev) => prev.map((s) => (s.id === stageId ? { ...s, name: trimmed } : s)));
    setVideos((prev) =>
      prev.map((v) => {
        if (v.kanban_stage_id === stageId) return { ...v, status: trimmed };
        if (!v.kanban_stage_id && v.status === oldName && nameDupes <= 1) {
          return { ...v, status: trimmed };
        }
        return v;
      }),
    );
    setArchivedVideos((prev) =>
      prev.map((v) => {
        if (v.kanban_stage_id === stageId) return { ...v, status: trimmed };
        if (!v.kanban_stage_id && v.status === oldName && nameDupes <= 1) {
          return { ...v, status: trimmed };
        }
        return v;
      }),
    );

    // Nest backend: PATCH kanban_stages + migrate videos.status (StagesService.updateStage)
    try {
      const res = await apiFetch(`/api/projects/${projectId}/stages/${stageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description:
            (error as { message?: string; error?: string }).message ||
            (error as { error?: string }).error ||
            "Failed to rename column",
          variant: "destructive",
        });
        invalidateKanban(projectId, boardId);
        return false;
      }
      return true;
    } catch {
      toast({
        title: "Error",
        description: "Failed to rename column",
        variant: "destructive",
      });
      invalidateKanban(projectId, boardId);
      return false;
    }
  };

  const deleteColumn = async (stageId: string, stageName: string) => {
    if (previewMode) return;

    // Check if column has videos (by stage id so duplicate titles don’t merge)
    const columnVideos = videosForRender.filter(
      (v) => effectiveStageIdForVideo(v, stagesForRender) === stageId,
    );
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

  const videosByStageId = useMemo(() => {
    const map = new Map<string, Video[]>();
    for (const v of videosForRender) {
      const sid = effectiveStageIdForVideo(v, stagesForRender);
      if (!sid) continue;
      const list = map.get(sid);
      if (list) list.push(v);
      else map.set(sid, [v]);
    }
    return map;
  }, [videosForRender, stagesForRender]);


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

    const activeColId = effectiveStageIdForVideo(activeVideo, stagesForRender);

    let overColId: string | undefined;

    if (overId.startsWith("column::")) {
      overColId = overId.replace("column::", "");
    } else {
      const named = stagesForRender.find((s) => s.name === overId);
      if (named) overColId = named.id;
      else {
        const overVideo = videosForRender.find((v) => v.id === overId);
        if (overVideo) {
          overColId = effectiveStageIdForVideo(overVideo, stagesForRender);
        }
      }
    }

    if (!overColId) return;

    // Same column: reorder
    if (activeColId === overColId) {
      const overVideo = videosForRender.find((v) => v.id === overId);
      if (!overVideo) return;
      setVideos((prev) => {
        const sameColVideos = prev.filter(
          (v) => effectiveStageIdForVideo(v, stagesForRender) === activeColId,
        );
        const oldIndex = sameColVideos.findIndex((v) => v.id === activeId);
        const newIndex = sameColVideos.findIndex((v) => v.id === overId);
        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return prev;
        const reordered = arrayMove(sameColVideos, oldIndex, newIndex);
        const colMap = new Map<string, Video[]>();
        for (const v of prev) {
          const cid = effectiveStageIdForVideo(v, stagesForRender);
          if (cid === activeColId) continue;
          if (!colMap.has(cid)) colMap.set(cid, []);
          colMap.get(cid)!.push(v);
        }
        colMap.set(activeColId, reordered);
        const seenColIds = new Set<string>();
        const result: Video[] = [];
        for (const v of prev) {
          const cid = effectiveStageIdForVideo(v, stagesForRender);
          if (!seenColIds.has(cid)) {
            seenColIds.add(cid);
            result.push(...(colMap.get(cid) || []));
          }
        }
        replaceKanbanVideosInCache(result);
        return result;
      });
      return;
    }

    // Different column: don't move during drag.
    // The GhostCard in the target column shows the drop preview.
    // Status change happens in handleDragEnd.
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveVideo(null);
    setActiveStage(null);
    setIsDragging(false);
    setIsOverCompletionZone(false);

    if (!over) {
      if (!previewMode) {
        invalidateKanban(projectId); // revert to server state
      }
      return;
    }

    const activeId = active.id as string;

    // Column drag end — persist new order (two-phase to avoid unique constraint on order_index)
    if (activeId.startsWith("column::")) {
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

    const overId = over.id as string;
    let targetStage: KanbanStage | null = null;
    if (overId.startsWith("column::")) {
      const oid = overId.replace("column::", "");
      targetStage = stagesForRender.find((s) => s.id === oid) ?? null;
    } else if (stagesForRender.some((s) => s.name === overId)) {
      targetStage = stagesForRender.find((s) => s.name === overId) ?? null;
    } else {
      const overVideo = videosForRender.find((v) => v.id === overId);
      if (overVideo) {
        const cid = effectiveStageIdForVideo(overVideo, stagesForRender);
        targetStage = stagesForRender.find((s) => s.id === cid) ?? null;
      }
    }

    if (!targetStage || !video) return;

    const newStatus = targetStage.name;
    const newStageId = targetStage.id;

    // Same column reorder — persist new order (same principle as Edit Board column order: two-phase PATCH)
    if (effectiveStageIdForVideo(video, stagesForRender) === newStageId && !previewMode) {
      const sameStatusVideos = videosForRender.filter(
        (v) => effectiveStageIdForVideo(v, stagesForRender) === newStageId,
      );
      if (sameStatusVideos.length === 0) return;
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const offset = 10000;
      try {
        const bumpPromises = sameStatusVideos.map((v, index) =>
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
        const normalizePromises = sameStatusVideos.map((v, index) =>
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

    // Cross-column move — persist stage id so duplicate column titles stay distinct
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? { ...v, status: newStatus, kanban_stage_id: newStageId }
          : v,
      ),
    );
    patchKanbanVideoStatusInCache(videoId, newStatus, newStageId);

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
        body: JSON.stringify({ kanban_stage_id: newStageId }),
      });

      if (!res.ok) {
        console.error("Error updating video status");
        toast({
          title: "Error",
          description: "Failed to move item",
          variant: "destructive",
        });
        invalidateKanban(projectId, boardId);
      }
    } catch (error) {
      console.error("Error updating video status:", error);
      toast({
        title: "Error",
        description: "Failed to move item",
        variant: "destructive",
      });
      invalidateKanban(projectId, boardId);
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
                <li>Click "SQL Editor" in the sidebar</li>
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
    <div className="flex flex-col h-full w-full overflow-hidden">
      { }
      <div className="flex flex-col flex-1 w-full min-w-0 overflow-x-auto overflow-y-hidden">
        {!previewMode && (kanbanQuery.isLoading || kanbanQuery.isFetching || !kanbanQuery.data) ? (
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
                <div className="inline-flex h-full pb-4 -ml-3 pr-10">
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
                            onAddItem={canCreateVideo ? (stageName) => onCreateVideo(stageName) : undefined}
                            onRename={
                              canManageStages
                                ? (newName) => renameColumn(stage.id, newName, stage.name)
                                : undefined
                            }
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
                            isDragging={isDragging && !activeStage}
                            activeVideo={activeVideo}
                            canManageStages={canManageStages}
                            onVideoClick={(video) => onEditVideo(video.id, video as any)}
                          />
                        </SortableContext>
                      );
                    })}
                  </SortableContext>

                  {/* Quick-add column button at right edge (Trello-style) */}
                  {canManageStages && !previewMode && (
                    <button
                      type="button"
                      disabled={addingColumn}
                      aria-busy={addingColumn}
                      onClick={createColumnInstantly}
                      className={cn(
                        "ml-3 h-12 flex items-center gap-2 shrink-0 px-3 py-2 rounded-xl border border-dashed border-gray-200 bg-white/70 hover:bg-gray-50 hover:border-gray-300 hover:shadow-sm transition-all text-sm text-gray-600",
                        addingColumn &&
                        "opacity-80 cursor-wait hover:bg-white/70 hover:border-gray-200 hover:shadow-none",
                      )}
                    >
                      {addingColumn ? (
                        <>
                          <Loader2
                            className="h-4 w-4 text-gray-500 animate-spin shrink-0"
                            aria-hidden
                          />
                          <span className="font-medium whitespace-nowrap">
                            Adding column…
                          </span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4 text-gray-500 shrink-0" />
                          <span className="font-medium whitespace-nowrap">
                            Add another column
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Completed/Archive Section - fixed right sidebar, outside scroll */}
              {canCompleteVideo && (
                <div
                  className={cn(
                    "flex flex-col shrink-0 ml-3 mb-4 transition-all duration-300 ease-in-out rounded-xl",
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
                              onClick={() => onEditVideo(video.id, video as any)}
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
