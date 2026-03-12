"use client";

import { useEffect, useState, useMemo } from "react";
import { apiFetch } from "@/lib/api-client";
import { useStorageQuota } from "@/hooks/use-storage-quota";
import { WorkspaceUsagePopover, type WorkspaceUsage } from "@/components/dashboard/workspace-usage-popover";

export function WorkspaceUsageButton() {
  const [projectId, setProjectId] = useState<string | null>(null);

  // Read project ID from localStorage + listen for changes
  useEffect(() => {
    const read = () => setProjectId(localStorage.getItem("selectedProjectId"));
    read();

    const handleChange = () => read();
    window.addEventListener("projectChanged", handleChange);
    window.addEventListener("storage", handleChange);
    return () => {
      window.removeEventListener("projectChanged", handleChange);
      window.removeEventListener("storage", handleChange);
    };
  }, []);

  const { quota: storageQuota } = useStorageQuota(projectId);

  const [seatCount, setSeatCount] = useState(0);
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    apiFetch(`/api/projects/${projectId}/team`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { members: [] }))
      .then((data) => {
        if (cancelled) return;
        const members = data?.data?.members ?? data?.members ?? [];
        const nonGuestMembers = Array.isArray(members)
          ? members.filter((m: { role_tier?: string }) => m.role_tier !== "guest")
          : members;
        setSeatCount(nonGuestMembers.length);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [projectId]);

  const usage: WorkspaceUsage = useMemo(() => {
    // TODO: read from Stripe subscription
    const plan = "free" as WorkspaceUsage["plan"];
    const isPro = plan === "pro" || plan === "enterprise";
    const seatLimit = isPro ? Infinity : 5;
    const aiTokenLimit = isPro ? 10_000 : 1_000;

    const extraPacks = storageQuota?.extraPacks ?? 0;
    let activeStorageAddon = null;
    if (extraPacks > 0) {
      const tbCount = extraPacks;
      activeStorageAddon = {
        tier: `${tbCount}tb`,
        label: `${tbCount} TB`,
        pricePerMonth: `$${tbCount * 10}/mo`,
      };
    }

    return {
      plan,
      seats: { used: seatCount, limit: seatLimit },
      storage: {
        usedBytes: storageQuota?.used ?? 0,
        limitBytes: storageQuota?.limit ?? 0,
      },
      aiTokens: { used: 0, limit: aiTokenLimit },
      activeStorageAddon,
    };
  }, [seatCount, storageQuota]);

  return <WorkspaceUsagePopover usage={usage} />;
}
