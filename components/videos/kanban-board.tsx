"use client";

import { useState, useEffect, useMemo } from "react";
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
} from "@dnd-kit/sortable";

const MeasuringStrategy = {
  Always: 0,
  BeforeDragging: 1,
  WhileDragging: 2,
} as const;

import { KanbanStage } from "@/lib/types/video.types";
import { KanbanColumn } from "./kanban-column";
import { VideoCard } from "./VideoCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { KanbanSkeleton } from "@/components/skeletons/kanban-skeleton";
import { BoardSetupWizard } from "@/components/board/board-setup-wizard";
import { cn } from "@/lib/utils";

function TemplateCardOverlay({ template, stageColor }: { template: TemplateForBoard; stageColor?: string }) {
  return (
    <Card className="w-80 shadow-lg bg-white cursor-grabbing opacity-95">
      <CardHeader className="p-3 pb-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-base leading-tight">{template.name}</CardTitle>
            {template.description ? (
              <CardDescription className="mt-1 text-sm">{template.description}</CardDescription>
            ) : null}
          </div>
          <div
            className="w-4 h-4 rounded-full shrink-0"
            style={{ backgroundColor: stageColor || template.color || "#6366f1" }}
          />
        </div>
      </CardHeader>
      <CardContent className="p-3 pt-1">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{template.checklist_items?.length ?? 0} checklist items</span>
          <span>Used {template.use_count ?? 0} times</span>
        </div>
      </CardContent>
    </Card>
  );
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
    <div
      ref={setNodeRef}
      className={`fixed right-0 top-0 bottom-0 w-[10%] min-w-[80px] z-50 flex items-center justify-center transition-all duration-200 ${isOver
        ? "bg-green-500/30 border-l-4 border-green-500"
        : "bg-gray-500/10 border-l-4 border-gray-400/50"
        }`}
    >
      <div
        className={`flex flex-col items-center gap-2 transition-transform ${isOver ? "scale-110" : "scale-100"
          }`}
      >
        <div
          className={`p-3 rounded-full ${isOver ? "bg-green-500 text-white" : "bg-gray-200 text-gray-600"
            }`}
        >
          <Check className="h-6 w-6" />
        </div>
        <span
          className={`text-sm font-medium ${isOver ? "text-green-700" : "text-gray-600"
            }`}
        >
          {isOver ? "Release to complete" : "Drop to complete"}
        </span>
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
    is_cover?: boolean;
  }>;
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

interface TemplateForBoard {
  id: string;
  name: string;
  description?: string;
  color?: string;
  checklist_items?: { stage_name?: string }[];
  use_count?: number;
}

interface KanbanBoardProps {
  projectId: string;
  stagesFromParent?: KanbanStage[] | null;
  refreshKey?: number;
  optimisticVideo?: { id: string; title: string; status: string;[k: string]: unknown } | null;
  onCreateVideo: () => void;
  onEditVideo: (videoId: string, initialVideo?: Record<string, unknown> | null) => void;
  onManageStages?: () => void;
  onManageChecklists?: () => void;
  onManageColumns?: () => void;
  onEditTemplate?: (template: TemplateForBoard) => void;
  onDeleteTemplate?: (template: { id: string; name: string }) => void;
  onTemplateClick?: (stageName: string, template: TemplateForBoard) => void;
}

export function KanbanBoard({
  projectId,
  stagesFromParent,
  refreshKey = 0,
  optimisticVideo,
  onCreateVideo,
  onEditVideo,
  onManageStages,
  onManageChecklists,
  onManageColumns,
  onEditTemplate,
  onDeleteTemplate,
  onTemplateClick,
}: KanbanBoardProps) {
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [archivedVideos, setArchivedVideos] = useState<Video[]>([]);
  const [templatesByStage, setTemplatesByStage] = useState<Record<string, TemplateForBoard[]>>({});
  const [activeVideo, setActiveVideo] = useState<Video | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [isOverCompletionZone, setIsOverCompletionZone] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [videoToComplete, setVideoToComplete] = useState<Video | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState("");
  const [templateStageOverride, setTemplateStageOverride] = useState<Record<string, string>>({});
  const [templateOrderInStage, setTemplateOrderInStage] = useState<Record<string, string[]>>({});
  const [activeTemplate, setActiveTemplate] = useState<{ template: TemplateForBoard; fromStage: string } | null>(null);
  const { toast } = useToast();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  useEffect(() => {
    if (stagesFromParent !== undefined && stagesFromParent !== null) {
      setStages(stagesFromParent);
    }
  }, [stagesFromParent]);

  useEffect(() => {
    fetchData();
  }, [projectId, refreshTrigger, refreshKey]);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';

      if (stagesFromParent === undefined || stagesFromParent === null) {
        const stagesRes = await fetch(`${baseUrl}/projects/${projectId}/stages`, {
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
      } else {
        setStages(stagesFromParent);
      }

      const videosRes = await fetch(`${baseUrl}/projects/${projectId}/videos`, {
        credentials: "include",
        cache: "no-store",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "Content-Type": "application/json",
        },
      });
      if (videosRes.status === 404) {
        setVideos([]);
        setArchivedVideos([]);
      } else if (videosRes.ok) {
        const videosData = await videosRes.json();
        const allVideos = videosData.videos || [];
        const isCompletedOrArchived = (v: Video) =>
          v.is_archived || v.is_completed || v.status === "Completed";
        const activeVideos = allVideos.filter(
          (v: Video) => !isCompletedOrArchived(v)
        );
        const archived = allVideos.filter((v: Video) => isCompletedOrArchived(v));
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

      const templatesRes = await fetch(`/api/projects/${projectId}/templates`, {
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (templatesRes.ok) {
        const templatesData = await templatesRes.json();
        const templatesList: TemplateForBoard[] = templatesData.templates || [];
        const byStage: Record<string, TemplateForBoard[]> = {};
        for (const t of templatesList) {
          const items = t.checklist_items || [];
          const stagesInTemplate = new Set<string>();
          for (const item of items) {
            const stageName = item.stage_name || "";
            if (stageName) stagesInTemplate.add(stageName);
          }
          for (const stageName of stagesInTemplate) {
            if (!byStage[stageName]) byStage[stageName] = [];
            byStage[stageName].push(t);
          }
        }
        setTemplatesByStage(byStage);
      } else {
        setTemplatesByStage({});
      }
    } catch (error) {
      console.error("Error fetching kanban data:", error);
      setStages([]);
      setVideos([]);
      setArchivedVideos([]);
      setTemplatesByStage({});
      setError(null);
    } finally {
      setLoading(false);
    }
  };

  const TEMPLATE_DRAG_PREFIX = "template::";

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const idStr = String(active.id);
    if (idStr.startsWith(TEMPLATE_DRAG_PREFIX)) {
      const parts = idStr.slice(TEMPLATE_DRAG_PREFIX.length).split("::");
      const [templateId, fromStage] = parts;
      const template = getTemplatesForStage(fromStage).find((t) => t.id === templateId) ?? Object.values(templatesByStage).flat().find((t) => t.id === templateId);
      if (template) {
        setActiveTemplate({ template, fromStage });
      }
      setActiveVideo(null);
    } else {
      const video = videos.find((v) => v.id === active.id);
      setActiveVideo(video || null);
      setActiveTemplate(null);
    }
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

    if (overId === "__completion_zone__") {
      setIsOverCompletionZone(activeId.startsWith(TEMPLATE_DRAG_PREFIX) ? false : true);
      return;
    } else {
      setIsOverCompletionZone(false);
    }

    if (activeId.startsWith(TEMPLATE_DRAG_PREFIX)) return;

    const activeVideo = videos.find((v) => v.id === activeId);
    if (!activeVideo) return;

    const activeStatus = activeVideo.status;

    let overStatus: string | undefined;

    if (stages.some((s) => s.name === overId)) {
      overStatus = overId;
    } else {
      const overVideo = videos.find((v) => v.id === overId);
      if (overVideo) {
        overStatus = overVideo.status;
      }
    }

    if (!overStatus || activeStatus === overStatus) {
      return;
    }

    setVideos((prev) => {
      return prev.map((v) => {
        if (v.id === activeId) {
          return { ...v, status: overStatus as string };
        }
        return v;
      });
    });
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    const activeId = active.id as string;

    if (activeId.startsWith(TEMPLATE_DRAG_PREFIX)) {
      setActiveTemplate(null);
      setIsDragging(false);
      setIsOverCompletionZone(false);
      if (!over) return;
      const parts = activeId.slice(TEMPLATE_DRAG_PREFIX.length).split("::");
      const [templateId, fromStage] = parts;
      const overId = String(over.id);
      const targetStage = stages.some((s) => s.name === overId)
        ? overId
        : (() => {
          for (const s of stages) {
            const list = getTemplatesForStage(s.name);
            if (list.some((t) => TEMPLATE_DRAG_PREFIX + t.id + "::" + s.name === overId)) return s.name;
            if (list.some((t) => t.id === overId)) return s.name;
          }
          const overVideo = videos.find((v) => v.id === overId);
          return overVideo?.status;
        })();
      if (!targetStage) return;
      if (targetStage === fromStage) {
        const list = getTemplatesForStage(fromStage).map((t) => t.id);
        const idx = list.indexOf(templateId);
        if (idx === -1) return;
        let overIndex = list.length;
        if (stages.some((s) => s.name === overId)) {
          overIndex = list.length;
        } else if (overId.startsWith(TEMPLATE_DRAG_PREFIX)) {
          const overParts = overId.slice(TEMPLATE_DRAG_PREFIX.length).split("::");
          const overStage = overParts[1];
          if (overStage === fromStage) {
            const overTemplateId = overParts[0];
            const i = list.indexOf(overTemplateId);
            if (i >= 0) overIndex = i;
          }
        }
        const next = [...list];
        next.splice(idx, 1);
        next.splice(overIndex > idx ? overIndex - 1 : overIndex, 0, templateId);
        setTemplateOrderInStage((prev: Record<string, string[]>) => ({ ...prev, [fromStage]: next }));
      } else {
        setTemplateStageOverride((prev: Record<string, string>) => ({ ...prev, [templateId]: targetStage }));
        setTemplateOrderInStage((prev: Record<string, string[]>) => {
          const current = prev[targetStage] || [];
          if (current.includes(templateId)) return prev;
          return { ...prev, [targetStage]: [...current, templateId] };
        });
        try {
          const supabase = createClient();
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token;
          const res = await fetch(`/api/projects/${projectId}/templates/${templateId}`, {
            method: "PATCH",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ stage: targetStage }),
            cache: "no-store",
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || "Failed to update template stage");
          }
        } catch (err) {
          setTemplateStageOverride((prev) => {
            const next = { ...prev };
            delete next[templateId];
            return next;
          });
          setTemplateOrderInStage((prev) => {
            const next = { ...prev };
            if (next[targetStage]) {
              next[targetStage] = next[targetStage].filter((id) => id !== templateId);
            }
            return next;
          });
          toast({
            title: "Could not move template",
            description: err instanceof Error ? err.message : "Please try again.",
            variant: "destructive",
          });
        }
      }
      return;
    }

    setActiveVideo(null);
    setIsDragging(false);
    setIsOverCompletionZone(false);

    if (!over) return;

    const videoId = activeId;
    const video = videos.find((v) => v.id === videoId);

    if (over.id === "__completion_zone__") {
      if (video) {
        if (video.is_completed || video.status === "Completed") {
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

    let newStatus: string | null = null;
    if (stages.some((stage) => stage.name === over.id)) {
      newStatus = over.id as string;
    } else {
      const overVideo = videos.find((v) => v.id === over.id);
      if (overVideo) newStatus = overVideo.status;
    }

    if (!newStatus) return;

    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId ? { ...v, status: newStatus as string } : v
      )
    );

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch(`/api/projects/${projectId}/videos/${videoId}`, {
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
    setRefreshTrigger((prev) => prev + 1);
    toast({
      title: "Video completed",
      description:
        "The video has been archived and payouts are pending approval.",
    });
  };

  const filteredArchivedVideos = archivedVideos.filter((v) =>
    v.title.toLowerCase().includes(archiveSearch.toLowerCase())
  );

  const displayVideos = useMemo(() => {
    const list = [...videos];
    if (!optimisticVideo?.id) return list;
    if (list.some((v) => v.id === optimisticVideo.id)) return list;
    const normalized: Video = {
      id: optimisticVideo.id,
      title: optimisticVideo.title ?? "New item",
      status: optimisticVideo.status ?? stages[0]?.name ?? "add",
      checklist_stats: { total: 0, completed: 0 },
      financial_summary: { income: 0, expenses: 0, net: 0 },
      order_index: 0,
      is_completed: false,
      is_archived: false,
      ...(typeof optimisticVideo.description === "string" && { description: optimisticVideo.description }),
    };
    return [normalized, ...list];
  }, [videos, optimisticVideo, stages]);

  const handleDeleteVideo = async (videoId: string) => {
    if (!confirm("Delete this video? This cannot be undone.")) return;
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const res = await fetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete video");
      }

      toast({ title: "Video deleted" });
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      setArchivedVideos((prev) => prev.filter((v) => v.id !== videoId));
    } catch (err) {
      console.error("Error deleting video:", err);
      toast({
        title: "Could not delete video",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const getVideosForStage = (stageName: string) => {
    const stageVideos = displayVideos.filter((v) => v.status === stageName);
    return stageVideos.sort(
      (a, b) => (a.order_index || 0) - (b.order_index || 0)
    );
  };

  const getTemplatesForStage = (stageName: string): TemplateForBoard[] => {
    const fromApi = templatesByStage[stageName] || [];
    const filtered = fromApi.filter((t) => {
      const override = templateStageOverride[t.id];
      return !override || override === stageName;
    });
    const allTemplatesFlat = Object.values(templatesByStage).flat();
    const byId = new Map<string, TemplateForBoard>(allTemplatesFlat.map((t) => [t.id, t]));
    for (const [templateId, overrideStage] of Object.entries(templateStageOverride)) {
      if (overrideStage !== stageName) continue;
      if (filtered.some((t) => t.id === templateId)) continue;
      const movedTemplate = byId.get(templateId);
      if (movedTemplate) filtered.push(movedTemplate);
    }
    const order = templateOrderInStage[stageName];
    if (!order?.length) return filtered;
    const orderById = new Map(filtered.map((t) => [t.id, t]));
    const ordered: TemplateForBoard[] = [];
    const seenIds = new Set<string>();
    for (const id of order) {
      const t = orderById.get(id);
      if (t && !seenIds.has(t.id)) {
        seenIds.add(t.id);
        ordered.push(t);
      }
    }
    for (const t of filtered) {
      if (!seenIds.has(t.id)) ordered.push(t);
    }
    return ordered;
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
        <div className="inline-flex gap-5 min-h-full pb-4">
          {stages.length === 0 ? (
            <BoardSetupWizard
              projectId={projectId}
              onColumnsCreated={() => setRefreshTrigger((prev) => prev + 1)}
            />
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={pointerWithin}
              measuring={{
                droppable: {
                  strategy: MeasuringStrategy.Always,
                },
              }}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragEnd={handleDragEnd}
            >
              {stages.map((stage) => {
                const stageVideos = getVideosForStage(stage.name);
                const sortableItems = stageVideos.map((v) => v.id);
                return (
                  <SortableContext
                    key={stage.id}
                    items={sortableItems}
                    strategy={verticalListSortingStrategy}
                  >
                    <KanbanColumn
                      stage={stage}
                      videos={stageVideos}
                      onVideoClick={onEditVideo}
                      onDeleteVideo={handleDeleteVideo}
                      templatesForStage={[]}
                      templateDragPrefix={TEMPLATE_DRAG_PREFIX}
                      projectId={projectId}
                      onEditTemplate={onEditTemplate}
                      onDeleteTemplate={onDeleteTemplate}
                      onTemplateClick={onTemplateClick}
                    />
                  </SortableContext>
                );
              })}

              { }
              <div
                className={cn(
                  "flex flex-col flex-shrink-0 bg-background/50 backdrop-blur-sm rounded-[5px] shadow-sm border border-[#e2e5e9] overflow-hidden transition-all duration-300 ease-in-out",
                  showArchive ? "w-96" : "w-16 cursor-pointer hover:bg-muted/30"
                )}
                onClick={() => !showArchive && setShowArchive(true)}
              >
                <div
                  className={cn(
                    "flex transition-all duration-300",
                    showArchive
                      ? "h-auto px-3 py-3 border-b border-[#e2e5e9] items-center gap-2 bg-muted/10 backdrop-blur-sm"
                      : "h-full flex-col items-center py-4 gap-6"
                  )}
                  style={{ borderTop: "3px solid #10b981" }}
                >
                  {showArchive ? (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowArchive(false);
                        }}
                        className="p-1 hover:bg-muted rounded-md transition-colors"
                      >
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </button>
                      <Archive className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium text-foreground">
                        Completed Videos
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="p-1.5 rounded-md bg-muted/50 text-muted-foreground">
                        <ChevronLeft className="h-4 w-4" />
                      </div>

                      <div className="flex-1 flex flex-col items-center justify-center gap-8">
                        <div className="p-2 rounded-full bg-emerald-500/10 text-emerald-600 shadow-sm ring-1 ring-emerald-500/20">
                          <Archive className="h-4 w-4" />
                        </div>
                        <span className="text-xs font-semibold text-muted-foreground/80 [writing-mode:vertical-rl] rotate-180 tracking-widest uppercase whitespace-nowrap">
                          Completed
                        </span>
                      </div>

                      {archivedVideos.length > 0 && (
                        <div className="mb-4">
                          <span className="flex items-center justify-center w-7 h-7 rounded-full bg-emerald-500 text-xs font-bold text-white shadow-md ring-2 ring-background">
                            {archivedVideos.length}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {showArchive && (
                  <div className="flex-1 flex flex-col overflow-hidden">
                    <div className="p-2 border-b border-[#e2e5e9]">
                      <div className="relative">
                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <Input
                          placeholder="Search completed..."
                          value={archiveSearch}
                          onChange={(e) => setArchiveSearch(e.target.value)}
                          className="pl-8 h-8 text-sm bg-background/50 border-[#e2e5e9] focus-visible:ring-1"
                        />
                      </div>
                    </div>

                    <div className="flex-1 p-3 space-y-2 overflow-y-auto max-h-[calc(100vh-200px)]">
                      {filteredArchivedVideos.length === 0 ? (
                        <p className="text-center text-sm text-gray-400 py-4">
                          {archiveSearch ? "No matches" : "No completed videos"}
                        </p>
                      ) : (
                        filteredArchivedVideos.map((video) => (
                          <CompletedVideoCard
                            key={video.id}
                            video={video}
                            onClick={() => onEditVideo(video.id, video as unknown as Record<string, unknown>)}
                          />
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              { }
              <CompletionDropZone
                isOver={isOverCompletionZone}
                isDragging={isDragging}
              />

              <DragOverlay
                dropAnimation={{
                  duration: 150,
                  easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)",
                }}
              >
                {activeVideo ? (
                  <div className="w-full">
                    <VideoCard
                      video={activeVideo}
                      onClick={() => { }}
                      isOverlay
                      style={{
                        height: activeVideo.attachments?.some(
                          (a: any) => a.is_cover
                        )
                          ? "200px"
                          : "120px",
                      }}
                    />
                  </div>
                ) : activeTemplate ? (
                  <TemplateCardOverlay
                    template={activeTemplate.template}
                    stageColor={stages.find((s) => s.name === activeTemplate.fromStage)?.color}
                  />
                ) : null}
              </DragOverlay>
            </DndContext>
          )}
        </div>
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
    </div>
  );
}
