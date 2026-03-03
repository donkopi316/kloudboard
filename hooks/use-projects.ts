"use client";

import { useQuery } from "@tanstack/react-query";
import { tokenCall } from "@/lib/axios";

export interface Project {
  id: string;
  name?: string;
  user_id?: string;
  [key: string]: unknown;
}

async function fetchProjects(): Promise<Project[]> {
  const { data: projectsResponse } = await tokenCall.get("/projects");
  const projectsData =
    projectsResponse?.data?.projects || projectsResponse?.projects || [];
  return projectsData as Project[];
}

/**
 * @param initialData - Optional server-fetched projects to avoid client waterfall; used as initialData for the query.
 */
export function useProjectsQuery(
  userId?: string | null,
  initialData?: Project[] | null
) {
  return useQuery({
    queryKey: ["projects", userId ?? "anonymous"],
    queryFn: fetchProjects,
    enabled: Boolean(userId),
    initialData: initialData ?? undefined,
    initialDataUpdatedAt: initialData?.length ? 0 : undefined,
  });
}

