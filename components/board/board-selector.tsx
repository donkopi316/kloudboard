"use client";

import { useState, useEffect } from "react";
import { Check, Plus, Pencil, FileText, ChevronDown, MoreHorizontal, Copy, BookmarkPlus, Trash2 } from "lucide-react";
import { BoardIcon } from "@/components/icons/board-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Board } from "@/lib/types/video.types";
import { cn } from "@/lib/utils";

interface BoardSelectorProps {
  boards: Board[];
  selectedBoardId: string;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard?: () => void;
  onEditBoard?: () => void;
  onAddColumn?: () => void;
  onManageTemplates?: () => void;
  onDuplicateBoard?: () => void;
  onSaveAsTemplate?: () => void;
  onDeleteBoard?: () => void;
  loading?: boolean;
  showTemplateHint?: boolean;
  onTemplateHintDismissed?: () => void;
}

function normalizeBoardColor(rawColor?: string | null): string | undefined {
  if (!rawColor) return undefined;
  const trimmed = rawColor.trim();
  // If the user entered a 6‑digit hex code without '#', normalize it
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed}`;
  }
  return trimmed;
}

/** Header / list: emoji when set; else landscape cover preview (same pattern as edit-board cover); else color + icon */
function BoardSwitcherIcon({
  board,
}: {
  board: Pick<Board, "emoji" | "image_url" | "color" | "name">;
}) {
  const boardColor = normalizeBoardColor(board.color);
  if (board.emoji) {
    return (
      <span className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 text-[20px] leading-none">
        {board.emoji}
      </span>
    );
  }
  if (board.image_url) {
    // Match edit-board-modal cover preview: 16×10 aspect, rounded-md, border, object-cover (no letterboxing bars)
    return (
      <span className="h-7 aspect-8/5 shrink-0 rounded-md overflow-hidden border border-gray-200 bg-gray-100 block">
        <img
          src={board.image_url}
          alt={`${board.name} cover`}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }
  return (
    <span
      className="h-7 w-7 rounded-sm flex items-center justify-center shrink-0"
      style={{
        backgroundColor: boardColor ? `${boardColor}18` : "#f3f4f6",
        color: boardColor || "#9ca3af",
      }}
    >
      <BoardIcon size={18} strokeWidth={2} />
    </span>
  );
}

export function BoardSelector({
  boards,
  selectedBoardId,
  onSelectBoard,
  onCreateBoard,
  onEditBoard,
  onAddColumn,
  onManageTemplates,
  onDuplicateBoard,
  onSaveAsTemplate,
  onDeleteBoard,
  loading = false,
  showTemplateHint = false,
  onTemplateHintDismissed,
}: BoardSelectorProps) {
  const [hintVisible, setHintVisible] = useState(false);

  useEffect(() => {
    if (showTemplateHint) {
      // Small delay so the page renders first
      const timer = setTimeout(() => setHintVisible(true), 400);
      return () => clearTimeout(timer);
    } else {
      setHintVisible(false);
    }
  }, [showTemplateHint]);

  const dismissHint = () => {
    setHintVisible(false);
    onTemplateHintDismissed?.();
  };
  const selectedBoard = boards.find((b) => b.id === selectedBoardId);
  const displayName = selectedBoard?.name || "Select board";

  return (
    <div className="flex items-center gap-1">
      {/* Board switcher — inline breadcrumb style */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="flex items-center gap-2.5 px-1 py-0.5 -mx-1 rounded-md text-[15px] font-semibold text-[#1a2530] hover:bg-gray-100 transition-colors disabled:opacity-50"
            disabled={loading}
          >
            {selectedBoard ? (
              <BoardSwitcherIcon board={selectedBoard} />
            ) : (
              <span
                className="h-7 w-7 rounded-sm flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "#f3f4f6",
                  color: "#9ca3af",
                }}
              >
                <BoardIcon size={18} strokeWidth={2} />
              </span>
            )}
            <span className="max-w-[160px] truncate">{displayName}</span>
            <ChevronDown className="h-3 w-3 text-gray-400" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56 shadow-sm border-[#E4E7EB]">
          {boards.length === 0 ? (
            <div className="px-3 py-4 text-center">
              <div className="h-8 w-8 rounded-lg bg-gray-100 flex items-center justify-center mx-auto mb-2">
                <BoardIcon size={16} className="text-gray-400" />
              </div>
              <p className="text-xs text-gray-500">No boards yet</p>
            </div>
          ) : (
            boards.map((board) => {
              const isSelected = board.id === selectedBoardId;
              return (
                <DropdownMenuItem
                  key={board.id}
                  onClick={() => onSelectBoard(board.id)}
                  className={`flex items-center gap-2.5 py-2 ${isSelected ? "bg-gray-50" : ""}`}
                >
                  <BoardSwitcherIcon board={board} />
                  <span className="flex-1 truncate text-[15px]">{board.name}</span>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 text-gray-500 shrink-0" />
                  )}
                </DropdownMenuItem>
              );
            })
          )}
          {onCreateBoard && (
            <DropdownMenuItem onClick={onCreateBoard} className="gap-2.5 py-2 text-gray-500">
              <div className="h-7 w-7 rounded bg-gray-100 flex items-center justify-center shrink-0">
                <Plus className="h-3 w-3 text-gray-400" />
              </div>
              <span className="text-[15px]">New board</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Settings menu */}
      <div className="relative">
        <DropdownMenu onOpenChange={(open) => { if (open && hintVisible) dismissHint(); }}>
          <DropdownMenuTrigger asChild>
            <button
              className={cn(
                "p-1 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors",
                hintVisible && "ring-2 ring-gray-900 ring-offset-2 text-gray-600"
              )}
              disabled={loading}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48 shadow-sm border-[#E4E7EB]">
            {onEditBoard && selectedBoard && (
              <DropdownMenuItem onClick={onEditBoard}>
                <Pencil size={16} strokeWidth={1.5} className="mr-2 opacity-60" />
                Edit board
              </DropdownMenuItem>
            )}
            {onAddColumn && (
              <DropdownMenuItem onClick={onAddColumn}>
                <Plus size={16} strokeWidth={1.5} className="mr-2 opacity-60" />
                Add column
              </DropdownMenuItem>
            )}
            {onManageTemplates && (
              <DropdownMenuItem onClick={onManageTemplates}>
                <FileText size={16} strokeWidth={1.5} className="mr-2 opacity-60" />
                Templates
              </DropdownMenuItem>
            )}
            {onDuplicateBoard && selectedBoard && (
              <DropdownMenuItem onClick={onDuplicateBoard}>
                <Copy size={16} strokeWidth={1.5} className="mr-2 opacity-60" />
                Duplicate board
              </DropdownMenuItem>
            )}
            {onSaveAsTemplate && selectedBoard && (
              <DropdownMenuItem onClick={onSaveAsTemplate}>
                <BookmarkPlus size={16} strokeWidth={1.5} className="mr-2 opacity-60" />
                Save as template
              </DropdownMenuItem>
            )}
            {onDeleteBoard && selectedBoard && (
              <DropdownMenuItem
                onClick={onDeleteBoard}
                className="text-red-600 focus:text-red-600"
              >
                <Trash2 size={16} strokeWidth={1.5} className="mr-2 opacity-60" />
                Delete board
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Template hint tooltip */}
        {hintVisible && (
          <div
            className="absolute top-full left-1/2 -translate-x-1/2 mt-2.5 z-50 animate-in fade-in slide-in-from-top-1 duration-300"
            onClick={dismissHint}
          >
            <div className="relative bg-gray-900 text-white text-xs font-medium px-3 py-2 rounded-lg shadow-lg whitespace-nowrap cursor-pointer">
              {/* Arrow */}
              <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-gray-900 rotate-45" />
              Click here, then &quot;Save as template&quot;
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
