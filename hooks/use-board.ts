import { useState, useEffect, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api-client";
import { Board } from "@/lib/types/video.types";

const BOARDS_QUERY_KEY = "boards";

function getDashboardKey(projectId: string) {
  return `boardView_${projectId}`;
}

/** For loading UI: mirror persisted board vs dashboard preference before useBoard finishes fetching. */
export function getBoardRouteLoadingVariant(
  projectId: string | undefined,
): "kanban" | "dashboard" {
  if (!projectId || typeof window === "undefined") return "kanban";
  try {
    return localStorage.getItem(getDashboardKey(projectId)) === "dashboard"
      ? "dashboard"
      : "kanban";
  } catch {
    return "kanban";
  }
}

async function fetchBoards(projectId: string): Promise<Board[]> {
  const response = await apiFetch(`/api/projects/${projectId}/boards`, {
    cache: "no-store",
  });
  if (response.ok) {
    const data = await response.json();
    return data.boards || [];
  }
  if (response.status === 404) return [];
  console.warn(`Failed to fetch boards: ${response.status} ${response.statusText}`);
  return [];
}

export function useBoard(projectId?: string) {
  const queryClient = useQueryClient();

  const { data: fetchedBoards, isLoading: queryLoading } = useQuery({
    queryKey: [BOARDS_QUERY_KEY, projectId],
    queryFn: () => fetchBoards(projectId!),
    enabled: Boolean(projectId),
  });

  const boards = fetchedBoards ?? [];

  const [boardId, setBoardId] = useState<string>(() => {
    if (!projectId || typeof window === "undefined") return "";
    if (localStorage.getItem(getDashboardKey(projectId)) === "dashboard") return "";
    return localStorage.getItem(`selectedBoardId_${projectId}`) || "";
  });
  const [showDashboard, setShowDashboard] = useState(() => {
    if (!projectId || typeof window === "undefined") return false;
    return localStorage.getItem(getDashboardKey(projectId)) === "dashboard";
  });
  const [hasFetchedOnce, setHasFetchedOnce] = useState(false);

  // Resolve boardId when boards arrive from query
  useEffect(() => {
    if (!projectId || queryLoading) return;

    setHasFetchedOnce(true);

    if (boards.length === 0) {
      setShowDashboard(true);
      return;
    }

    const viewPref = localStorage.getItem(getDashboardKey(projectId));
    if (viewPref === "dashboard") {
      setShowDashboard(true);
      return;
    }

    const savedBoardId = localStorage.getItem(`selectedBoardId_${projectId}`);
    const savedBoardExists = savedBoardId && boards.some((b: Board) => b.id === savedBoardId);
    if (savedBoardExists) {
      setBoardId(savedBoardId);
    } else if (boards.length > 0) {
      const defaultBoard = boards.find((b: Board) => b.is_default) || boards[0];
      if (defaultBoard) {
        setBoardId(defaultBoard.id);
        localStorage.setItem(`selectedBoardId_${projectId}`, defaultBoard.id);
      }
    }
  }, [projectId, boards, queryLoading]);

  const setBoard = useCallback((newBoardId: string) => {
    setBoardId(newBoardId);
    setShowDashboard(false);
    if (projectId) {
      localStorage.setItem(`selectedBoardId_${projectId}`, newBoardId);
      localStorage.setItem(getDashboardKey(projectId), "board");
    }
  }, [projectId]);

  const clearBoard = useCallback(() => {
    setShowDashboard(true);
    if (projectId) {
      localStorage.setItem(getDashboardKey(projectId), "dashboard");
    }
  }, [projectId]);

  const refreshBoards = useCallback(() => {
    if (projectId) {
      return queryClient.invalidateQueries({ queryKey: [BOARDS_QUERY_KEY, projectId] });
    }
  }, [projectId, queryClient]);

  /** Merge a board row from PATCH (or elsewhere) so UI updates immediately; pair with refreshBoards if needed. */
  const mergeBoard = useCallback((updated: Board) => {
    queryClient.setQueryData<Board[]>([BOARDS_QUERY_KEY, projectId], (prev) => {
      if (!prev) return prev;
      const idx = prev.findIndex((b) => b.id === updated.id);
      if (idx === -1) return prev;
      const next = [...prev];
      next[idx] = { ...next[idx], ...updated };
      return next;
    });
  }, [projectId, queryClient]);

  const loading = Boolean(projectId) && queryLoading;
  const currentBoard = boards.find((b) => b.id === boardId) || null;

  return {
    boardId,
    setBoard,
    boards,
    currentBoard,
    loading,
    refreshBoards,
    mergeBoard,
    showDashboard,
    clearBoard,
    hasFetchedOnce,
  };
}
