import { useState, useEffect, useCallback } from "react";

import { apiFetch } from "@/lib/api-client";
import { createClient } from "@/lib/supabase/client";
import { Board } from "@/lib/types/video.types";

export function useBoard(projectId?: string) {
  const [boardId, setBoardId] = useState<string>("");
  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDashboard, setShowDashboard] = useState(false);
  const supabase = createClient();

  const fetchBoards = useCallback(async () => {
    if (!projectId) {
      setBoards([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await apiFetch(`/api/projects/${projectId}/boards`, {
        credentials: "include",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "Content-Type": "application/json",
        },
      });

      if (response.ok) {
        const data = await response.json();
        const fetchedBoards = data.boards || [];
        setBoards(fetchedBoards);

        if (fetchedBoards.length === 0) {
          setShowDashboard(true);
        }

        // If no board is selected, select the default board or first board
        const savedBoardId = localStorage.getItem(`selectedBoardId_${projectId}`);
        if (!savedBoardId && fetchedBoards.length > 0) {
          const defaultBoard = fetchedBoards.find((b: Board) => b.is_default) || fetchedBoards[0];
          if (defaultBoard) {
            setBoardId(defaultBoard.id);
            localStorage.setItem(`selectedBoardId_${projectId}`, defaultBoard.id);
          }
        }
      } else if (response.status === 404) {
        // Endpoint not implemented yet - silently handle by setting empty boards
        setBoards([]);
      } else {
        // Other errors - log but don't throw
        console.warn(`Failed to fetch boards: ${response.status} ${response.statusText}`);
        setBoards([]);
      }
    } catch (error) {
      console.error("Error fetching boards:", error);
      setBoards([]);
    } finally {
      setLoading(false);
    }
  }, [projectId, supabase]);

  useEffect(() => {
    if (projectId) {
      const savedBoardId = localStorage.getItem(`selectedBoardId_${projectId}`);
      if (savedBoardId) {
        setBoardId(savedBoardId);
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
    }
  }, [projectId]);

  const clearBoard = useCallback(() => {
    setShowDashboard(true);
  }, []);

  const refreshBoards = useCallback(() => {
    fetchBoards();
  }, [fetchBoards]);

  const currentBoard = boards.find((b) => b.id === boardId) || null;

  return {
    boardId,
    setBoard,
    boards,
    currentBoard,
    loading,
    refreshBoards,
    showDashboard,
    clearBoard,
  };
}
