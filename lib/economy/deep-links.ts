/**
 * Query params for /economy deep links (notifications, emails, in-app routing).
 * Keep in sync with backend `economy-deep-link.util.ts`.
 */
export const ECONOMY_DEEP_LINK = {
  PROJECT_ID: "projectId",
  PAYOUT_LINE_ID: "payoutLineId",
} as const;

export function buildEconomySearchParams(projectId: string, payoutLineId?: string): string {
  const q = new URLSearchParams();
  q.set(ECONOMY_DEEP_LINK.PROJECT_ID, projectId);
  if (payoutLineId?.trim()) {
    q.set(ECONOMY_DEEP_LINK.PAYOUT_LINE_ID, payoutLineId.trim());
  }
  return q.toString();
}

/** Path + query for client navigation and notification `link` field (path-only). */
export function buildEconomyPath(projectId: string, payoutLineId?: string): string {
  const qs = buildEconomySearchParams(projectId, payoutLineId);
  return `/economy?${qs}`;
}
