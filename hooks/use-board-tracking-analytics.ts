"use client";

import { useEffect, useState, useMemo } from "react";
import { apiFetch } from "@/lib/api-client";
import type { KanbanStage, Video } from "@/lib/types/video.types";
import type { TimePeriod } from "@/components/dashboard/platform-analytics-chart";
import { TIME_PERIOD_CONFIG } from "@/components/dashboard/platform-analytics-chart";

export interface StageDistributionItem {
  name: string;
  color: string;
  count: number;
}

export interface ThroughputItem {
  label: string;
  completed: number;
}

export interface TeamMemberPerformance {
  userId: string;
  name: string;
  avatarUrl?: string;
  assigned: number;
  completed: number;
  avgDays: number;
  overdue: number;
}

export interface BottleneckItem {
  name: string;
  color: string;
  avgDays: number;
}

export interface ActivityItem {
  id: string;
  videoId: string;
  title: string;
  type: "completed" | "created";
  date: string;
}

export interface BoardTrackingAnalytics {
  totalActive: number;
  completedThisPeriod: number;
  avgCompletionDays: number;
  overdueCount: number;
  stageDistribution: StageDistributionItem[];
  throughputData: ThroughputItem[];
  teamPerformance: TeamMemberPerformance[];
  bottleneckData: BottleneckItem[];
  recentActivity: ActivityItem[];
  loading: boolean;
}

interface TeamMember {
  user_id: string;
  email: string;
  full_name?: string;
  name?: string;
  avatar_url?: string;
}

function getPeriodStart(timePeriod: TimePeriod): Date {
  const now = new Date();
  if (timePeriod === "ytd") {
    return new Date(now.getFullYear(), 0, 1);
  }
  const config = TIME_PERIOD_CONFIG[timePeriod];
  const days = config?.days || 30;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export function useBoardTrackingAnalytics(
  projectId: string | undefined,
  boardId: string | undefined,
  timePeriod: TimePeriod
): BoardTrackingAnalytics {
  const [videos, setVideos] = useState<Video[]>([]);
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectId || !boardId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    async function fetchData() {
      try {
        const [videosRes, stagesRes, teamRes] = await Promise.all([
          apiFetch(`/api/projects/${projectId}/videos?board_id=${boardId}`),
          apiFetch(`/api/projects/${projectId}/stages?board_id=${boardId}`),
          apiFetch(`/api/projects/${projectId}/team`),
        ]);

        if (cancelled) return;

        const videosData: Video[] = videosRes.ok
          ? (await videosRes.json()).videos || []
          : [];
        const stagesData: KanbanStage[] = stagesRes.ok
          ? (await stagesRes.json()).stages || []
          : [];
        const teamData = teamRes.ok
          ? (await teamRes.json()).members || []
          : [];

        setVideos(videosData);
        setStages(stagesData);
        setTeam(
          teamData.map((m: any) => ({
            user_id: m.user_id || m.id,
            email: m.email ?? "",
            full_name: m.full_name || m.name,
            avatar_url: m.avatar_url,
          }))
        );
      } catch (err) {
        console.error("Board tracking analytics fetch error:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchData();
    return () => {
      cancelled = true;
    };
  }, [projectId, boardId]);

  return useMemo(() => {
    if (loading || videos.length === 0) {
      return {
        totalActive: 0,
        completedThisPeriod: 0,
        avgCompletionDays: 0,
        overdueCount: 0,
        stageDistribution: [],
        throughputData: [],
        teamPerformance: [],
        bottleneckData: [],
        recentActivity: [],
        loading,
      };
    }

    const now = new Date();
    const periodStart = getPeriodStart(timePeriod);

    // Active videos: not archived and not completed
    const active = videos.filter((v) => !v.is_archived && !v.completed_at);
    const totalActive = active.length;

    // Completed in period
    const completedInPeriod = videos.filter(
      (v) =>
        v.completed_at &&
        new Date(v.completed_at) >= periodStart &&
        new Date(v.completed_at) <= now
    );
    const completedThisPeriod = completedInPeriod.length;

    // Average completion days
    let avgCompletionDays = 0;
    if (completedInPeriod.length > 0) {
      const totalDays = completedInPeriod.reduce((sum, v) => {
        const created = new Date(v.created_at).getTime();
        const completed = new Date(v.completed_at!).getTime();
        return sum + (completed - created) / (1000 * 60 * 60 * 24);
      }, 0);
      avgCompletionDays = Math.round(totalDays / completedInPeriod.length);
    }

    // Overdue count
    const overdueCount = active.filter(
      (v) => v.due_date && new Date(v.due_date) < now
    ).length;

    // Stage distribution
    const stageMap = new Map(stages.map((s) => [s.name, s]));
    const stageCounts = new Map<string, number>();
    for (const v of active) {
      if (v.status) {
        stageCounts.set(v.status, (stageCounts.get(v.status) || 0) + 1);
      }
    }
    const stageDistribution: StageDistributionItem[] = stages
      .filter((s) => stageCounts.has(s.name))
      .map((s) => ({
        name: s.name,
        color: s.color,
        count: stageCounts.get(s.name) || 0,
      }));

    // Throughput data - bucket completed videos by week or month
    const config = TIME_PERIOD_CONFIG[timePeriod];
    const usWeeks = (config?.days || 30) <= 90;
    const throughputMap = new Map<string, number>();

    // All completed videos (not just in period) for throughput chart
    const allCompleted = videos.filter((v) => v.completed_at);

    for (const v of allCompleted) {
      const date = new Date(v.completed_at!);
      if (date < periodStart) continue;

      let key: string;
      if (usWeeks) {
        // Week bucket: use Monday of the week
        const d = new Date(date);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        d.setDate(diff);
        key = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      } else {
        key = date.toLocaleDateString("en-US", {
          month: "short",
          year: "2-digit",
        });
      }
      throughputMap.set(key, (throughputMap.get(key) || 0) + 1);
    }

    // Fill in empty buckets
    const throughputData: ThroughputItem[] = [];
    const cursor = new Date(periodStart);
    while (cursor <= now) {
      let key: string;
      if (usWeeks) {
        const d = new Date(cursor);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        d.setDate(diff);
        key = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      } else {
        key = cursor.toLocaleDateString("en-US", {
          month: "short",
          year: "2-digit",
        });
      }
      if (
        throughputData.length === 0 ||
        throughputData[throughputData.length - 1].label !== key
      ) {
        throughputData.push({
          label: key,
          completed: throughputMap.get(key) || 0,
        });
      }
      cursor.setDate(cursor.getDate() + (usWeeks ? 7 : 30));
    }

    // Team performance
    // Build member lookup from team API + assignee user data from videos
    const memberMap = new Map(team.map((m) => [m.user_id, m]));
    // Also extract user details from video assignees (more reliable since team API may be incomplete)
    for (const v of videos) {
      const assignees = (v as any).assignees || [];
      for (const a of assignees) {
        if (a.user_id && a.user && !memberMap.has(a.user_id)) {
          memberMap.set(a.user_id, {
            user_id: a.user_id,
            email: a.user.email || "",
            full_name: a.user.full_name,
            avatar_url: a.user.avatar_url,
          });
        }
      }
    }

    const teamStats = new Map<
      string,
      { assigned: number; completed: number; totalDays: number; overdue: number }
    >();

    for (const v of videos) {
      const assignees = (v as any).assignees || [];
      if (assignees.length === 0) continue;

      // Deduplicate assignee user_ids per video
      const seen = new Set<string>();
      for (const a of assignees) {
        const userId = a.user_id;
        if (!userId || seen.has(userId)) continue;
        seen.add(userId);

        if (!teamStats.has(userId)) {
          teamStats.set(userId, {
            assigned: 0,
            completed: 0,
            totalDays: 0,
            overdue: 0,
          });
        }
        const stats = teamStats.get(userId)!;
        stats.assigned++;

        if (v.completed_at) {
          stats.completed++;
          const days =
            (new Date(v.completed_at).getTime() -
              new Date(v.created_at).getTime()) /
            (1000 * 60 * 60 * 24);
          stats.totalDays += days;
        }

        if (v.due_date && new Date(v.due_date) < now && !v.completed_at && !v.is_archived) {
          stats.overdue++;
        }
      }
    }

    const teamPerformance: TeamMemberPerformance[] = Array.from(
      teamStats.entries()
    )
      .map(([userId, stats]) => {
        const member = memberMap.get(userId);
        return {
          userId,
          name: member?.full_name || member?.email || "Unknown",
          avatarUrl: member?.avatar_url,
          assigned: stats.assigned,
          completed: stats.completed,
          avgDays:
            stats.completed > 0
              ? Math.round(stats.totalDays / stats.completed)
              : 0,
          overdue: stats.overdue,
        };
      })
      .sort((a, b) => b.assigned - a.assigned);

    // Bottleneck analysis: average age of active videos per stage
    // Shows which stages accumulate the oldest/most stale items
    const bottleneckMap = new Map<string, { totalDays: number; count: number }>();
    for (const v of active) {
      if (!v.status) continue;
      if (!bottleneckMap.has(v.status)) {
        bottleneckMap.set(v.status, { totalDays: 0, count: 0 });
      }
      const entry = bottleneckMap.get(v.status)!;
      const ageDays = (now.getTime() - new Date(v.created_at).getTime()) / (1000 * 60 * 60 * 24);
      entry.totalDays += ageDays;
      entry.count++;
    }

    const bottleneckData: BottleneckItem[] = stages
      .map((s) => {
        const entry = bottleneckMap.get(s.name);
        return {
          name: s.name,
          color: s.color,
          avgDays: entry && entry.count > 0
            ? Math.round((entry.totalDays / entry.count) * 10) / 10
            : 0,
        };
      })
      .filter((b) => b.avgDays > 0);

    // Recent activity
    const events: ActivityItem[] = [];
    for (const v of videos) {
      if (v.completed_at) {
        events.push({
          id: `${v.id}-completed`,
          videoId: v.id,
          title: v.title,
          type: "completed",
          date: v.completed_at,
        });
      }
      events.push({
        id: `${v.id}-created`,
        videoId: v.id,
        title: v.title,
        type: "created",
        date: v.created_at,
      });
    }
    events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const recentActivity = events.slice(0, 15);

    return {
      totalActive,
      completedThisPeriod,
      avgCompletionDays,
      overdueCount,
      stageDistribution,
      throughputData,
      teamPerformance,
      bottleneckData,
      recentActivity,
      loading,
    };
  }, [videos, stages, team, timePeriod, loading]);
}
