"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { KanbanStage } from "@/lib/types/video.types";

export interface KanbanVideo {
  id: string;
  title: string;
  description?: string;
  status: string;
  kanban_stage_id?: string | null;
  is_completed?: boolean;
  is_archived?: boolean;
  completed_at?: string;
  template?: { id: string; name: string; color: string };
  script?: { id: string; title: string };
  checklist_stats: { total: number; completed: number };
  financial_summary: { income: number; expenses: number; net: number };
  order_index?: number;
  attachments?: Array<{
    id: string;
    file_url: string;
    is_cover?: boolean;
    name?: string;
    file_type?: string;
  }>;
  /** Set when `attachments` is omitted; use for instant board card badge without loading full list */
  attachment_count?: number;
  assignees?: Array<{
    id: string;
    user_id?: string;
    user?: { id: string; email: string; full_name?: string; avatar_url?: string };
  }>;
  labels?: Array<{ id: string; label?: { id: string; name: string; color: string } }>;
  due_date?: string;
  comment_count?: number;
  /** Optional card icon; board cards can read `emoji` or `card_emoji` for the cover strip */
  custom_fields?: Record<string, unknown>;
}

export interface KanbanData {
  stages: KanbanStage[];
  videos: KanbanVideo[];
  archivedVideos: KanbanVideo[];
}

export const KANBAN_QUERY_KEY = "kanban";

/** Payload from POST …/attachments/from-drive (used to patch board cache before refetch). */
export type KanbanAttachmentCreatedPayload = {
  id: string;
  name?: string;
  file_url?: string | null;
  file_type?: string | null;
  is_cover?: boolean;
};

/** Merge a new attachment into every kanban query for this project (board + project-wide keys). */
export function patchKanbanAfterAttachmentCreated(
  queryClient: QueryClient,
  projectId: string,
  videoId: string,
  attachment: KanbanAttachmentCreatedPayload,
) {
  queryClient.setQueriesData<KanbanData>(
    { queryKey: [KANBAN_QUERY_KEY, projectId] },
    (old) => {
      if (!old) return old;
      const apply = (list: KanbanVideo[]) =>
        list.map((v) => {
          if (v.id !== videoId) return v;
          const prev = v.attachments ?? [];
          if (prev.some((a) => a.id === attachment.id)) return v;
          const fileUrl = attachment.file_url ?? "";
          const nextAtt = [
            ...prev,
            {
              id: attachment.id,
              file_url: fileUrl,
              name: attachment.name,
              file_type: attachment.file_type ?? undefined,
              is_cover: attachment.is_cover ?? false,
            },
          ];
          const prevCount =
            typeof v.attachment_count === "number"
              ? v.attachment_count
              : prev.length;
          return {
            ...v,
            attachments: nextAtt,
            attachment_count: prevCount + 1,
          };
        });
      return {
        ...old,
        videos: apply(old.videos || []),
        archivedVideos: apply(old.archivedVideos || []),
      };
    },
  );
}

/** Remove a video from all kanban caches for a project (board-scoped and project-wide keys). */
export function removeKanbanVideoFromCache(
  queryClient: QueryClient,
  projectId: string,
  videoId: string,
) {
  queryClient.setQueriesData<KanbanData>(
    { queryKey: [KANBAN_QUERY_KEY, projectId] },
    (old) => {
      if (!old) return old;
      return {
        ...old,
        videos: (old.videos || []).filter((v) => v.id !== videoId),
        archivedVideos: (old.archivedVideos || []).filter((v) => v.id !== videoId),
      };
    },
  );
}

/** Avoid stale board data after mutations: Nest sets Cache-Control on GET /kanban (max-age=10). */
const KANBAN_FETCH_INIT: RequestInit = { cache: "no-store" };

async function fetchKanbanData(
  projectId: string,
  boardId?: string
): Promise<KanbanData> {
  const timingEnabled =
    process.env.NODE_ENV === "development" &&
    typeof performance !== "undefined" &&
    typeof performance.now === "function";

  let stages: KanbanStage[] = [];
  let allVideos: KanbanVideo[] = [];

  if (boardId) {
    // Try combined endpoint first; fall back to separate endpoints if not available
    const start = timingEnabled ? performance.now() : Date.now();
    const res = await apiFetch(
      `/api/projects/${projectId}/boards/${boardId}/kanban`,
      KANBAN_FETCH_INIT
    );
    if (timingEnabled) {
      // eslint-disable-next-line no-console
      console.log("[Perf] Kanban fetch (single /kanban):", {
        totalMs: Math.round(performance.now() - start),
      });
    }
    if (res.ok) {
      const data = await res.json();
      stages = data.stages || [];
      allVideos = data.videos || [];
    } else {
      // Combined endpoint not available — use separate endpoints
      const [stagesRes, videosRes] = await Promise.all([
        apiFetch(
          `/api/projects/${projectId}/stages?board_id=${boardId}`,
          KANBAN_FETCH_INIT
        ),
        apiFetch(
          `/api/projects/${projectId}/videos?limit=500&board_id=${boardId}`,
          KANBAN_FETCH_INIT
        ),
      ]);
      if (stagesRes.ok) {
        const data = await stagesRes.json();
        stages = data.stages || [];
      }
      if (videosRes.ok) {
        const data = await videosRes.json();
        allVideos = data.videos || [];
      }
    }
  } else {
    const stagesUrl = `/api/projects/${projectId}/stages`;
    const videosUrl = `/api/projects/${projectId}/videos?limit=500`;
    let stagesDurationMs: number | null = null;
    let videosDurationMs: number | null = null;

    const stagesPromise = (async () => {
      const t = timingEnabled ? performance.now() : Date.now();
      const r = await apiFetch(stagesUrl, KANBAN_FETCH_INIT);
      if (timingEnabled) stagesDurationMs = performance.now() - t;
      return r;
    })();
    const videosPromise = (async () => {
      const t = timingEnabled ? performance.now() : Date.now();
      const r = await apiFetch(videosUrl, KANBAN_FETCH_INIT);
      if (timingEnabled) videosDurationMs = performance.now() - t;
      return r;
    })();

    const [stagesRes, videosRes] = await Promise.all([stagesPromise, videosPromise]);

    if (timingEnabled && stagesDurationMs != null && videosDurationMs != null) {
      // eslint-disable-next-line no-console
      console.log("[Perf] Kanban fetch (stages/videos):", {
        stagesMs: Math.round(stagesDurationMs),
        videosMs: Math.round(videosDurationMs),
      });
    }

    if (stagesRes.ok) {
      const data = await stagesRes.json();
      stages = data.stages || [];
    }
    if (videosRes.ok) {
      const data = await videosRes.json();
      allVideos = data.videos || [];
    }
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
  return useCallback(
    (projectId: string, boardId?: string) => {
      const queryKey = boardId
        ? [KANBAN_QUERY_KEY, projectId, boardId]
        : [KANBAN_QUERY_KEY, projectId];
      // Refetch immediately so the board updates after create/move (invalidate alone can lag;
      // GET /kanban also had Cache-Control caching in the browser before KANBAN_FETCH_INIT).
      return queryClient.refetchQueries({ queryKey });
    },
    [queryClient],
  );
}
