"use client";

import { useDroppable } from "@dnd-kit/core";
import { KanbanStage } from "@/lib/types/video.types";
import { SortableVideoCard } from "./VideoCard";
import { Card } from "@/components/ui/card";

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

interface KanbanColumnProps {
  stage: KanbanStage;
  videos: Video[];
  onVideoClick: (videoId: string) => void;
}

export function KanbanColumn({ stage, videos, onVideoClick }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: stage.name,
  });

  const columnColor = stage.color || "#E5E7EB";

  return (
    <div 
      ref={setNodeRef}
      className="flex flex-col w-80 flex-shrink-0 bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-shadow"
    >
      {}
      <div
        className="px-4 py-3 border-b border-gray-100"
        style={{ 
          borderTop: `3px solid ${columnColor}`,
          backgroundColor: '#fafafa'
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
          <span 
            className="text-xs font-medium px-2 py-0.5 rounded-full"
            style={{ 
              backgroundColor: `${columnColor}15`,
              color: columnColor
            }}
          >
            {videos.length}
          </span>
        </div>
      </div>

      {}
      <div
        className={`flex-1 p-4 space-y-3 min-h-[100px] transition-all duration-200 ${
          isOver 
            ? "ring-2 ring-inset" 
            : "bg-gradient-to-b from-white to-gray-50/30"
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
        {videos.map((video) => (
          <SortableVideoCard
            key={video.id}
            video={video}
            onClick={() => onVideoClick(video.id)}
            accentColor={columnColor}
          />
        ))}
        {videos.length === 0 && (
          <div className={`flex flex-col items-center justify-center h-32 text-center transition-opacity duration-200 ${isOver ? 'opacity-0' : 'opacity-100'}`}>
            <div className="text-xs font-medium text-gray-400">
              No items yet
            </div>
            <div className="text-xs text-gray-300 mt-1">
              Drag items here
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
