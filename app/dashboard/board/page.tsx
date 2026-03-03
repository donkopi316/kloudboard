import { cookies } from "next/headers";
import BoardPageClient from "./BoardPageClient";
import { getKanbanDataServer } from "@/lib/kanban-server";

export default async function BoardPage() {
  const cookieStore = await cookies();
  const projectId = cookieStore.get("selectedProjectId")?.value ?? null;

  let initialStages: any[] | null = null;
  let initialVideos: any[] | null = null;

  if (projectId) {
    try {
      const data = await getKanbanDataServer(projectId);
      initialStages = data.stages;
      initialVideos = data.videos;
    } catch {
      // Fall back to client-side fetching if server fetch fails.
    }
  }

  return (
    <BoardPageClient
      initialStages={initialStages ?? undefined}
      initialVideos={initialVideos ?? undefined}
    />
  );
}

