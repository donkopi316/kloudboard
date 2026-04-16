"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";

export interface Project {
  id: string;
  name?: string;
  user_id?: string;
  logo_url?: string | null;
  plan?: "free" | "pro" | "enterprise";
  [key: string]: unknown;
}

async function fetchProjects(): Promise<Project[]> {
  const res = await apiFetch("/api/projects");
  if (!res.ok) {
    throw new Error(`Failed to fetch projects (status ${res.status})`);
  }
  const json = (await res.json()) as { projects?: Project[] } | Project[];
  const projectsData = Array.isArray(json)
    ? json
    : json?.projects ?? [];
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
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    initialData: initialData ?? undefined,
    initialDataUpdatedAt: initialData?.length ? Date.now() : undefined,
  });
}

