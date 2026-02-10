"use client";

import { Check, Plus, Pencil, FileText, ChevronDown, MoreHorizontal } from "lucide-react";
import { BoardIcon } from "@/components/icons/board-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Board } from "@/lib/types/video.types";

interface BoardSelectorProps {
  boards: Board[];
  selectedBoardId: string;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: () => void;
  onEditBoard?: () => void;
  onManageTemplates?: () => void;
  loading?: boolean;
}

export function BoardSelector({
  boards,
  selectedBoardId,
  onSelectBoard,
  onCreateBoard,
  onEditBoard,
  onManageTemplates,
  loading = false,
}: BoardSelectorProps) {
  const selectedBoard = boards.find((b) => b.id === selectedBoardId);
  const displayName = selectedBoard?.name || "Select board";

  return (
    <div className="flex items-center gap-1">
      {/* Board switcher — inline breadcrumb style */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="flex items-center gap-1 px-1 py-0.5 -mx-1 rounded-md text-[13px] font-semibold text-[#1a2530] hover:bg-gray-100 transition-colors disabled:opacity-50"
            disabled={loading}
          >
            <span className="max-w-[180px] truncate">{displayName}</span>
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
                  <div
                    className="h-5 w-5 rounded flex items-center justify-center flex-shrink-0"
                    style={{
                      backgroundColor: board.color ? `${board.color}18` : "#f3f4f6",
                      color: board.color || "#9ca3af",
                    }}
                  >
                    <BoardIcon
                      size={12}
                      strokeWidth={1.5}
                    />
                  </div>
                  <span className="flex-1 truncate text-[13px]">{board.name}</span>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 text-gray-500 flex-shrink-0" />
                  )}
                </DropdownMenuItem>
              );
            })
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onCreateBoard} className="gap-2.5 py-2 text-gray-500">
            <div className="h-5 w-5 rounded bg-gray-100 flex items-center justify-center flex-shrink-0">
              <Plus className="h-3 w-3 text-gray-400" />
            </div>
            <span className="text-[13px]">New board</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Settings menu */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="p-1 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            disabled={loading}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44 shadow-sm border-[#E4E7EB]">
          {onEditBoard && selectedBoard && (
            <DropdownMenuItem onClick={onEditBoard}>
              <Pencil size={16} strokeWidth={1.5} className="mr-2 opacity-60" />
              Edit board
            </DropdownMenuItem>
          )}
          {onManageTemplates && (
            <DropdownMenuItem onClick={onManageTemplates}>
              <FileText size={16} strokeWidth={1.5} className="mr-2 opacity-60" />
              Templates
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
