"use client";

import { useDroppable } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { KanbanStage } from "@/lib/types/video.types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Edit2, Trash2, GripVertical } from "lucide-react";
import { SortableVideoCard } from "./VideoCard";

interface Video {
  id: string;
  title: string;
  description?: string;
  status: string;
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
}

interface TemplateForStage {
  id: string;
  name: string;
  description?: string;
  color?: string;
  checklist_items?: { stage_name?: string }[];
  use_count?: number;
}

interface KanbanColumnProps {
  stage: KanbanStage;
  videos: Video[];
  onVideoClick?: (videoId: string, video?: Record<string, unknown> | null) => void;
  onDeleteVideo?: (videoId: string) => void;
  templatesForStage?: TemplateForStage[];
  templateDragPrefix?: string;
  projectId?: string;
  onEditTemplate?: (template: TemplateForStage) => void;
  onDeleteTemplate?: (template: { id: string; name: string }) => void;
  onTemplateClick?: (stageName: string, template: TemplateForStage) => void;
}

function SortableTemplateCard({
  template,
  stageName,
  stageColor,
  dragId,
  onEditTemplate,
  onDeleteTemplate,
  onTemplateClick,
}: {
  template: TemplateForStage;
  stageName: string;
  stageColor?: string;
  dragId: string;
  onEditTemplate?: (template: TemplateForStage) => void;
  onDeleteTemplate?: (template: { id: string; name: string }) => void;
  onTemplateClick?: (stageName: string, template: TemplateForStage) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: dragId });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="cursor-grab active:cursor-grabbing touch-none"
    >
      <Card
        className={`hover:shadow-lg transition-shadow bg-white ${isDragging ? "opacity-50" : ""}`}
        onClick={() => onTemplateClick?.(stageName, template)}
      >
        <CardHeader className="p-3 pb-1">
          <div className="flex items-start justify-between gap-2">
            <div className="p-1 -m-1 rounded text-gray-400 hover:text-gray-600 shrink-0">
              <GripVertical className="h-4 w-4" />
            </div>
            <div className="flex-1 min-w-0">
              <CardTitle className="text-base leading-tight">
                {template.name}
              </CardTitle>
              {template.description ? (
                <CardDescription className="mt-1 text-sm">
                  {template.description}
                </CardDescription>
              ) : null}
            </div>
            <div
              className="w-4 h-4 rounded-full shrink-0"
              style={{ backgroundColor: stageColor || template.color || "#6366f1" }}
              aria-hidden
            />
          </div>
        </CardHeader>
        <CardContent className="p-3 pt-1">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {template.checklist_items?.length ?? 0} checklist items
            </span>
            <span>Used {template.use_count ?? 0} times</span>
          </div>
          <div className="flex gap-2 pt-2">
            <Button
              variant="ghost"
              size="sm"
              className="flex-1 h-8 text-xs"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onEditTemplate?.(template);
              }}
            >
              <Edit2 className="h-3.5 w-3.5 mr-1.5" />
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="cursor-pointer h-8 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDeleteTemplate?.(template);
              }}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Delete
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function KanbanColumn({
  stage,
  videos,
  templatesForStage = [],
  templateDragPrefix = "template::",
  onVideoClick,
  onDeleteVideo,
  onEditTemplate,
  onDeleteTemplate,
  onTemplateClick,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: stage.name,
  });

  const columnColor = stage.color || "#E5E7EB";

  return (
    <div
      ref={setNodeRef}
      className="flex flex-col w-80 flex-shrink-0 bg-white rounded-[5px] shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-shadow"
    >
      <div
        className="px-4 py-3 border-b border-gray-100"
        style={{
          borderTop: `3px solid ${columnColor}`,
          backgroundColor: "#fafafa",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: columnColor }}
            />
            <span className="text-sm font-semibold text-gray-900 truncate">
              {stage.name}
            </span>
          </div>
          {templatesForStage.length > 0 && (
            <span
              className="text-xs font-medium px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: `${columnColor}15`,
                color: columnColor,
              }}
            >
              {templatesForStage.length}
            </span>
          )}
        </div>
      </div>

      <div
        className={`flex-1 p-4 space-y-3 min-h-[100px] transition-all duration-200 ${
          isOver ? "ring-2 ring-inset" : "bg-gradient-to-b from-white to-gray-50/30"
        }`}
        style={
          isOver
            ? {
                backgroundColor: `${columnColor}08`,
                boxShadow: `inset 0 0 0 2px ${columnColor}40`,
                borderColor: columnColor,
              }
            : undefined
        }
      >
        {templatesForStage.length > 0 && (
          <div className="space-y-2 mb-4">
            {templatesForStage.map((template) => (
              <SortableTemplateCard
                key={`${template.id}::${stage.name}`}
                template={template}
                stageName={stage.name}
                stageColor={columnColor}
                dragId={`${templateDragPrefix}${template.id}::${stage.name}`}
                onEditTemplate={onEditTemplate}
                onDeleteTemplate={onDeleteTemplate}
                onTemplateClick={onTemplateClick}
              />
            ))}
          </div>
        )}
        {videos.length > 0 ? (
          <div className="space-y-2">
            {videos.map((video) => (
              <SortableVideoCard
                key={video.id}
                video={video}
                onClick={() => onVideoClick?.(video.id, video as unknown as Record<string, unknown>)}
                onDelete={onDeleteVideo}
                accentColor={columnColor}
              />
            ))}
          </div>
        ) : (
          <div
            className={`flex flex-col items-center justify-center min-h-[80px] text-center transition-opacity duration-200 ${
              isOver ? "opacity-0" : "opacity-100"
            }`}
          >
            <div className="text-xs font-medium text-gray-400">
              No videos yet
            </div>
            <div className="text-xs text-gray-300 mt-0.5">
              Drag videos here
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
