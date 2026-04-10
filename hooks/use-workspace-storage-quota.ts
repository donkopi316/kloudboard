import { useMemo, useEffect, useState } from "react";
import { useStorageQuota } from "@/hooks/use-storage-quota";
import { useAccountBilling } from "@/hooks/use-account-billing";
import { apiFetch } from "@/lib/api-client";
import { calculateWorkspaceStorageLimitBytes, StorageQuota } from "@/lib/storage";
import { PLAN_LIMITS } from "@/lib/pricing";

/**
 * Wraps `useStorageQuota` and overrides `quota.limit` with the plan-aware
 * calculation used by the Workspace Usage dropdown. This is the single source
 * of truth for the storage cap shown across the app.
 */
export function useWorkspaceStorageQuota(projectId: string | null) {
  const base = useStorageQuota(projectId);
  const { data: accountBilling } = useAccountBilling();
  const isPro = accountBilling?.subscriptionData?.subscription_status === "active";

  const [seatCount, setSeatCount] = useState(1);
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    apiFetch(`/api/projects/${projectId}/team`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { members: [] }))
      .then((data) => {
        if (cancelled) return;
        const members = data?.data?.members ?? data?.members ?? [];
        const billableMembers = Array.isArray(members)
          ? members.filter((m: any) => m.role_tier !== "guest" && m.role !== "guest")
          : [];
        setSeatCount(Math.max(1, billableMembers.length));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const quota = useMemo<StorageQuota | null>(() => {
    if (!base.quota) return null;
    const limit = calculateWorkspaceStorageLimitBytes({
      isPro,
      seatCount,
      extraPacks: base.quota.extraPacks,
      freeStorageGB: PLAN_LIMITS.free.storageGB,
      proStorageGBPerSeat: PLAN_LIMITS.pro.storageGBPerSeat,
    });
    const used = base.quota.used;
    const remaining = Math.max(0, limit - used);
    const percentUsed = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
    return {
      ...base.quota,
      limit,
      remaining,
      percentUsed,
      isBlocked: used >= limit,
    };
  }, [base.quota, isPro, seatCount]);

  return { ...base, quota };
}
