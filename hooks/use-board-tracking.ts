"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import type { Board } from "@/lib/types/video.types";
import { boardFallbackColor } from "@/components/board/board-card";

export interface StageBreakdown {
  name: string;
  color: string;
  count: number;
}

export interface RecentActivityItem {
  id: string;
  action: string;
  title: string;
  videoId?: string;
  user: { id: string; name: string; avatar_url?: string } | null;
  details: string;
  metadata?: Record<string, any>;
  boardName: string;
  boardId?: string;
  boardColor: string;
  date: string;
}

export interface TeamActivityMember {
  userId: string;
  name: string;
  avatar_url?: string;
  role: string;
  roleTier: string;
  lastActiveAt: string | null;
  actionsToday: number;
  cardMovesToday: number;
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

export function useBoardTracking(
  projectId: string,
  boards: Board[]
) {
  const [stats, setStats] = useState<BoardTrackingStats[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>([]);
  const [teamActivity, setTeamActivity] = useState<TeamActivityMember[]>([]);
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!projectId || boards.length === 0) return;

    let cancelled = false;
    setLoading(true);

    async function fetchData() {
      try {
        const res = await apiFetch(`/api/projects/${projectId}/boards/summary`);

        if (cancelled) return;

        if (!res.ok) {
          setStats([]);
          setRecentActivity([]);
          setTeamActivity([]);
          setUnassignedCount(0);
          setLoading(false);
          return;
        }

        const data = await res.json();
        const statsFromApi: BoardTrackingStats[] = data.stats || [];
        const activityFromApi: RecentActivityItem[] = data.recentActivity || [];
        const teamFromApi: TeamActivityMember[] = data.teamActivity || [];
        const unassigned = typeof data.unassignedCount === "number" ? data.unassignedCount : 0;

        if (!cancelled) {
          // Enrich colors from the boards array — use board.color or hash-based fallback
          const boardByIdColor = new Map(boards.map((b) => [b.id, b.color || boardFallbackColor(b.id)]));
          const boardByNameColor = new Map(boards.map((b) => [b.name, b.color || boardFallbackColor(b.id)]));
          const resolveColor = (id?: string, name?: string, fallback?: string) =>
            fallback || (id && boardByIdColor.get(id)) || (name && boardByNameColor.get(name)) || "#9ca3af";
          const enrichedStats = statsFromApi.map((s) => ({
            ...s,
            boardColor: resolveColor(s.boardId, s.boardName, s.boardColor),
          }));
          const enrichedActivity = activityFromApi.map((a) => ({
            ...a,
            boardColor: resolveColor(a.boardId, a.boardName, a.boardColor),
          }));
          setStats(enrichedStats);
          setRecentActivity(enrichedActivity);
          setTeamActivity(teamFromApi);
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

  return { stats, recentActivity, teamActivity, unassignedCount, loading };
}
