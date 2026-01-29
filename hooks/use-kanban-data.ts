"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { KanbanStage } from "@/lib/types/video.types";

export interface KanbanVideo {
  id: string;
  title: string;
  description?: string;
  status: string;
  is_completed?: boolean;
  is_archived?: boolean;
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

async function fetchKanbanData(projectId: string): Promise<KanbanData> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000/api";

  const [stagesRes, videosRes] = await Promise.all([
    fetch(`${baseUrl}/projects/${projectId}/stages`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
      },
    }),
    fetch(`${baseUrl}/projects/${projectId}/videos`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
      },
    }),
  ]);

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

  const activeVideos = allVideos.filter(
    (v: KanbanVideo) => !v.is_archived && !v.is_completed
  );
  const archivedVideos = allVideos.filter(
    (v: KanbanVideo) => v.is_archived || v.is_completed
  );

  return { stages, videos: activeVideos, archivedVideos };
}

export function useKanbanData(projectId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [KANBAN_QUERY_KEY, projectId],
    queryFn: () => fetchKanbanData(projectId),
    enabled: Boolean(projectId) && (options?.enabled !== false),
    staleTime: 30 * 1000, // 30 seconds
  });
}

export function useInvalidateKanban() {
  const queryClient = useQueryClient();
  return (projectId: string) =>
    queryClient.invalidateQueries({ queryKey: [KANBAN_QUERY_KEY, projectId] });
}
