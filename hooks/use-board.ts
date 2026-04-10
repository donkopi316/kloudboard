import { useState, useEffect, useCallback } from "react";

import { apiFetch } from "@/lib/api-client";
import { Board } from "@/lib/types/video.types";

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

export function useBoard(projectId?: string) {
  const [boardId, setBoardId] = useState<string>(() => {
    if (!projectId || typeof window === "undefined") return "";
    if (localStorage.getItem(getDashboardKey(projectId)) === "dashboard") return "";
    return localStorage.getItem(`selectedBoardId_${projectId}`) || "";
  });
  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasFetchedOnce, setHasFetchedOnce] = useState(false);
  const [showDashboard, setShowDashboard] = useState(() => {
    if (!projectId || typeof window === "undefined") return false;
    return localStorage.getItem(getDashboardKey(projectId)) === "dashboard";
  });

  const fetchBoards = useCallback(async () => {
    if (!projectId) {
      setBoards([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      const response = await apiFetch(`/api/projects/${projectId}/boards`, {
        cache: "no-store",
      });

      if (response.ok) {
        const data = await response.json();
        const fetchedBoards = data.boards || [];
        setBoards(fetchedBoards);

        if (fetchedBoards.length === 0) {
          setShowDashboard(true);
          return;
        }

        // Respect persisted dashboard preference
        const viewPref = localStorage.getItem(getDashboardKey(projectId));
        if (viewPref === "dashboard") {
          setShowDashboard(true);
          return;
        }

        // Select a board: use saved if it still exists, otherwise fall back to default/first
        const savedBoardId = localStorage.getItem(`selectedBoardId_${projectId}`);
        const savedBoardExists = savedBoardId && fetchedBoards.some((b: Board) => b.id === savedBoardId);
        if (!savedBoardExists && fetchedBoards.length > 0) {
          const defaultBoard = fetchedBoards.find((b: Board) => b.is_default) || fetchedBoards[0];
          if (defaultBoard) {
            setBoardId(defaultBoard.id);
            localStorage.setItem(`selectedBoardId_${projectId}`, defaultBoard.id);
          }
        }
      } else if (response.status === 404) {
        setBoards([]);
      } else {
        console.warn(`Failed to fetch boards: ${response.status} ${response.statusText}`);
        setBoards([]);
      }
    } catch (error) {
      console.error("Error fetching boards:", error);
      setBoards([]);
    } finally {
      setLoading(false);
      setHasFetchedOnce(true);
    }
  }, [projectId]);

  useEffect(() => {
    if (projectId) {
      const viewPref = localStorage.getItem(getDashboardKey(projectId));
      if (viewPref === "dashboard") {
        setShowDashboard(true);
      } else {
        const savedBoardId = localStorage.getItem(`selectedBoardId_${projectId}`);
        if (savedBoardId) {
          setBoardId(savedBoardId);
        }
      }
      fetchBoards();
    } else {
      setBoards([]);
      setBoardId("");
      setLoading(false);
    }
  }, [projectId, fetchBoards]);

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

  const refreshBoards = useCallback(() => fetchBoards(), [fetchBoards]);

  /** Merge a board row from PATCH (or elsewhere) so UI updates immediately; pair with refreshBoards if needed. */
  const mergeBoard = useCallback((updated: Board) => {
    setBoards((prev) => {
      const idx = prev.findIndex((b) => b.id === updated.id);
      if (idx === -1) return prev;
      const next = [...prev];
      next[idx] = { ...next[idx], ...updated };
      return next;
    });
  }, []);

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
