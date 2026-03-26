import type { BoardTemplateCard } from "@/lib/types/board-template.types";

/** Snapshot cards from the API may use `status` (video row) instead of `stage_name`. */
export function getTemplateCardStageName(
  card: BoardTemplateCard & { status?: string },
): string {
  const raw = card.stage_name ?? card.status;
  return typeof raw === "string" ? raw.trim() : "";
}
