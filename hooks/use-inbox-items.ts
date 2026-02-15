"use client";

import { useEffect, useState, useMemo } from "react";
import { apiFetch } from "@/lib/api-client";

export interface InboxItem {
  id: string;
  type: "overdue" | "due_soon" | "incomplete_checklist" | "needs_review" | "new_comment" | "deadline_reminder";
  title: string;
  subtitle: string;
  videoId: string;
  priority: number;
}

interface KanbanVideo {
  id: string;
  title: string;
  status?: string;
  due_date?: string;
  checklist_stats?: { total: number; completed: number };
}

function getInboxItemsFromVideos(videos: KanbanVideo[]): InboxItem[] {
  const items: InboxItem[] = [];
  const now = new Date();
  const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

  videos.forEach((video) => {
    if (video.due_date) {
      const dueDate = new Date(video.due_date);
      if (dueDate < now) {
        items.push({
          id: `overdue-${video.id}`,
          type: "overdue",
          title: video.title,
          subtitle: `Overdue by ${Math.ceil((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24))} days`,
          videoId: video.id,
          priority: 1,
        });
      } else if (dueDate <= threeDaysFromNow) {
        items.push({
          id: `due-soon-${video.id}`,
          type: "due_soon",
          title: video.title,
          subtitle: `Due ${dueDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}`,
          videoId: video.id,
          priority: 2,
        });
      }
    }
    if (video.checklist_stats && video.checklist_stats.total > 0) {
      const incomplete = video.checklist_stats.total - video.checklist_stats.completed;
      if (incomplete > 0) {
        items.push({
          id: `checklist-${video.id}`,
          type: "incomplete_checklist",
          title: video.title,
          subtitle: `${incomplete} of ${video.checklist_stats.total} tasks remaining`,
          videoId: video.id,
          priority: 3,
        });
      }
    }
    if (video.status?.toLowerCase().includes("review")) {
      items.push({
        id: `review-${video.id}`,
        type: "needs_review",
        title: video.title,
        subtitle: "Waiting for review",
        videoId: video.id,
        priority: 4,
      });
    }
  });
  return items.sort((a, b) => a.priority - b.priority);
}

export function useInboxItems(
  projectId: string | null,
  userId: string | undefined,
  refreshTrigger?: number
) {
  const [videos, setVideos] = useState<KanbanVideo[]>([]);
  const [deadlineReminders, setDeadlineReminders] = useState<
    Array<{ id: string; title: string; message: string; metadata?: { video_id?: string } }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectId && !userId) {
      setVideos([]);
      setDeadlineReminders([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [videosRes, notifRes] = await Promise.all([
          projectId ? apiFetch(`/api/projects/${projectId}/videos`) : Promise.resolve(null),
          userId ? apiFetch("/api/notifications") : Promise.resolve(null),
        ]);

        if (cancelled) return;

        if (videosRes?.ok) {
          const data = (await videosRes.json()) as { videos?: KanbanVideo[] };
          const all = (data.videos || []) as KanbanVideo[];
          setVideos(all.filter((v) => !(v as { is_archived?: boolean }).is_archived && !(v as { is_completed?: boolean }).is_completed));
        } else {
          setVideos([]);
        }

        if (notifRes?.ok) {
          const data = (await notifRes.json()) as { notifications?: Array<{ id: string; type: string; title: string; message: string; metadata?: { video_id?: string } }> };
          const list = data?.notifications ?? [];
          setDeadlineReminders(list.filter((n) => n.type === "deadline_reminder"));
        } else {
          setDeadlineReminders([]);
        }
      } catch {
        if (!cancelled) {
          setVideos([]);
          setDeadlineReminders([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, userId, refreshTrigger]);

  const inboxItems = useMemo(() => {
    const fromVideos = getInboxItemsFromVideos(videos);
    const fromNotifs: InboxItem[] = deadlineReminders
      .map((n) => ({
        id: `notif-${n.id}`,
        type: "deadline_reminder" as const,
        title: n.title,
        subtitle: n.message,
        videoId: n.metadata?.video_id ?? "",
        priority: 2,
      }))
      .filter((item) => item.videoId);
    return [...fromVideos, ...fromNotifs].sort((a, b) => a.priority - b.priority);
  }, [videos, deadlineReminders]);

  return { inboxItems, loading };
}
