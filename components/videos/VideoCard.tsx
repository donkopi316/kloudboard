"use client";

import React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Clock, CheckCircle2, MessageSquare, Paperclip, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { AvatarImage } from "@/components/ui/avatar-image";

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
  labels?: Array<{
    id: string;
    label?: {
      id: string;
      name: string;
      color: string;
    };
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
  comment_count?: number;
  attachments?: Array<{
    id: string;
    file_url: string;
    is_cover?: boolean;
  }>;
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

interface VideoCardProps {
  video: Video;
  onClick: () => void;
  onDelete?: (videoId: string) => void;
  accentColor?: string;
  isOverlay?: boolean;
  style?: React.CSSProperties;
  attributes?: any;
  listeners?: any;
  innerRef?: (node: HTMLElement | null) => void;
}

export const VideoCard = React.memo(function VideoCard({
  video,
  onClick,
  onDelete,
  accentColor,
  isOverlay,
  style,
  attributes,
  listeners,
  innerRef
}: VideoCardProps) {

  const checklistStats = video.checklist_stats ?? { total: 0, completed: 0 };
  const checklistProgress =
    checklistStats.total > 0
      ? Math.round(
        (checklistStats.completed / checklistStats.total) * 100
      )
      : 0;

  const isDueSoon = video.due_date && new Date(video.due_date) < new Date(Date.now() + 24 * 60 * 60 * 1000);
  const isOverdue = video.due_date && new Date(video.due_date) < new Date();

  return (
    <div
      ref={innerRef}
      {...attributes}
      {...listeners}
      style={{
        ...style,
        borderTop: accentColor ? `3px solid ${accentColor}` : undefined,
        backgroundColor: accentColor ? `${accentColor}25` : "#ffffff",
        borderColor: accentColor ? `${accentColor}40` : "#e5e7eb",
        transform: isOverlay ? "rotate(3deg) scale(1.05)" : style?.transform,
        cursor: isOverlay ? "grabbing" : "grab",
      }}
      className={`p-0 hover:shadow-lg hover:-rotate-1 hover:scale-[1.02] transition-all duration-200 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.1)] overflow-hidden group border flex flex-col
        ${isOverlay ? "shadow-2xl ring-2 ring-primary/20 z-50" : ""}
      `}
      onClick={onClick}
    >
      { }
      {video.attachments?.find((a: any) => a.is_cover) && (
        <div className="w-full h-32 bg-muted">
          <img
            src={video.attachments.find((a: any) => a.is_cover)?.file_url}
            alt="Cover"
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="p-2.5 flex flex-col flex-1 min-h-0 gap-1.5">
        { }
        {video.labels && video.labels.length > 0 && (
          <div className="flex gap-1 flex-wrap shrink-0">
            {video.labels.slice(0, 3).map((labelAssignment) => (
              labelAssignment.label && (
                <div
                  key={labelAssignment.id}
                  className="px-2 py-0.5 rounded text-[10px] font-medium leading-none"
                  style={{
                    backgroundColor: labelAssignment.label.color,
                    color: '#fff',
                  }}
                >
                  {labelAssignment.label.name}
                </div>
              )
            ))}
          </div>
        )}

        { }
        <div className="flex items-center gap-1 shrink-0">
          <div
            {...attributes}
            {...listeners}
            className={`opacity-0 group-hover:opacity-100 transition-opacity ${isOverlay ? 'opacity-100 cursor-grabbing' : 'cursor-grab active:cursor-grabbing'}`}
            onClick={(e) => e.stopPropagation()}
          >
            <GripVertical className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          </div>
          <h4 className="font-medium text-sm flex-1 leading-tight truncate select-none">{video.title}</h4>
          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(video.id);
              }}
              className="cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity p-1 -m-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              title="Delete video"
              aria-label="Delete video"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {video.description?.trim() && (
          <div className="flex-1 min-h-0 overflow-y-auto rounded">
            <p
              className="text-xs text-muted-foreground leading-snug select-none px-2 py-1.5 whitespace-pre-wrap break-words"
              style={{ backgroundColor: "#ffffff" }}
            >
              {video.description.trim()}
            </p>
          </div>
        )}

        { }
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground shrink-0">
          { }
          <div className="flex items-center gap-1.5">
            { }
            {video.due_date && (
              <div className={`flex items-center gap-0.5 ${isOverdue ? 'text-red-600 dark:text-red-400' : isDueSoon ? 'text-orange-600 dark:text-orange-400' : ''
                }`} title={format(new Date(video.due_date), "MMM d")}>
                <Clock className="h-3 w-3" />
                <span className="text-[10px]">{format(new Date(video.due_date), "MMM d")}</span>
              </div>
            )}

            { }
            {checklistStats.total > 0 && (
              <div className={`flex items-center gap-0.5 ${checklistProgress === 100 ? 'text-green-600 dark:text-green-400' : ''
                }`}>
                <CheckCircle2 className="h-3 w-3" />
                <span className="text-[10px]">{checklistStats.completed}/{checklistStats.total}</span>
              </div>
            )}

            { }
            {(video.comment_count ?? 0) > 0 && (
              <div className="flex items-center gap-0.5">
                <MessageSquare className="h-3 w-3" />
                <span className="text-[10px]">{video.comment_count}</span>
              </div>
            )}

            { }
            {video.attachments && video.attachments.length > 0 && (
              <div className="flex items-center gap-0.5">
                <Paperclip className="h-3 w-3" />
                <span className="text-[10px]">{video.attachments.length}</span>
              </div>
            )}
          </div>

          { }
          {video.assignees && video.assignees.length > 0 && (
            <div className="flex -space-x-1">
              {video.assignees.slice(0, 2).map((assignee) => (
                <div key={assignee.id} className="border border-background rounded-full">
                  <AvatarImage
                    src={assignee.user?.avatar_url}
                    alt={assignee.user?.full_name || assignee.user?.email || "User"}
                    fallbackText={assignee.user?.full_name || assignee.user?.email}
                    size="xs"
                  />
                </div>
              ))}
              {video.assignees.length > 2 && (
                <div className="h-5 w-5 rounded-full bg-muted flex items-center justify-center text-[9px] border border-background">
                  +{video.assignees.length - 2}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

interface SortableVideoCardProps {
  video: Video;
  onClick: () => void;
  onDelete?: (videoId: string) => void;
  accentColor?: string;
}

export function SortableVideoCard({ video, onClick, onDelete, accentColor }: SortableVideoCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: video.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const hasCover = video.attachments?.some((a: any) => a.is_cover);

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className={`bg-muted/80 border-2 border-dashed border-muted-foreground/50 rounded-[10px] w-full ${hasCover ? 'h-[260px]' : 'h-[170px]'}`}
      />
    );
  }

  return (
    <VideoCard
      video={video}
      onClick={onClick}
      onDelete={onDelete}
      accentColor={accentColor}
      innerRef={setNodeRef}
      style={{ ...style, height: hasCover ? '260px' : '170px', minHeight: hasCover ? '260px' : '170px' }}
      attributes={attributes}
      listeners={listeners}
    />
  );
}
