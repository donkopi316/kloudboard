"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { KanbanStage } from "@/lib/types/video.types";

export interface KanbanVideo {
  id: string;
  title: string;
  description?: string;
  status: string;
  is_completed?: boolean;
  is_archived?: boolean;
  completed_at?: string;
  template?: { id: string; name: string; color: string };
  script?: { id: string; title: string };
  checklist_stats: { total: number; completed: number };
  financial_summary: { income: number; expenses: number; net: number };
  order_index?: number;
  attachments?: Array<{ id: string; file_url: string; is_cover?: boolean }>;
  assignees?: Array<{
    id: string;
    user_id?: string;
    user?: { id: string; email: string; full_name?: string; avatar_url?: string };
  }>;
  labels?: Array<{ id: string; label?: { id: string; name: string; color: string } }>;
  due_date?: string;
  comment_count?: number;
}

export interface KanbanData {
  stages: KanbanStage[];
  videos: KanbanVideo[];
  archivedVideos: KanbanVideo[];
}

export const KANBAN_QUERY_KEY = "kanban";

async function fetchKanbanData(
  projectId: string,
  boardId?: string
): Promise<KanbanData> {
  const stagesUrl = boardId
    ? `/api/projects/${projectId}/stages?board_id=${boardId}`
    : `/api/projects/${projectId}/stages`;

  const timingEnabled =
    process.env.NODE_ENV === "development" &&
    typeof performance !== "undefined" &&
    typeof performance.now === "function";

  let stagesDurationMs: number | null = null;
  let videosDurationMs: number | null = null;

  const stagesPromise = (async () => {
    const start = timingEnabled ? performance.now() : Date.now();
    const res = await apiFetch(stagesUrl);
    if (timingEnabled) stagesDurationMs = performance.now() - start;
    return res;
  })();

  const videosPromise = (async () => {
    const videosUrl = boardId
      ? `/api/projects/${projectId}/videos?limit=500&board_id=${boardId}`
      : `/api/projects/${projectId}/videos?limit=500`;
    const start = timingEnabled ? performance.now() : Date.now();
    const res = await apiFetch(videosUrl);
    if (timingEnabled) videosDurationMs = performance.now() - start;
    return res;
  })();

  const [stagesRes, videosRes] = await Promise.all([stagesPromise, videosPromise]);

  if (timingEnabled && stagesDurationMs != null && videosDurationMs != null) {
    // eslint-disable-next-line no-console
    console.log("[Perf] Kanban fetch (stages/videos):", {
      stagesMs: Math.round(stagesDurationMs),
      videosMs: Math.round(videosDurationMs),
    });
  }

  let stages: KanbanStage[] = [];
  if (stagesRes.status === 404) {
    stages = [];
  } else if (stagesRes.ok) {
    const data = await stagesRes.json();
    stages = data.stages || [];
  }

  let allVideos: KanbanVideo[] = [];
  if (videosRes.status === 404) {
    allVideos = [];
  } else if (videosRes.ok) {
    const data = await videosRes.json();
    allVideos = data.videos || [];
  }

  // Normalize completion/archived status so that cards with status "Completed"
  // always appear in the Completed column even if older rows are missing flags.
  const isCompletedOrArchived = (v: KanbanVideo): boolean => {
    const completedFlag =
      v.is_completed ||
      !!v.completed_at ||
      (typeof v.status === "string" &&
        v.status.toLowerCase() === "completed");
    const archivedFlag = v.is_archived;
    return Boolean(archivedFlag || completedFlag);
  };

  const activeVideos = allVideos.filter((v: KanbanVideo) => !isCompletedOrArchived(v));
  const archivedVideos = allVideos.filter((v: KanbanVideo) => isCompletedOrArchived(v));

  return { stages, videos: activeVideos, archivedVideos };
}

export function useKanbanData(
  projectId: string,
  options?: { enabled?: boolean; boardId?: string }
) {
  const { enabled, boardId } = options ?? {};

  return useQuery({
    queryKey: boardId
      ? [KANBAN_QUERY_KEY, projectId, boardId]
      : [KANBAN_QUERY_KEY, projectId],
    queryFn: () => fetchKanbanData(projectId, boardId),
    enabled: Boolean(projectId) && (enabled !== false),
    staleTime: 30 * 1000, // 30 seconds
  });
}

export function useInvalidateKanban() {
  const queryClient = useQueryClient();
  return (projectId: string) =>
    queryClient.invalidateQueries({ queryKey: [KANBAN_QUERY_KEY, projectId] });
}
