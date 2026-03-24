import { useState, useCallback } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { tokenCall } from "@/lib/axios";
import { OWNER_CHECKLIST_ITEMS, INVITED_CHECKLIST_ITEMS } from "./config";
import type { ChecklistItem } from "./types";

const DISMISSED_KEY = "onboarding_checklist_dismissed";

async function fetchChecklist(projectId?: string): Promise<string[]> {
  try {
    const { data } = await tokenCall.get<{
      completed_items?: string[];
      data?: { completed_items?: string[] };
    }>("/users/onboarding-checklist", {
      params: projectId ? { projectId } : undefined,
    });
    const completed =
      data?.completed_items ?? data?.data?.completed_items;
    return Array.isArray(completed) ? completed : [];
  } catch {
    return [];
  }
}

/** Invalidate after saving timezone/availability via profile onboarding (any project id). */
export function invalidateOnboardingChecklist(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: ["onboardingChecklist"] });
}

export function useOnboardingChecklistQuery(projectId?: string) {
  return useQuery<string[]>({
    queryKey: ["onboardingChecklist", projectId ?? "none"],
    queryFn: () => fetchChecklist(projectId),
    staleTime: 5 * 60 * 1000,
  });
}

export function useOnboardingChecklist(isOwner: boolean, projectId?: string) {
  const { data: completedFromServer } = useOnboardingChecklistQuery(projectId);
  const completedIds =
    completedFromServer && completedFromServer.length > 0
      ? completedFromServer
      : ["account_created", "profile_setup"];
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(DISMISSED_KEY) === "true";
  });

  const templateItems = isOwner ? OWNER_CHECKLIST_ITEMS : INVITED_CHECKLIST_ITEMS;

  const items: ChecklistItem[] = templateItems.map((item) => ({
    id: item.id,
    label: item.label,
    completed: completedIds.includes(item.id),
    href: "href" in item ? item.href : undefined,
  }));

  const completedCount = items.filter((i) => i.completed).length;
  const progress = Math.round((completedCount / items.length) * 100);
  const allComplete = completedCount === items.length;

  const dismiss = useCallback(() => {
    setDismissed(true);
    localStorage.setItem(DISMISSED_KEY, "true");
  }, []);

  return {
    items,
    completedCount,
    totalCount: items.length,
    progress,
    allComplete,
    dismissed,
    dismiss,
  };
}
