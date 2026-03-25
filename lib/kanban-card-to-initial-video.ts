import type { KanbanVideo } from "@/hooks/use-kanban-data";
import type { VideoWithDetails } from "@/lib/types/video.types";

/**
 * Maps a card from the kanban list into the shape VideoDetailModal expects for instant prefill.
 */
export function kanbanCardToInitialVideo(
  v: KanbanVideo,
  projectId: string,
  boardId?: string | null
): Partial<VideoWithDetails> {
  const stubTime = new Date().toISOString();
  const attachments = v.attachments?.map((a) => ({
    id: a.id,
    video_id: v.id,
    uploaded_by: "",
    name: (a as { name?: string }).name || "File",
    file_url: a.file_url,
    file_type: (a as { file_type?: string }).file_type,
    file_size: (a as { file_size?: number }).file_size,
    is_cover: Boolean(a.is_cover),
    created_at: stubTime,
  }));

  return {
    id: v.id,
    project_id: projectId,
    board_id: boardId ?? undefined,
    title: v.title,
    description: v.description,
    status: v.status,
    kanban_stage_id: v.kanban_stage_id,
    due_date: v.due_date,
    template: v.template as VideoWithDetails["template"],
    script: v.script,
    labels: v.labels as VideoWithDetails["labels"],
    assignees: v.assignees as VideoWithDetails["assignees"],
    attachments,
    comment_count: v.comment_count,
    custom_fields: {},
    is_archived: Boolean(v.is_archived),
    completed_at: v.completed_at,
    order_index: v.order_index ?? 0,
    created_at: stubTime,
    updated_at: stubTime,
  };
}
