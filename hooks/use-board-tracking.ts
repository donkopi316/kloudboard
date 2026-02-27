"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import type { Board, KanbanStage, Video } from "@/lib/types/video.types";

export interface StageBreakdown {
  name: string;
  color: string;
  count: number;
}

export interface RecentActivityItem {
  id: string;
  title: string;
  type: "completed" | "created";
  date: string;
  boardName: string;
  boardColor: string;
}

export interface BoardTrackingStats {
  boardId: string;
  boardName: string;
  boardColor: string;
  total: number;
  active: number;
  completed: number;
  overdue: number;
  completionPercent: number;
  stageBreakdown: StageBreakdown[];
  lastActivity: string | null;
}

function isCompleted(v: Video): boolean {
  return (
    v.is_archived ||
    (v as any).is_completed ||
    v.status === "Completed" ||
    !!v.completed_at
  );
}

function isOverdue(v: Video): boolean {
  return !!v.due_date && new Date(v.due_date) < new Date() && !isCompleted(v);
}

export function useBoardTracking(
  projectId: string,
  boards: Board[]
) {
  const [stats, setStats] = useState<BoardTrackingStats[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>([]);
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!projectId || boards.length === 0) return;

    let cancelled = false;
    setLoading(true);

    async function fetchData() {
      try {
        // Fetch all videos and all stages in parallel
        const [videosRes, stagesRes] = await Promise.all([
          apiFetch(`/api/projects/${projectId}/videos`),
          apiFetch(`/api/projects/${projectId}/stages`),
        ]);

        if (cancelled) return;

        const allVideos: Video[] = videosRes.ok
          ? (await videosRes.json()).videos || []
          : [];
        const allStages: KanbanStage[] = stagesRes.ok
          ? (await stagesRes.json()).stages || []
          : [];

        // Group videos by board_id
        const videosByBoard = new Map<string, Video[]>();
        let unassigned = 0;

        for (const v of allVideos) {
          if (!v.board_id) {
            unassigned++;
            continue;
          }
          if (!videosByBoard.has(v.board_id)) {
            videosByBoard.set(v.board_id, []);
          }
          videosByBoard.get(v.board_id)!.push(v);
        }

        // Group stages by board_id
        const stagesByBoard = new Map<string, KanbanStage[]>();
        for (const s of allStages) {
          const bid = s.board_id || "";
          if (!stagesByBoard.has(bid)) {
            stagesByBoard.set(bid, []);
          }
          stagesByBoard.get(bid)!.push(s);
        }

        // Compute per-board stats
        const computed: BoardTrackingStats[] = boards.map((board) => {
          const videos = videosByBoard.get(board.id) || [];
          const total = videos.length;
          const completedCount = videos.filter(isCompleted).length;
          const activeCount = total - completedCount;
          const overdueCount = videos.filter(isOverdue).length;
          const completionPercent = total > 0 ? Math.round((completedCount / total) * 100) : 0;

          // Stage breakdown — match video.status to stage.name
          // Use board-specific stages, falling back to unscoped stages (board_id is null)
          const boardStages = stagesByBoard.get(board.id) || stagesByBoard.get("") || [];
          const stageCounts = new Map<string, number>();
          for (const v of videos) {
            if (v.status && !isCompleted(v)) {
              stageCounts.set(v.status, (stageCounts.get(v.status) || 0) + 1);
            }
          }
          const stageBreakdown: StageBreakdown[] = boardStages
            .filter((s) => stageCounts.has(s.name))
            .map((s) => ({
              name: s.name,
              color: s.color,
              count: stageCounts.get(s.name) || 0,
            }));

          // Last activity — most recent updated_at or completed_at
          let lastActivity: string | null = null;
          for (const v of videos) {
            const dates = [v.updated_at, v.completed_at].filter(Boolean) as string[];
            for (const d of dates) {
              if (!lastActivity || d > lastActivity) lastActivity = d;
            }
          }

          return {
            boardId: board.id,
            boardName: board.name,
            boardColor: board.color || "#9ca3af",
            total,
            active: activeCount,
            completed: completedCount,
            overdue: overdueCount,
            completionPercent,
            stageBreakdown,
            lastActivity,
          };
        });

        // Build recent activity from all videos with a known board
        const boardMap = new Map(boards.map((b) => [b.id, b]));
        const events: RecentActivityItem[] = [];
        for (const v of allVideos) {
          const board = v.board_id ? boardMap.get(v.board_id) : undefined;
          if (!board) continue;
          const boardName = board.name;
          const boardColor = board.color || "#9ca3af";
          events.push({
            id: `${v.id}-created`,
            title: v.title,
            type: "created",
            date: v.created_at,
            boardName,
            boardColor,
          });
          if (v.completed_at) {
            events.push({
              id: `${v.id}-completed`,
              title: v.title,
              type: "completed",
              date: v.completed_at,
              boardName,
              boardColor,
            });
          }
        }
        events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const topActivity = events.slice(0, 20);

        if (!cancelled) {
          setStats(computed);
          setRecentActivity(topActivity);
          setUnassignedCount(unassigned);
          setLoading(false);
        }
      } catch (err) {
        console.error("Board tracking fetch error:", err);
        if (!cancelled) setLoading(false);
      }
    }

    fetchData();
    return () => { cancelled = true; };
  }, [projectId, boards]);

  return { stats, recentActivity, unassignedCount, loading };
}
