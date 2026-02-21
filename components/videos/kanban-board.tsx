"use client";

import { useState, useEffect, useImperativeHandle, forwardRef } from "react";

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
      {/* Soft bottom glow */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 pointer-events-none transition-all duration-500 ease-out"
        style={{
          height: isOver ? "240px" : "160px",
          background: isOver
            ? "radial-gradient(ellipse 80% 100% at 50% 100%, rgba(59,130,246,0.18) 0%, transparent 70%)"
            : "radial-gradient(ellipse 80% 100% at 50% 100%, rgba(0,0,0,0.06) 0%, transparent 70%)",
        }}
      />

      {/* Drop zone — tall hitbox */}
      <div
        ref={setNodeRef}
        className="fixed bottom-0 left-0 right-0 z-50 h-[320px]"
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
    <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
      {/* Backdrop pulse */}
      <div
        className="absolute inset-0 bg-black/[0.03]"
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

interface KanbanBoardProps {
  projectId: string;
  boardId?: string;
  /** When this value changes, the board refetches stages and videos (e.g. after creating an item). */
  refreshTrigger?: number;
  /** When provided, board uses these stages and only fetches videos (avoids duplicate stages request). */
  initialStages?: KanbanStage[];
  onCreateVideo: (status?: string) => void;
  onEditVideo: (videoId: string) => void;
  onManageStages?: () => void;
  onManageChecklists?: () => void;
  previewMode?: boolean;
  can?: (permission: string) => boolean;
}

export interface KanbanBoardHandle {
  startCreatingColumn: () => void;
}

// Mock data for preview mode
const MOCK_STAGES: KanbanStage[] = [
  { id: "1", project_id: "mock", board_id: "mock-board", name: "Todo", color: "#6B7280", order_index: 0, created_at: "", updated_at: "" },
  { id: "2", project_id: "mock", board_id: "mock-board", name: "In Progress", color: "#3B82F6", order_index: 1, created_at: "", updated_at: "" },
  { id: "3", project_id: "mock", board_id: "mock-board", name: "Review", color: "#8B5CF6", order_index: 2, created_at: "", updated_at: "" },
];

const MOCK_VIDEOS: Video[] = [
  {
    id: "KLO-26",
    title: "(1) FINALIZE ALL PAGES",
    parent_name: "",
    status: "Todo",
    created_at: "2025-01-23T10:00:00Z",
    due_date: "2025-02-02T10:00:00Z",
    template: { id: "t1", name: "Beta Launch (Phase 1)", color: "#6366F1" },
    checklist_stats: { total: 8, completed: 0 },
    financial_summary: { income: 0, expenses: 0, net: 0 },
    assignees: [{ id: "a1", user: { id: "u1", email: "dk@example.com", full_name: "DK" } }],
  },
  {
    id: "KLO-37",
    title: "Assets page",
    parent_name: "(1) FINALIZE ALL PAGES",
    status: "Todo",
    created_at: "2025-01-23T10:00:00Z",
    due_date: "2025-01-29T10:00:00Z",
    template: { id: "t1", name: "Beta Launch (Phase 1)", color: "#6366F1" },
    checklist_stats: { total: 0, completed: 0 },
    financial_summary: { income: 0, expenses: 0, net: 0 },
    assignees: [{ id: "a1", user: { id: "u1", email: "dk@example.com", full_name: "DK" } }],
    attachments: [
      { id: "att1", file_url: "https://picsum.photos/seed/assets/400/300", file_type: "image" },
      { id: "att2", file_url: "https://picsum.photos/seed/design/400/300", file_type: "image" },
    ],
  },
  {
    id: "KLO-42",
    title: "Calendar page",
    parent_name: "(1) FINALIZE ALL PAGES",
    status: "Todo",
    created_at: "2025-01-23T10:00:00Z",
    due_date: "2025-01-30T10:00:00Z",
    template: { id: "t1", name: "Beta Launch (Phase 1)", color: "#6366F1" },
    checklist_stats: { total: 0, completed: 0 },
    financial_summary: { income: 0, expenses: 0, net: 0 },
    assignees: [{ id: "a1", user: { id: "u1", email: "dk@example.com", full_name: "DK" } }],
  },
  {
    id: "KLO-44",
    title: "Update UI similar to Linear",
    parent_name: "",
    status: "In Progress",
    created_at: "2025-01-23T10:00:00Z",
    due_date: "2025-01-24T10:00:00Z",
    template: { id: "t1", name: "Beta Launch (Phase 1)", color: "#6366F1" },
    checklist_stats: { total: 0, completed: 0 },
    financial_summary: { income: 0, expenses: 0, net: 0 },
    assignees: [{ id: "a1", user: { id: "u1", email: "dk@example.com", full_name: "DK" } }],
    attachments: [
      { id: "att3", file_url: "https://picsum.photos/seed/linear/400/300", file_type: "image" },
    ],
  },
  {
    id: "KLO-36",
    title: "Chat page",
    parent_name: "(1) FINALIZE ALL PAGES",
    status: "In Progress",
    created_at: "2025-01-23T10:00:00Z",
    due_date: "2025-01-25T10:00:00Z",
    template: { id: "t1", name: "Beta Launch (Phase 1)", color: "#6366F1" },
    checklist_stats: { total: 0, completed: 0 },
    financial_summary: { income: 0, expenses: 0, net: 0 },
    assignees: [{ id: "a1", user: { id: "u1", email: "dk@example.com", full_name: "DK" } }],
  },
  {
    id: "KLO-41",
    title: "Board page",
    parent_name: "(1) FINALIZE ALL PAGES",
    status: "Review",
    created_at: "2025-01-23T10:00:00Z",
    due_date: "2025-01-27T10:00:00Z",
    template: { id: "t1", name: "Beta Launch (Phase 1)", color: "#6366F1" },
    checklist_stats: { total: 0, completed: 0 },
    financial_summary: { income: 0, expenses: 0, net: 0 },
    assignees: [{ id: "a1", user: { id: "u1", email: "dk@example.com", full_name: "DK" } }],
    attachments: [
      { id: "att4", file_url: "https://picsum.photos/seed/board/400/300", file_type: "image" },
      { id: "att5", file_url: "https://picsum.photos/seed/kanban/400/300", file_type: "image" },
      { id: "att6", file_url: "https://picsum.photos/seed/workflow/400/300", file_type: "image" },
    ],
  },
];

export const KanbanBoard = forwardRef<KanbanBoardHandle, KanbanBoardProps>(function KanbanBoard({
  projectId,
  boardId,
  refreshTrigger,
  initialStages,
  onCreateVideo,
  onEditVideo,
  onManageStages,
  onManageChecklists,
  previewMode = false,
  can = () => true,
}, ref) {
  const [stages, setStages] = useState<KanbanStage[]>(initialStages?.length ? initialStages : (previewMode ? MOCK_STAGES : []));
  const [videos, setVideos] = useState<Video[]>(previewMode ? MOCK_VIDEOS : []);
  const [archivedVideos, setArchivedVideos] = useState<Video[]>([]);
  const [activeVideo, setActiveVideo] = useState<Video | null>(null);
  const [activeStage, setActiveStage] = useState<KanbanStage | null>(null);
  const [loading, setLoading] = useState(previewMode ? false : true);
  const [error, setError] = useState<string | null>(null);
  const [internalRefreshTrigger, setInternalRefreshTrigger] = useState(0);
  const [isOverCompletionZone, setIsOverCompletionZone] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [videoToComplete, setVideoToComplete] = useState<Video | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState("");
  const [showCelebration, setShowCelebration] = useState(false);
  const { toast } = useToast();

  const createColumnInstantly = async () => {
    if (previewMode) return;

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

  const fetchData = async () => {
    try {
      setLoading(true);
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

      // Videos are project-level (backend has no board-scoped videos)
      const videosRes = await fetch(`/api/projects/${projectId}/videos`, {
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
    }
  };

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
    setIsOverCompletionZone(false);

    if (!over) {
      fetchData(); // revert to server state
      return;
    }

    const activeId = active.id as string;

    // Column drag end — persist new order
    if (activeId.startsWith("column::")) {
      if (!previewMode) {
        // Persist updated order_index for each stage
        try {
          const supabase = createClient();
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token;

          await Promise.all(
            stages.map((stage, index) =>
              apiFetch(`/api/projects/${projectId}/stages/${stage.id}`, {
                method: "PATCH",
                credentials: "include",
                headers: {
                  "Content-Type": "application/json",
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ order_index: index }),
              })
            )
          );
        } catch (error) {
          console.error("Error persisting column order:", error);
          fetchData(); // revert on failure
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
    setVideoToComplete(null);
    setCompletionModalOpen(false);
    setInternalRefreshTrigger((prev) => prev + 1);

    // Trigger celebration animation
    setShowCelebration(true);
    setTimeout(() => setShowCelebration(false), 2500);

    toast({
      title: "Item completed",
      description:
        "The item has been archived and payouts are pending approval.",
    });
  };

  const filteredArchivedVideos = archivedVideos.filter((v) =>
    v.title.toLowerCase().includes(archiveSearch.toLowerCase())
  );

  const getVideosForStage = (stageName: string) => {
    return videos.filter((v) => v.status === stageName);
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
      <div className="flex-1 w-full min-w-0 overflow-x-auto overflow-y-auto">
        {stages.length === 0 ? (
          <div className="h-full w-full flex items-start justify-center pt-24">
            <BoardSetupWizard
              projectId={projectId}
              onColumnsCreated={() => setInternalRefreshTrigger((prev) => prev + 1)}
              onCreateColumn={createColumnInstantly}
            />
          </div>
        ) : (
          <div className="inline-flex min-h-full pb-4 -ml-3">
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
                        allStages={stages.map(s => ({ id: s.id, name: s.name }))}
                        onVideoClick={onEditVideo}
                        onAddItem={(stageName) => onCreateVideo(stageName)}
                        onRename={(newName) => renameColumn(stage.id, newName)}
                        onDelete={() => deleteColumn(stage.id, stage.name)}
                        onVideoStatusChange={handleVideoStatusChange}
                        onVideoComplete={(videoId) => {
                          const video = videos.find(v => v.id === videoId);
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
                        }}
                        isDragging={isDragging && !activeStage}
                        activeVideo={activeVideo}
                      />
                    </SortableContext>
                  );
                })}
              </SortableContext>

              {/* Completed/Archive Section */}
              <div
                className={cn(
                  "flex flex-col flex-shrink-0 transition-all duration-300 ease-in-out rounded-xl",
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
                      {archivedVideos.length > 0 && (
                        <span className="ml-auto text-xs font-medium text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                          {archivedVideos.length}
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
                            onClick={() => onEditVideo(video.id)}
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
                    {archivedVideos.length > 0 && (
                      <span className="text-[11px] font-medium text-gray-500 bg-gray-100 group-hover:bg-gray-200 px-2 py-1 rounded-full tabular-nums transition-colors">
                        {archivedVideos.length}
                      </span>
                    )}

                    {/* Click hint */}
                    <span className="text-[9px] text-gray-300 group-hover:text-gray-400 transition-colors">
                      Click
                    </span>
                  </div>
                )}
              </div>

              { }
              <CompletionDropZone
                isOver={isOverCompletionZone}
                isDragging={isDragging && !activeStage}
              />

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
