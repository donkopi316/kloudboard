"use client";

import { useState, useEffect, useCallback } from "react";
import { Board } from "@/lib/types/video.types";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000/api";

export function useBoard(projectId: string) {
  const [boardId, setBoardId] = useState<string>("");
  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchBoards = useCallback(async () => {
    if (!projectId) {
      setBoards([]);
      setBoardId("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const response = await fetch(`${BASE_URL}/projects/${projectId}/boards`, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        const fetchedBoards = data.boards || [];
        setBoards(fetchedBoards);

        // Select default board or first board
        const savedBoardId = localStorage.getItem(`selectedBoardId_${projectId}`);
        const defaultBoard = fetchedBoards.find((b: Board) => b.is_default);
        const savedBoard = fetchedBoards.find((b: Board) => b.id === savedBoardId);

        if (savedBoard) {
          setBoardId(savedBoard.id);
        } else if (defaultBoard) {
          setBoardId(defaultBoard.id);
        } else if (fetchedBoards.length > 0) {
          setBoardId(fetchedBoards[0].id);
        } else {
          setBoardId("");
        }
      }
    } catch (error) {
      console.error("Error fetching boards:", error);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchBoards();
  }, [fetchBoards]);

  const setBoard = useCallback((newBoardId: string) => {
    setBoardId(newBoardId);
    if (projectId) {
      localStorage.setItem(`selectedBoardId_${projectId}`, newBoardId);
    }
  }, [projectId]);

  const refreshBoards = useCallback(() => {
    fetchBoards();
  }, [fetchBoards]);

  const currentBoard = boards.find((b) => b.id === boardId);

  return {
    boardId,
    setBoard,
    boards,
    currentBoard,
    loading,
    refreshBoards,
  };
}
