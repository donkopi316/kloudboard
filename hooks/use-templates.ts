"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiFetch } from "@/lib/api-client";

const TEMPLATES_KEY = "templates";

async function fetchTemplates(projectId: string): Promise<any[]> {
  const res = await apiFetch(`/api/projects/${projectId}/templates`, {
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch templates (status ${res.status})`);
  }
  const data = await res.json();
  return data.templates || [];
}

export function useTemplates(projectId: string | undefined | null) {
  return useQuery({
    queryKey: [TEMPLATES_KEY, projectId],
    queryFn: () => fetchTemplates(projectId!),
    enabled: Boolean(projectId),
  });
}

export function useInvalidateTemplates() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId?: string) => {
      const queryKey = projectId
        ? [TEMPLATES_KEY, projectId]
        : [TEMPLATES_KEY];
      return queryClient.invalidateQueries({ queryKey });
    },
    [queryClient],
  );
}
