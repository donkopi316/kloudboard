"use client";

import { Plus, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Board } from "@/lib/types/video.types";
import { BoardIcon } from "@/components/icons/board-icon";
import { BoardCard } from "./board-card";

export interface BoardMember {
  user_id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
}

interface BoardDashboardProps {
  boards: Board[];
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: () => void;
  onImportCsv: () => void;
  onEditBoard?: (boardId: string) => void;
  members?: BoardMember[];
}

export function BoardDashboard({
  boards,
  onSelectBoard,
  onCreateBoard,
  onImportCsv,
  onEditBoard,
  members = [],
}: BoardDashboardProps) {
  if (boards.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: "10vh" }}>
        <div className="text-center max-w-sm">
          <div className="h-12 w-12 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-4">
            <BoardIcon size={24} className="text-gray-400" />
          </div>
          <h2 className="text-base font-semibold text-gray-900 mb-1.5">
            No boards yet
          </h2>
          <p className="text-sm text-gray-500 mb-5">
            Create your first board to start organizing your workflow, or import from CSV.
          </p>
          <div className="flex items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onImportCsv}
              className="gap-1.5 h-8"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </Button>
            <Button
              size="sm"
              onClick={onCreateBoard}
              className="gap-1.5 h-8 bg-gray-900 text-white hover:bg-gray-800"
            >
              <Plus className="h-3.5 w-3.5" />
              New board
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-8 py-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {boards.map((board) => (
          <BoardCard
            key={board.id}
            board={board}
            onSelect={onSelectBoard}
            onSettings={onEditBoard}
            members={members}
          />
        ))}

        {/* New board */}
        <button
          onClick={onCreateBoard}
          className="rounded-xl border border-dashed border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 transition-all flex items-center justify-center min-h-[88px] group"
        >
          <div className="flex items-center gap-2 text-gray-400 group-hover:text-gray-500 transition-colors">
            <Plus className="h-4 w-4" />
            <span className="text-sm font-medium">New board</span>
          </div>
        </button>

        {/* Import CSV */}
        <button
          onClick={onImportCsv}
          className="rounded-xl border border-dashed border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 transition-all flex items-center justify-center min-h-[88px] group"
        >
          <div className="flex items-center gap-2 text-gray-400 group-hover:text-gray-500 transition-colors">
            <Upload className="h-4 w-4" />
            <span className="text-sm font-medium">Import CSV</span>
          </div>
        </button>
      </div>
    </div>
  );
}
