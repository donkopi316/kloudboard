"use client";

import { useState } from "react";
import { Check, Plus, Pencil, Columns, FileText, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Board } from "@/lib/types/video.types";
import { cn } from "@/lib/utils";

interface BoardSelectorProps {
  boards: Board[];
  selectedBoardId: string;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: () => void;
  onEditBoard?: () => void;
  onAddColumn?: () => void;
  onManageTemplates?: () => void;
  loading?: boolean;
}

export function BoardSelector({
  boards,
  selectedBoardId,
  onSelectBoard,
  onCreateBoard,
  onEditBoard,
  onAddColumn,
  onManageTemplates,
  loading = false,
}: BoardSelectorProps) {
  const [open, setOpen] = useState(false);

  const selectedBoard = boards.find((b) => b.id === selectedBoardId);
  const displayName = selectedBoard?.name || "Select board";

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-2"
          disabled={loading}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Settings
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">Boards</DropdownMenuLabel>
        {boards.length === 0 ? (
          <div className="px-2 py-2 text-sm text-muted-foreground">
            No boards yet
          </div>
        ) : (
          boards.map((board) => (
            <DropdownMenuItem
              key={board.id}
              onClick={() => {
                onSelectBoard(board.id);
                setOpen(false);
              }}
              className="flex items-center justify-between"
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                {board.color && (
                  <div
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: board.color }}
                  />
                )}
                <span className="truncate">{board.name}</span>
              </div>
              {board.id === selectedBoardId && (
                <Check className="h-4 w-4 text-foreground flex-shrink-0" />
              )}
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuItem
          onClick={() => {
            onCreateBoard();
            setOpen(false);
          }}
        >
          <Plus className="h-4 w-4 mr-2" />
          New board
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">Settings</DropdownMenuLabel>
        {onAddColumn && (
          <DropdownMenuItem
            onClick={() => {
              onAddColumn();
              setOpen(false);
            }}
          >
            <Columns className="h-4 w-4 mr-2" />
            Add column
          </DropdownMenuItem>
        )}
        {onEditBoard && selectedBoard && (
          <DropdownMenuItem
            onClick={() => {
              onEditBoard();
              setOpen(false);
            }}
          >
            <Pencil className="h-4 w-4 mr-2" />
            Edit board
          </DropdownMenuItem>
        )}
        {onManageTemplates && (
          <DropdownMenuItem
            onClick={() => {
              onManageTemplates();
              setOpen(false);
            }}
          >
            <FileText className="h-4 w-4 mr-2" />
            Templates
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
