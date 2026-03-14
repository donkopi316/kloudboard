"use client";

import { useState, useEffect, useImperativeHandle, forwardRef, useRef, useCallback } from "react";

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
import { useBoardCursors } from "@/hooks/use-board-cursors";
import { CursorOverlay, CardHighlights, EditingIndicators } from "@/components/board/cursor-overlay";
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
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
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

// Completion celebration — cloud swoosh
function CelebrationBurst() {
  return (
    <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
      {/* Backdrop pulse */}
      <div
        className="absolute inset-0 bg-black/[0.03]"
        style={{ animation: "done-backdrop 2s ease-out forwards" }}
      />

      {/* Card */}
      <div
        className="relative flex flex-col items-center gap-3 px-14 py-10 rounded-3xl bg-white shadow-[0_24px_80px_rgba(0,0,0,0.12),0_0_0_1px_rgba(0,0,0,0.04)]"
        style={{ animation: "done-pop 2s cubic-bezier(0.16, 1, 0.3, 1) forwards" }}
      >
        {/* Cloud with check swoosh */}
        <div className="relative" style={{ animation: "done-cloud 2s cubic-bezier(0.34, 1.56, 0.64, 1) forwards" }}>
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
            {/* Cloud shape */}
            <path
              d="M16 44h32a12 12 0 0 0 1.5-23.9A19.5 19.5 0 0 0 12.2 24.5 12 12 0 0 0 16 44Z"
              fill="#3b82f6"
              style={{ animation: "done-cloud-fill 2s ease-out forwards" }}
            />
            {/* Checkmark */}
            <path
              d="M24 33l6 6 12-12"
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              style={{
                strokeDasharray: 30,
                strokeDashoffset: 30,
                animation: "done-stroke 0.4s ease-out 0.3s forwards",
              }}
            />
          </svg>
          {/* Swoosh rings */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className="w-16 h-16 rounded-full border-2 border-blue-400/40"
              style={{ animation: "done-ring 0.8s ease-out 0.2s forwards", opacity: 0 }}
            />
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className="w-16 h-16 rounded-full border-2 border-blue-300/25"
              style={{ animation: "done-ring 0.8s ease-out 0.4s forwards", opacity: 0 }}
            />
          </div>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="text-xl font-semibold text-gray-900 tracking-tight">Done!</span>
          <span className="text-sm text-gray-400">Card completed</span>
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
  onEditVideo: (videoId: string) => void;
  onManageStages?: () => void;
  onManageChecklists?: () => void;
  previewMode?: boolean;
  can?: (permission: string) => boolean;
  /** Current user info for cursor presence */
  currentUser?: { id: string; name: string; avatar_url?: string };
  /** Guest card visibility filter — when set, only matching cards are shown */
  guestFilter?: GuestFilter;
}

export interface KanbanBoardHandle {
  startCreatingColumn: () => void;
  broadcastCardEditing: (videoId: string, editing: boolean) => void;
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
  const [loading, setLoading] = useState(previewMode ? false : true);
  const initialLoadDoneRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [internalRefreshTrigger, setInternalRefreshTrigger] = useState(0);
  /** Cards being edited by remote users: videoId → { userId, userName } */
  const [remoteEditors, setRemoteEditors] = useState<Map<string, { userId: string; userName: string }>>(new Map());
  const [isOverCompletionZone, setIsOverCompletionZone] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [videoToComplete, setVideoToComplete] = useState<Video | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState("");
  const [showCelebration, setShowCelebration] = useState(false);
  const [highlightedColumnId, setHighlightedColumnId] = useState<string | null>(null);
  const [creatingColumn, setCreatingColumn] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { cursors, broadcastDragStart, broadcastDragEnd, broadcastBoardEvent, onBoardEvent } = useBoardCursors({
    boardId: previewMode ? undefined : boardId,
    userId: currentUser?.id,
    userName: currentUser?.name ?? "",
    userAvatar: currentUser?.avatar_url,
    containerRef: scrollContainerRef,
  });

  const { toast } = useToast();

  // Auto-scroll effect removed — completed section is now fixed on the right

  const createColumnInstantly = async () => {
    if (previewMode || creatingColumn) return;

    setCreatingColumn(true);
    // Scroll to show the placeholder
    setTimeout(() => {
      if (scrollContainerRef.current) {
        const el = scrollContainerRef.current;
        el.scrollTo({ left: el.scrollWidth - el.clientWidth, behavior: "smooth" });
      }
    }, 50);

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const columnNumber = stages.length + 1;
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
            order_index: created.order_index ?? stages.length + 1,
            created_at: created.created_at ?? new Date().toISOString(),
            updated_at: created.updated_at ?? new Date().toISOString(),
          };
          setStages((prev) => [...prev, newStage].sort((a, b) => a.order_index - b.order_index));
          setHighlightedColumnId(newStage.id);
          setTimeout(() => setHighlightedColumnId(null), 3000);
        } else {
          setInternalRefreshTrigger((prev) => prev + 1);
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
      setCreatingColumn(false);
    }
  };

  const handleVideoStatusChange = async (videoId: string, newStatus: string) => {
    // Update local state immediately
    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, status: newStatus } : v))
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
        body: JSON.stringify({ status: newStatus }),
      });

      if (!res.ok) {
        console.error("Error updating video status");
        fetchData();
      }
    } catch (error) {
      console.error("Error updating video status:", error);
      fetchData();
    }
  };

  const renameColumn = async (stageId: string, newName: string) => {
    if (previewMode) return;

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

      if (res.ok) {
        // Update local state immediately for responsiveness
        setStages((prev) =>
          prev.map((s) => (s.id === stageId ? { ...s, name: newName } : s))
        );
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to rename column",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to rename column",
        variant: "destructive",
      });
    }
  };

  const deleteColumn = async (stageId: string, stageName: string) => {
    if (previewMode) return;

    // Check if column has videos
    const columnVideos = videos.filter(v => v.status === stageName);
    if (columnVideos.length > 0) {
      toast({
        title: "Cannot delete column",
        description: `This column has ${columnVideos.length} card${columnVideos.length > 1 ? 's' : ''}. Move or delete them first.`,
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
    broadcastCardEditing: (videoId: string, editing: boolean) => {
      broadcastBoardEvent({ type: editing ? "card_editing_start" : "card_editing_end", videoId });
    },
  }));

  const canMoveVideos = can("board_move_video");
  const canManageStages = can("board_manage_stages");
  const canCreateVideos = can("board_create_video");
  const canDeleteVideos = can("board_delete_video");
  const canCompleteVideos = can("board_complete_video");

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

  useEffect(() => {
    if (!previewMode) {
      fetchData();
    }
  }, [projectId, boardId, refreshTrigger, internalRefreshTrigger, previewMode, initialStages]);

  // Listen for remote board events and apply them instantly
  useEffect(() => {
    return onBoardEvent((evt) => {
      if (evt.type === "card_moved" && evt.videoId && evt.newStatus) {
        setVideos((prev) =>
          prev.map((v) => v.id === evt.videoId ? { ...v, status: evt.newStatus! } : v)
        );
      } else if (evt.type === "card_deleted" && evt.videoId) {
        setVideos((prev) => prev.filter((v) => v.id !== evt.videoId));
      } else if (evt.type === "card_created" || evt.type === "column_reordered" || evt.type === "card_updated") {
        // Full refetch for complex mutations / detail changes
        fetchDataRef.current();
      } else if (evt.type === "card_editing_start" && evt.videoId) {
        setRemoteEditors((prev) => new Map(prev).set(evt.videoId!, { userId: evt.userId, userName: evt.userName || "Someone" }));
      } else if (evt.type === "card_editing_end" && evt.videoId) {
        setRemoteEditors((prev) => {
          if (!prev.has(evt.videoId!)) return prev;
          const next = new Map(prev);
          next.delete(evt.videoId!);
          return next;
        });
      }
    });
  }, [onBoardEvent]);

  // Broadcast card_updated when parent triggers a refresh (e.g. label/attachment changes)
  const prevRefreshRef = useRef(refreshTrigger);
  useEffect(() => {
    if (prevRefreshRef.current !== undefined && refreshTrigger !== prevRefreshRef.current) {
      broadcastBoardEvent({ type: "card_updated" });
    }
    prevRefreshRef.current = refreshTrigger;
  }, [refreshTrigger, broadcastBoardEvent]);

  const fetchData = async () => {
    try {
      if (!initialLoadDoneRef.current) setLoading(true);
      setError(null);

      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const stagesUrl = boardId
        ? `/api/projects/${projectId}/stages?board_id=${boardId}`
        : `/api/projects/${projectId}/stages`;
      const stagesRes = await fetch(stagesUrl, {
        credentials: "include",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
      });
      if (stagesRes.status === 404) {
        setStages([]);
      } else if (stagesRes.ok) {
        const stagesData = await stagesRes.json();
        const fetchedStages = stagesData.stages || [];
        setStages(fetchedStages);
      } else {
        const stagesData = await stagesRes.json().catch(() => ({}));
        setStages([]);
      }

      const videosUrl = boardId
        ? `/api/projects/${projectId}/videos?board_id=${boardId}`
        : `/api/projects/${projectId}/videos`;
      const videosRes = await fetch(videosUrl, {
        credentials: "include",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
      });
      if (videosRes.status === 404) {
        setVideos([]);
        setArchivedVideos([]);
      } else if (videosRes.ok) {
        const videosData = await videosRes.json();
        const allVideos = videosData.videos || [];
        const isCompleted = (v: Video) =>
          v.is_archived ||
          v.is_completed ||
          v.status === "Completed" ||
          !!v.completed_at;
        const activeVideos = allVideos.filter((v: Video) => !isCompleted(v));
        const archived = allVideos.filter((v: Video) => isCompleted(v));
        setVideos(activeVideos);
        setArchivedVideos(archived);
      } else {
        const videosData = await videosRes.json().catch(() => ({}));
        console.error("Videos API error:", {
          status: videosRes.status,
          statusText: videosRes.statusText,
          data: videosData,
        });
        setVideos([]);
        setArchivedVideos([]);
      }
    } catch (error) {
      console.error("Error fetching kanban data:", error);
      setStages([]);
      setVideos([]);
      setArchivedVideos([]);
      setError(null);
    } finally {
      setLoading(false);
      initialLoadDoneRef.current = true;
    }
  };

  // Keep a stable ref to fetchData so event listeners always call the latest version
  const fetchDataRef = useRef(fetchData);
  fetchDataRef.current = fetchData;

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const activeId = active.id as string;

    if (activeId.startsWith("column::")) {
      const stageId = activeId.replace("column::", "");
      const stage = stages.find((s) => s.id === stageId);
      setActiveStage(stage || null);
      setActiveVideo(null);
      setIsDragging(true);
      return;
    }

    const video = videos.find((v) => v.id === activeId);
    setActiveVideo(video || null);
    setActiveStage(null);
    setIsDragging(true);
    if (video) broadcastDragStart(video.id, video.title);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) {
      setIsOverCompletionZone(false);
      return;
    }

    const activeId = active.id as string;
    const overId = over.id as string;

    // Column drag — reorder columns in real-time
    if (activeId.startsWith("column::") && overId.startsWith("column::")) {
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

    if (overId === "__completion_zone__") {
      setIsOverCompletionZone(true);
      return;
    } else {
      setIsOverCompletionZone(false);
    }

    const activeVideo = videos.find((v) => v.id === activeId);
    if (!activeVideo) return;

    const activeStatus = activeVideo.status;

    let overStatus: string | undefined;

    // Check if hovering over a column (column::stageId)
    if (overId.startsWith("column::")) {
      const overStageId = overId.replace("column::", "");
      const overStage = stages.find((s) => s.id === overStageId);
      if (overStage) overStatus = overStage.name;
    } else if (stages.some((s) => s.name === overId)) {
      overStatus = overId;
    } else {
      const overVideo = videos.find((v) => v.id === overId);
      if (overVideo) {
        overStatus = overVideo.status;
      }
    }

    if (!overStatus) return;

    // Same column: reorder
    if (activeStatus === overStatus) {
      const overVideo = videos.find((v) => v.id === overId);
      if (!overVideo) return;
      setVideos((prev) => {
        const sameStatusVideos = prev.filter((v) => v.status === activeStatus);
        const oldIndex = sameStatusVideos.findIndex((v) => v.id === activeId);
        const newIndex = sameStatusVideos.findIndex((v) => v.id === overId);
        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return prev;
        const reordered = arrayMove(sameStatusVideos, oldIndex, newIndex);
        // Rebuild the full array preserving order of other statuses
        const result: Video[] = [];
        const statusMap = new Map<string, Video[]>();
        for (const v of prev) {
          if (v.status === activeStatus) continue;
          if (!statusMap.has(v.status)) statusMap.set(v.status, []);
          statusMap.get(v.status)!.push(v);
        }
        statusMap.set(activeStatus, reordered);
        // Maintain original ordering by status group
        const seenStatuses = new Set<string>();
        for (const v of prev) {
          if (!seenStatuses.has(v.status)) {
            seenStatuses.add(v.status);
            result.push(...(statusMap.get(v.status) || []));
          }
        }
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
    broadcastDragEnd();

    const droppedOnCompletion = over?.id === "__completion_zone__";
    if (!droppedOnCompletion) {
      setIsOverCompletionZone(false);
    }

    if (!over) {
      fetchData(); // revert to server state
      return;
    }

    const activeId = active.id as string;

    // Column drag end — persist new order (sequential to avoid connection issues)
    if (activeId.startsWith("column::")) {
      if (!previewMode) {
        const currentStages = stagesRef.current;
        try {
          for (let i = 0; i < currentStages.length; i++) {
            const res = await apiFetch(`/api/projects/${projectId}/stages/${currentStages[i].id}`, {
              method: "PATCH",
              body: JSON.stringify({ order_index: i }),
            });
            if (!res.ok) {
              console.error(`Failed to update stage ${currentStages[i].id} order:`, res.status);
              fetchData();
              return;
            }
          }
        } catch (error) {
          console.error("Error persisting column order:", error);
          fetchData();
        }
      }
      return;
    }

    const videoId = activeId;
    const video = videos.find((v) => v.id === videoId);

    if (over.id === "__completion_zone__") {
      if (video) {
        if (video.is_completed) {
          toast({
            title: "Already completed",
            description: "This card has already been marked as complete.",
            variant: "destructive",
          });
          return;
        }
        // Remove from active list immediately so it vanishes from the column
        setVideos((prev) => prev.filter((v) => v.id !== video.id));
        setVideoToComplete(video);
        setCompletionModalOpen(true);
      }
      return;
    }

    // Determine where it was dropped
    const overId = over.id as string;
    let newStatus: string | null = null;
    if (overId.startsWith("column::")) {
      const overStageId = overId.replace("column::", "");
      const overStage = stages.find((s) => s.id === overStageId);
      if (overStage) newStatus = overStage.name;
    } else if (stages.some((stage) => stage.name === overId)) {
      newStatus = overId;
    } else {
      const overVideo = videos.find((v) => v.id === overId);
      if (overVideo) newStatus = overVideo.status;
    }

    if (!newStatus) return;

    // Same column reorder - just keep the order from handleDragOver, no API call needed
    if (video && video.status === newStatus) {
      // The reorder was already applied in handleDragOver, just keep current state
      return;
    }

    // Cross-column move - update status
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId ? { ...v, status: newStatus as string } : v
      )
    );
    broadcastBoardEvent({ type: "card_moved", videoId, newStatus: newStatus as string });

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
        body: JSON.stringify({ status: newStatus }),
      });

      if (!res.ok) {
        console.error("Error updating video status");
        fetchData();
      }
    } catch (error) {
      console.error("Error updating video status:", error);
      fetchData();
    }
  };

  const handleCompletionSuccess = () => {
    // Clear videoToComplete first so the onOpenChange handler won't restore the card
    setVideoToComplete(null);
    setCompletionModalOpen(false);
    setIsOverCompletionZone(false);
    setInternalRefreshTrigger((prev) => prev + 1);

    // Trigger celebration animation
    setShowCelebration(true);
    setTimeout(() => setShowCelebration(false), 2500);

    toast({
      title: "Card completed",
      description:
        "The card has been archived and payouts are pending approval.",
    });
  };

  const handleVideoDelete = async (videoId: string) => {
    try {
      const res = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        setVideos((prev) => prev.filter((v) => v.id !== videoId));
        setArchivedVideos((prev) => prev.filter((v) => v.id !== videoId));
        toast({ title: "Card deleted" });
      } else {
        toast({ title: "Failed to delete card", variant: "destructive" });
      }
    } catch {
      toast({ title: "Failed to delete card", variant: "destructive" });
    }
  };

  const filteredArchivedVideos = archivedVideos.filter((v) =>
    v.title.toLowerCase().includes(archiveSearch.toLowerCase())
  );

  const getVideosForStage = (stageName: string) => {
    let filtered = videos.filter((v) => v.status === stageName);
    if (guestFilter && guestFilter.mode !== "all") {
      filtered = filtered.filter((v) => {
        if (guestFilter.mode === "assigned") {
          return v.assignees?.some(
            (a) => a.user_id === guestFilter.userId || a.user?.id === guestFilter.userId
          );
        }
        if (guestFilter.mode === "label" && guestFilter.labelIds?.length) {
          return v.labels?.some(
            (l) => guestFilter.labelIds!.includes(l.label?.id ?? l.id)
          );
        }
        return false;
      });
    }
    return filtered;
  };

  if (loading) {
    return <KanbanSkeleton />;
  }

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
      <div className="flex-1 w-full min-w-0 overflow-hidden">
        {stages.length === 0 ? (
          <div className="h-full w-full flex items-start justify-center pt-24">
            <BoardSetupWizard
              projectId={projectId}
              onColumnsCreated={() => setInternalRefreshTrigger((prev) => prev + 1)}
              onCreateColumn={createColumnInstantly}
            />
          </div>
        ) : (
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
            <div className="flex h-full relative">
              {/* Scrollable columns area */}
              <div ref={scrollContainerRef} className="flex-1 min-w-0 overflow-x-auto overflow-y-auto">
                <div className="inline-flex items-start h-full pb-4 -ml-3 relative">
                  <SortableContext
                    items={stages.map((s) => `column::${s.id}`)}
                    strategy={horizontalListSortingStrategy}
                  >
                    {stages.map((stage) => {
                      const stageVideos = getVideosForStage(stage.name);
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
                            allStages={canMoveVideos ? stages.map(s => ({ id: s.id, name: s.name })) : undefined}
                            onVideoClick={onEditVideo}
                            onAddItem={canCreateVideos ? (stageName) => onCreateVideo(stageName) : undefined}
                            onRename={canManageStages ? (newName) => renameColumn(stage.id, newName) : undefined}
                            onDelete={canManageStages ? () => deleteColumn(stage.id, stage.name) : undefined}
                            onVideoStatusChange={canMoveVideos ? handleVideoStatusChange : undefined}
                            onVideoDelete={canDeleteVideos ? handleVideoDelete : undefined}
                            onVideoComplete={canCompleteVideos ? (videoId) => {
                              const video = videos.find(v => v.id === videoId);
                              if (video) {
                                if (video.is_completed) {
                                  toast({
                                    title: "Already completed",
                                    description: "This card has already been marked as complete.",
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
                            isHighlighted={highlightedColumnId === stage.id}
                          />
                        </SortableContext>
                      );
                    })}
                  </SortableContext>

                  {/* Ghost placeholder while creating */}
                  {creatingColumn && (
                    <div className="flex-shrink-0 px-3 self-start animate-in fade-in slide-in-from-left-4 duration-200">
                      <div className="flex flex-col w-[340px] rounded-xl px-2.5 py-2.5 bg-gray-100/60 border-2 border-dashed border-gray-200">
                        <div className="flex items-center gap-1.5 mb-2.5">
                          <div className="h-3.5 w-3.5 rounded-full bg-gray-200 animate-pulse" />
                          <div className="h-3.5 w-24 rounded bg-gray-200 animate-pulse" />
                        </div>
                        <div className="flex items-center justify-center min-h-[100px] rounded-xl border border-dashed border-gray-200 bg-white/50">
                          <span className="text-[11px] text-gray-300">Creating column...</span>
                        </div>
                        <div className="mt-2 w-full py-2 rounded-lg flex items-center justify-center gap-1.5">
                          <div className="h-3 w-3 rounded bg-gray-200 animate-pulse" />
                          <div className="h-3 w-14 rounded bg-gray-200 animate-pulse" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Add Column Button */}
                  {!previewMode && !creatingColumn && canManageStages && (
                    <div className="flex-shrink-0 pr-3 self-start pt-1">
                      <button
                        onClick={createColumnInstantly}
                        className="w-9 h-9 rounded-lg border border-dashed border-gray-300 bg-white hover:bg-gray-50 hover:border-gray-400 flex items-center justify-center transition-colors"
                        title="Add column"
                      >
                        <Plus className="h-4 w-4 text-gray-400" />
                      </button>
                    </div>
                  )}
                </div>
                <CursorOverlay cursors={cursors} />
              </div>

              {/* Fixed Completed/Archive Section — pinned to right */}
              <div className="flex-shrink-0 flex items-start h-full border-l border-gray-200">
                <div
                  className={cn(
                    "relative flex flex-col flex-shrink-0 overflow-hidden h-full bg-gray-50/80",
                    !showArchive && "cursor-pointer hover:bg-gray-100"
                  )}
                  style={{
                    width: showArchive ? 288 : 44,
                    transition: "width 300ms cubic-bezier(0.25, 1, 0.5, 1)",
                  }}
                  onClick={() => { if (!showArchive) setShowArchive(true); }}
                >
                  {/* Expanded content — always rendered, clipped by overflow-hidden */}
                  <div className={cn(
                    "flex flex-col h-full w-72 transition-opacity duration-200",
                    showArchive ? "opacity-100 delay-100" : "opacity-0 pointer-events-none"
                  )}>
                    {/* Header — click to collapse */}
                    <button
                      onClick={(e) => { e.stopPropagation(); setShowArchive(false); }}
                      className="flex items-center gap-2 px-3 py-3 hover:bg-gray-100/80 transition-colors w-full text-left shrink-0"
                    >
                      <ChevronRight className="h-4 w-4 text-gray-400 shrink-0" />
                      <div className="h-5 w-5 rounded-md bg-gray-200/80 flex items-center justify-center shrink-0">
                        <Check className="h-3 w-3 text-gray-500" />
                      </div>
                      <span className="text-[13px] font-medium text-gray-700">
                        Completed
                      </span>
                      {archivedVideos.length > 0 && (
                        <span className="ml-auto text-[11px] font-medium text-gray-400 tabular-nums">
                          {archivedVideos.length}
                        </span>
                      )}
                    </button>

                    {/* Card list */}
                    <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1.5">
                      {filteredArchivedVideos.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-10 text-center">
                          <div className="h-10 w-10 rounded-xl bg-gray-100 flex items-center justify-center mb-2">
                            <Check className="h-5 w-5 text-gray-300" />
                          </div>
                          <span className="text-xs text-gray-400">
                            {archiveSearch ? "No matches" : "No completed cards"}
                          </span>
                        </div>
                      ) : (
                        filteredArchivedVideos.map((video) => (
                          <div key={video.id} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                            <CompletedVideoCard
                              video={video}
                              projectId={projectId}
                              onClick={() => onEditVideo(video.id)}
                              onDelete={() => handleVideoDelete(video.id)}
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Collapsed indicator — always rendered, clipped when expanded */}
                  <div className={cn(
                    "absolute inset-0 flex flex-col items-center py-4 gap-2 transition-opacity duration-150",
                    showArchive ? "opacity-0 pointer-events-none" : "opacity-100"
                  )}>
                    <div className="flex-1 flex flex-col items-center justify-center gap-2.5">
                      <div className="h-6 w-6 rounded-lg bg-gray-200/70 flex items-center justify-center">
                        <Check className="h-3 w-3 text-gray-500" />
                      </div>
                      <span className="text-[10px] font-medium text-gray-400 [writing-mode:vertical-rl] rotate-180 tracking-widest uppercase">
                        Completed
                      </span>
                    </div>
                    {archivedVideos.length > 0 && (
                      <span className="text-[10px] font-medium text-gray-500 bg-gray-200/70 h-5 min-w-5 flex items-center justify-center rounded-full tabular-nums px-1">
                        {archivedVideos.length}
                      </span>
                    )}
                  </div>
                </div>

                { }
                {canCompleteVideos && (
                  <CompletionDropZone
                    isOver={isOverCompletionZone}
                    isDragging={isDragging && !activeStage}
                  />
                )}
              </div>
            </div>

            <DragOverlay
              dropAnimation={isOverCompletionZone ? null : {
                duration: 300,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {activeVideo ? (
                <div style={{ width: '324px' }}>
                  <VideoCard
                    video={activeVideo}
                    onClick={() => { }}
                    isOverlay
                  />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
        <CardHighlights cursors={cursors} />
        <EditingIndicators editors={remoteEditors} />
      </div>

      { }
      {videoToComplete && (
        <VideoCompletionModal
          open={completionModalOpen}
          onOpenChange={(open) => {
            setCompletionModalOpen(open);
            if (!open) {
              // Dismissed without completing — restore the card to its column
              if (videoToComplete) {
                setVideos((prev) => {
                  if (prev.some((v) => v.id === videoToComplete.id)) return prev;
                  return [...prev, videoToComplete];
                });
              }
              setVideoToComplete(null);
              setIsOverCompletionZone(false);
            }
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
