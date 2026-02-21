import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { OWNER_CHECKLIST_ITEMS, INVITED_CHECKLIST_ITEMS } from "./config";
import type { ChecklistItem } from "./types";

const DISMISSED_KEY = "onboarding_checklist_dismissed";

export function useOnboardingChecklist(isOwner: boolean, projectId?: string) {
  const [completedIds, setCompletedIds] = useState<string[]>([
    "account_created",
    "profile_setup",
  ]);
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(DISMISSED_KEY) === "true";
  });

  useEffect(() => {
    async function fetchChecklist() {
      try {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        const url = projectId
          ? `/api/users/onboarding-checklist?projectId=${encodeURIComponent(projectId)}`
          : "/api/users/onboarding-checklist";
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
        });
        if (!res.ok) return;
        const data = await res.json();
        const completed = data?.completed_items || data?.data?.completed_items;
        if (Array.isArray(completed)) {
          setCompletedIds(completed);
        }
      } catch {
        // Fall back to defaults
      }
    }

    fetchChecklist();
  }, [projectId]);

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
