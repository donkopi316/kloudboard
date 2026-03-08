"use client";

import { memo } from "react";
import type { CursorInfo } from "@/hooks/use-board-cursors";
import { getCursorColor } from "@/hooks/use-board-cursors";

interface CursorOverlayProps {
  cursors: Map<string, CursorInfo>;
}

interface EditingIndicatorsProps {
  editors: Map<string, { userId: string; userName: string }>;
}

/** Lightweight ghost card shown at the cursor position during a drag. */
const DragGhost = memo(function DragGhost({ title, color }: { title: string; color: string }) {
  return (
    <div
      className="absolute left-4 top-6 w-52 rounded-lg border bg-white/90 backdrop-blur-sm shadow-lg px-3 py-2 pointer-events-none"
      style={{ borderColor: color }}
    >
      <p className="text-xs font-medium text-gray-800 truncate">{title}</p>
      <div className="flex items-center gap-1 mt-1">
        <span
          className="text-[9px] text-white px-1.5 py-0.5 rounded-full"
          style={{ backgroundColor: color }}
        >
          Moving
        </span>
      </div>
    </div>
  );
});

const Cursor = memo(function Cursor({ info }: { info: CursorInfo }) {
  const color = getCursorColor(info.user_id);
  const firstName = info.name?.split(" ")[0] || "User";
  const isDragging = info.activity === "dragging";

  return (
    <div
      className="absolute pointer-events-none z-50 transition-[left,top] duration-100 ease-out"
      style={{ left: info.x, top: info.y }}
    >
      {/* Arrow cursor */}
      <svg
        width="16"
        height="20"
        viewBox="0 0 16 20"
        fill="none"
        className="-translate-x-[2px] -translate-y-[2px]"
      >
        <path d="M0 0L16 12.5H7.6L4.4 19.5L0 0Z" fill={color} />
        <path d="M1.5 2.5L13.5 11.5H7.2L4 18L1.5 2.5Z" fill="white" fillOpacity="0.3" />
      </svg>
      {/* Name label */}
      <div className="absolute left-3.5 top-4 flex items-center gap-1">
        <span
          className="text-[10px] font-medium text-white px-1.5 py-0.5 rounded-full whitespace-nowrap shadow-sm"
          style={{ backgroundColor: color }}
        >
          {firstName}
        </span>
      </div>
      {/* Ghost card preview while dragging */}
      {isDragging && (
        <DragGhost
          title={info.dragTitle || "Untitled"}
          color={color}
        />
      )}
    </div>
  );
});

/**
 * Renders colored ring around cards that other users are hovering.
 */
export const CardHighlights = memo(function CardHighlights({ cursors }: CursorOverlayProps) {
  // Collect unique cardIds being hovered (not by the current user — filtered upstream)
  const hoveredCards = new Map<string, { color: string; name: string }>();
  cursors.forEach((c) => {
    if (c.cardId && c.activity !== "dragging") {
      hoveredCards.set(c.cardId, { color: getCursorColor(c.user_id), name: c.name?.split(" ")[0] || "User" });
    }
  });

  if (hoveredCards.size === 0) return null;

  return (
    <>
      {Array.from(hoveredCards.entries()).map(([cardId, { color }]) => (
        <style key={cardId} dangerouslySetInnerHTML={{ __html:
          `[data-card-id="${cardId}"] { box-shadow: 0 0 0 2px ${color} !important; transition: box-shadow 0.15s ease; }`
        }} />
      ))}
    </>
  );
});

export const CursorOverlay = memo(function CursorOverlay({ cursors }: CursorOverlayProps) {
  if (cursors.size === 0) return null;

  return (
    <>
      {Array.from(cursors.values()).map((c) => (
        <Cursor key={c.user_id} info={c} />
      ))}
    </>
  );
});

/**
 * Shows a pulsing border + small badge on cards being edited by remote users.
 */
export const EditingIndicators = memo(function EditingIndicators({ editors }: EditingIndicatorsProps) {
  if (editors.size === 0) return null;

  return (
    <>
      {Array.from(editors.entries()).map(([videoId, { userId, userName }]) => {
        const color = getCursorColor(userId);
        const firstName = userName?.split(" ")[0] || "Someone";
        return (
          <style key={videoId} dangerouslySetInnerHTML={{ __html:
            `[data-card-id="${videoId}"] { position: relative; box-shadow: 0 0 0 2px ${color} !important; }
             [data-card-id="${videoId}"]::after {
               content: "${firstName} is editing";
               position: absolute; top: -8px; right: 8px;
               font-size: 9px; font-weight: 500; color: white;
               background: ${color}; padding: 1px 6px; border-radius: 9999px;
               animation: pulse-editing 2s ease-in-out infinite;
               pointer-events: none; z-index: 10;
             }
             @keyframes pulse-editing { 0%,100% { opacity: 1; } 50% { opacity: 0.6; } }`
          }} />
        );
      })}
    </>
  );
});
