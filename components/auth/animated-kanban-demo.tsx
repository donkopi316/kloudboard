"use client";

import { Circle, Check, Calendar, Plus, Paperclip, GripVertical } from "lucide-react";
import Image from "next/image";
import "./kanban-animations.css";

/* ------------------------------------------------------------------ */
/* Mini card components that mirror the real VideoCard / KanbanColumn  */
/* ------------------------------------------------------------------ */

function AvatarStack({ initials, colors }: { initials: string[]; colors: string[] }) {
  return (
    <div className="flex -space-x-1.5">
      {initials.map((init, i) => (
        <div
          key={i}
          className="w-5 h-5 rounded-full flex items-center justify-center border-[1.5px] border-white text-[8px] font-semibold text-white"
          style={{ backgroundColor: colors[i] || "#3b82f6" }}
        >
          {init}
        </div>
      ))}
    </div>
  );
}

function DemoCard({
  title,
  labels,
  dueDate,
  duePast,
  checklist,
  comments,
  attachments,
  assignees,
  className = "",
  hasImage,
  imageColor,
}: {
  title: string;
  labels?: { name: string; color: string }[];
  dueDate?: string;
  duePast?: boolean;
  checklist?: { done: number; total: number };
  comments?: number;
  attachments?: number;
  assignees?: { initials: string; color: string }[];
  className?: string;
  hasImage?: boolean;
  imageColor?: string;
}) {
  const checklistComplete = checklist && checklist.done === checklist.total && checklist.total > 0;

  return (
    <div className={`bg-white rounded-xl border border-gray-100 shadow-sm ${className}`}>
      {/* Cover image */}
      {hasImage && (
        <div
          className="w-full aspect-[16/10] rounded-t-xl"
          style={{ backgroundColor: imageColor || "#e5e7eb" }}
        />
      )}

      <div className="px-2.5 py-2 flex flex-col">
        {/* Labels */}
        {labels && labels.length > 0 && (
          <div className="flex items-center gap-1 mb-1.5 flex-wrap">
            {labels.map((l, i) => (
              <span
                key={i}
                className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-medium"
                style={{
                  backgroundColor: l.color + "18",
                  color: l.color,
                }}
              >
                {l.name}
              </span>
            ))}
          </div>
        )}

        {/* Title row: status circle + title */}
        <div className="flex items-start gap-1.5">
          <Circle
            className={`h-[11px] w-[11px] mt-[3px] flex-shrink-0 stroke-[2] ${
              checklistComplete ? "text-blue-500" : "text-gray-300"
            }`}
          />
          <h4 className="text-[10px] font-medium text-gray-800 leading-snug">
            {title}
          </h4>
        </div>

        {/* Metadata row */}
        {(dueDate || checklist || comments || attachments) && (
          <div className="flex items-center gap-2 mt-1.5 ml-[17px] text-[9px] text-gray-400">
            {dueDate && (
              <span className={`flex items-center gap-0.5 ${duePast ? "text-red-500" : ""}`}>
                <Calendar className="h-2.5 w-2.5" />
                <span>{dueDate}</span>
              </span>
            )}
            {checklist && (
              <span className={`flex items-center gap-0.5 ${checklistComplete ? "text-blue-500" : ""}`}>
                <Check className="h-2.5 w-2.5" strokeWidth={2} />
                <span>
                  {checklist.done}/{checklist.total}
                </span>
              </span>
            )}
            {comments && comments > 0 && (
              <span className="flex items-center gap-0.5">
                <svg className="h-2.5 w-2.5" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M2.5 3A1.5 1.5 0 0 0 1 4.5v5A1.5 1.5 0 0 0 2.5 11H4v2.5l3.5-2.5h4A1.5 1.5 0 0 0 13 9.5v-5A1.5 1.5 0 0 0 11.5 3h-9z" />
                </svg>
                <span>{comments}</span>
              </span>
            )}
            {attachments && attachments > 0 && (
              <span className="flex items-center gap-0.5">
                <Paperclip className="h-2.5 w-2.5" />
                <span>{attachments}</span>
              </span>
            )}
          </div>
        )}

        {/* Assignee avatars */}
        {assignees && assignees.length > 0 && (
          <div className="mt-1.5 ml-[17px]">
            <AvatarStack
              initials={assignees.map((a) => a.initials)}
              colors={assignees.map((a) => a.color)}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function ColumnHeader({
  name,
  color,
  count,
}: {
  name: string;
  color: string;
  count: number;
}) {
  return (
    <div className="flex items-center gap-1 mb-2 group">
      <GripVertical className="h-2.5 w-2.5 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />
      <Circle className="h-[11px] w-[11px] flex-shrink-0 stroke-[2]" style={{ color }} />
      <span className="text-[10px] font-medium text-gray-700">{name}</span>
      <span className="ml-auto text-[9px] text-gray-400 tabular-nums">{count}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main Demo Component                                                 */
/* ------------------------------------------------------------------ */

export function AnimatedKanbanDemo() {
  return (
    <div className="bg-white rounded-xl shadow-lg max-w-2xl w-full relative border border-gray-100 overflow-hidden">
      {/* Toolbar — mirrors the real PageToolbar + BoardSelector */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100">
        <div className="flex items-center gap-1.5">
          <Image src="/logo.png" alt="kloudboard" width={20} height={20} className="object-contain" />
          <span className="text-[11px] font-semibold text-gray-900">kloudboard</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex -space-x-1.5">
            <div className="h-5 w-5 rounded-full bg-blue-500 border-[1.5px] border-white flex items-center justify-center text-[8px] font-semibold text-white">KJ</div>
            <div className="h-5 w-5 rounded-full bg-emerald-500 border-[1.5px] border-white flex items-center justify-center text-[8px] font-semibold text-white">SL</div>
            <div className="h-5 w-5 rounded-full bg-gray-100 border-[1.5px] border-white flex items-center justify-center text-[8px] font-medium text-gray-500">+2</div>
          </div>
          <button className="flex items-center gap-1 px-2 py-1 bg-gray-900 text-white rounded-md text-[9px] font-medium ml-2">
            <Plus className="h-2.5 w-2.5" />
            New Item
          </button>
        </div>
      </div>

      {/* Kanban columns */}
      <div className="flex gap-2 p-3 relative min-h-[200px]">
        {/* Column: To Do */}
        <div className="flex-1 bg-gray-100/80 rounded-xl px-2 py-2">
          <ColumnHeader name="To Do" color="#6b7280" count={2} />

          <div className="space-y-1.5">
            {/* Ghost card — shows where drag started, fades out */}
            <div className="rounded-xl w-full border border-dashed border-gray-200 bg-gray-50/40 min-h-[44px] animate-fade-out-static" />

            <DemoCard
              title="Product Demo"
              labels={[{ name: "Marketing", color: "#f59e0b" }]}
              dueDate="Feb 14"
            />
          </div>
        </div>

        {/* Column: In Progress */}
        <div className="flex-1 bg-gray-100/80 rounded-xl px-2 py-2">
          <ColumnHeader name="In Progress" color="#f59e0b" count={1} />

          <div className="space-y-1.5">
            <DemoCard
              title="Podcast Ep 12"
              labels={[{ name: "Podcast", color: "#8b5cf6" }]}
              checklist={{ done: 3, total: 5 }}
            />
          </div>
        </div>

        {/* Column: Published */}
        <div className="flex-1 bg-gray-100/80 rounded-xl px-2 py-2">
          <ColumnHeader name="Published" color="#10b981" count={2} />

          <div className="space-y-1.5">
            {/* Drop placeholder — appears where the card will land */}
            <div
              className="rounded-xl border border-dashed border-blue-300/60 bg-blue-50/30 animate-show-placeholder"
              style={{ opacity: 0, height: "44px" }}
            />

            <DemoCard
              title="Viral Short"
              labels={[{ name: "YouTube", color: "#ef4444" }]}
              checklist={{ done: 4, total: 4 }}
            />

            <DemoCard
              title="AI Tutorial Video"
              labels={[{ name: "YouTube", color: "#ef4444" }, { name: "Tutorial", color: "#3b82f6" }]}
              checklist={{ done: 6, total: 6 }}
            />
          </div>
        </div>

        {/* Add Column button */}
        <div className="flex-shrink-0 flex items-start pt-0.5">
          <div className="flex items-center justify-center w-6 h-6 rounded-lg border border-dashed border-gray-300 text-gray-400">
            <Plus className="h-2.5 w-2.5" />
          </div>
        </div>

        {/* Dragged card overlay — animated from col 1 to col 3 */}
        <div
          className="absolute top-[48px] left-[16px] w-[calc(33.33%-16px)] bg-white rounded-xl border border-gray-200 shadow-xl z-20 animate-drag-card"
          style={{ transform: "rotate(1deg) scale(1.02)" }}
        >
          <div className="px-2.5 py-2 flex flex-col">
            <div className="flex items-center gap-1 mb-1">
              <span
                className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-medium"
                style={{ backgroundColor: "#3b82f618", color: "#3b82f6" }}
              >
                YouTube
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <Circle className="h-[11px] w-[11px] mt-[3px] flex-shrink-0 stroke-[2] text-gray-300" />
              <h4 className="text-[10px] font-medium text-gray-800 leading-snug">Launch Post</h4>
            </div>
          </div>
        </div>

        {/* Cursor — follows the card */}
        <div
          className="absolute top-[80px] left-[20%] animate-move-cursor"
          style={{ zIndex: 30, marginLeft: "-4px", marginTop: "-4px" }}
        >
          <div className="relative">
            <div className="absolute inset-0 bg-white/50 rounded-full blur-sm transform scale-150 animate-cursor-pulse" />
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M3 3L10.07 19.97L12.58 12.58L19.97 10.07L3 3Z"
                fill="black"
                stroke="white"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
