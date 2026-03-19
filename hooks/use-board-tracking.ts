"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import type { Board } from "@/lib/types/video.types";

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
        const res = await apiFetch(`/api/projects/${projectId}/boards/summary`);

        if (cancelled) return;

        if (!res.ok) {
          setStats([]);
          setRecentActivity([]);
          setUnassignedCount(0);
          setLoading(false);
          return;
        }

        const data = await res.json();
        const statsFromApi: BoardTrackingStats[] = data.stats || [];
        const activityFromApi: RecentActivityItem[] = data.recentActivity || [];
        const unassigned = typeof data.unassignedCount === "number" ? data.unassignedCount : 0;

        if (!cancelled) {
          setStats(statsFromApi);
          setRecentActivity(activityFromApi);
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
