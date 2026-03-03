import { requireServerAuthUser } from "@/lib/auth-server";
import { getBackendUrl } from "@/lib/api-client";
import type { KanbanData } from "@/hooks/use-kanban-data";

/**
 * Server-side helper to fetch kanban stages and videos for a project.
 * This can be used from server components to SSR initial board data.
 */
export async function getKanbanDataServer(
  projectId: string,
): Promise<KanbanData> {
  const { accessToken } = await requireServerAuthUser();
  const base = getBackendUrl();

  const [stagesRes, videosRes] = await Promise.all([
    fetch(`${base}/api/projects/${projectId}/stages`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    }),
    fetch(`${base}/api/projects/${projectId}/videos`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    }),
  ]);

  let stages: KanbanData["stages"] = [];
  if (stagesRes.status === 404) {
    stages = [];
  } else if (stagesRes.ok) {
    const data = await stagesRes.json();
    stages = data.stages || [];
  }

  let allVideos: KanbanData["videos"] = [];
  if (videosRes.status === 404) {
    allVideos = [];
  } else if (videosRes.ok) {
    const data = await videosRes.json();
    allVideos = data.videos || [];
  }

  const activeVideos = allVideos.filter(
    (v) => !v.is_archived && !v.is_completed,
  );
  const archivedVideos = allVideos.filter(
    (v) => v.is_archived || v.is_completed,
  );

  return { stages, videos: activeVideos, archivedVideos };
}

