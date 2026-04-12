"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { createClient } from "@/lib/supabase/client";

const PROJECT_DETAILS_KEY = "projectDetails";

async function fetchProjectDetails(projectId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .single();
  if (error) throw error;
  return data;
}

export function useProjectDetails(projectId: string | undefined | null) {
  return useQuery({
    queryKey: [PROJECT_DETAILS_KEY, projectId],
    queryFn: () => fetchProjectDetails(projectId!),
    enabled: Boolean(projectId),
  });
}

export function useInvalidateProjectDetails() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId?: string) => {
      const queryKey = projectId
        ? [PROJECT_DETAILS_KEY, projectId]
        : [PROJECT_DETAILS_KEY];
      return queryClient.invalidateQueries({ queryKey });
    },
    [queryClient],
  );
}
