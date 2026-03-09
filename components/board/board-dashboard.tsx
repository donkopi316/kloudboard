"use client";

import { useEffect, useState } from "react";
import { Plus, Upload, LayoutGrid, CheckCircle, PlusCircle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Board } from "@/lib/types/video.types";
import { BoardCard } from "./board-card";
import { useBoardTracking } from "@/hooks/use-board-tracking";
import { apiFetch } from "@/lib/api-client";

export interface BoardMember {
  user_id: string;
  email: string;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface BoardDashboardProps {
  boards: Board[];
  projectId: string;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: () => void;
  onImportCsv: () => void;
  onEditBoard?: (boardId: string) => void;
  members?: BoardMember[];
}

export function BoardDashboard({
  boards,
  projectId,
  onSelectBoard,
  onCreateBoard,
  onImportCsv,
  onEditBoard,
  members = [],
}: BoardDashboardProps) {
  // Per-board member IDs: { boardId -> Set<userId> }
  const [boardMemberMap, setBoardMemberMap] = useState<Record<string, Set<string>>>({});
  const { stats, recentActivity } = useBoardTracking(projectId, boards);

  useEffect(() => {
    if (!projectId || boards.length === 0) return;

    let cancelled = false;

    async function fetchAllBoardMembers() {
      const entries: [string, Set<string>][] = await Promise.all(
        boards.map(async (board) => {
          try {
            const res = await apiFetch(
              `/api/projects/${projectId}/boards/${board.id}/members`
            );
            if (res.ok) {
              const data = await res.json();
              const ids = (data.members || []).map((m: { user_id: string }) => m.user_id);
              return [board.id, new Set<string>(ids)] as [string, Set<string>];
            }
          } catch (err) {
            console.warn(`Failed to fetch members for board ${board.id}:`, err);
          }
          return [board.id, new Set<string>()] as [string, Set<string>];
        })
      );
      if (!cancelled) {
        setBoardMemberMap(Object.fromEntries(entries));
      }
    }

    fetchAllBoardMembers();
    return () => { cancelled = true; };
  }, [projectId, boards]);

  function getBoardMembers(board: Board): BoardMember[] {
    const ids = boardMemberMap[board.id];
    const owner = board.created_by
      ? members.find((m) => m.user_id === board.created_by)
      : undefined;

    const boardMembers = ids && ids.size > 0
      ? members.filter((m) => ids.has(m.user_id))
      : [];

    // Owner always first, deduplicated
    if (owner) {
      const rest = boardMembers.filter((m) => m.user_id !== owner.user_id);
      return [owner, ...rest];
    }
    return boardMembers;
  }

  return (
    <div className="px-8 py-6 space-y-5">
      {/* Header bar */}
      <div className="flex items-center gap-2.5">
        <h2 className="text-sm font-medium text-gray-900">Your boards</h2>
        <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500 tabular-nums">
          {boards.length}
        </span>
      </div>

      {boards.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24">
          <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center mb-4">
            <LayoutGrid className="h-6 w-6 text-gray-400" />
          </div>
          <h3 className="text-base font-semibold text-gray-900 mb-1">No boards yet</h3>
          <p className="text-sm text-gray-500 mb-5 text-center max-w-xs">
            Create your first board to start organizing your workflow, or import from CSV.
          </p>
          <div className="flex items-center gap-2">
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
      ) : (
        /* Board grid — fixed-width cards matching kanban columns */
        <div className="flex flex-wrap gap-3">
          {boards.map((board) => (
            <div key={board.id} className="w-[340px]">
              <BoardCard
                board={board}
                onSelect={onSelectBoard}
                onSettings={onEditBoard}
                members={getBoardMembers(board)}
                stats={stats.find(s => s.boardId === board.id)}
              />
            </div>
          ))}

          {/* Add board card */}
          <button
            onClick={onCreateBoard}
            className="w-[340px] rounded-lg border border-dashed border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 transition-all flex items-center justify-center min-h-[80px] group"
          >
            <div className="flex items-center gap-1.5 text-gray-400 group-hover:text-gray-500 transition-colors">
              <Plus className="h-4 w-4" />
              <span className="text-[13px] font-medium">New board</span>
            </div>
          </button>
        </div>
      )}

      {/* Recent activity feed */}
      {boards.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-gray-900">Recent activity</h2>
          {recentActivity.length === 0 ? (
            <div className="rounded-lg border border-[#E4E7EB] bg-white flex items-center justify-center h-24 text-sm text-gray-400">
              No recent activity
            </div>
          ) : (
            <div className="rounded-lg border border-[#E4E7EB] bg-white divide-y divide-[#E4E7EB]">
              {recentActivity.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-3 px-4 py-2.5"
                >
                  {item.type === "completed" ? (
                    <div className="mt-0.5 h-6 w-6 rounded-full bg-green-50 flex items-center justify-center shrink-0">
                      <CheckCircle className="h-3.5 w-3.5 text-green-600" />
                    </div>
                  ) : (
                    <div className="mt-0.5 h-6 w-6 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                      <PlusCircle className="h-3.5 w-3.5 text-blue-600" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] text-gray-900 truncate">{item.title}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1.5">
                      <span>{item.type === "completed" ? "Completed" : "Created"}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-full inline-block"
                          style={{ backgroundColor: item.boardColor }}
                        />
                        {item.boardName}
                      </span>
                      <span>·</span>
                      <span>{formatDistanceToNow(new Date(item.date), { addSuffix: true })}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
