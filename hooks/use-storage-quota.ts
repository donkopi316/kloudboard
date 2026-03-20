import { useState, useEffect, useCallback } from "react";
import {
  StorageQuota,
  TeamCounts,
  getStorageWarningLevel,
} from "@/lib/storage";
import { apiFetch } from "@/lib/api-client";

const DEFAULT_QUOTA: StorageQuota = {
  limit: 10 * 1024 * 1024 * 1024,
  used: 0,
  remaining: 10 * 1024 * 1024 * 1024,
  percentUsed: 0,
  isBlocked: false,
  breakdown: { fromOwner: 10 * 1024 * 1024 * 1024, fromMembers: 0, fromExtraPacks: 0 },
  extraPacks: 0,
};

const DEFAULT_TEAM_COUNTS: TeamCounts = { owners: 1, members: 0, guests: 0 };

interface UseStorageQuotaResult {
  quota: StorageQuota | null;
  teamCounts: TeamCounts | null;
  loading: boolean;
  error: string | null;
  warningLevel: "ok" | "warning" | "critical" | "blocked";
  refresh: () => Promise<void>;
  canUpload: (fileSizeBytes: number) => boolean;
}

export function useStorageQuota(
  projectId: string | null
): UseStorageQuotaResult {
  const [quota, setQuota] = useState<StorageQuota | null>(null);
  const [teamCounts, setTeamCounts] = useState<TeamCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchQuota = useCallback(async () => {
    if (!projectId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await apiFetch(`/api/projects/${projectId}/storage`);

      if (!response.ok) {
        if (response.status === 404) {
          setQuota(DEFAULT_QUOTA);
          setTeamCounts(DEFAULT_TEAM_COUNTS);
          setLoading(false);
          return;
        }
        throw new Error("Failed to fetch storage quota");
      }

      const data = await response.json();
      setQuota(data.quota);
      setTeamCounts(data.teamCounts);
    } catch (err) {
      setQuota(DEFAULT_QUOTA);
      setTeamCounts(DEFAULT_TEAM_COUNTS);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchQuota();
  }, [fetchQuota]);

  const warningLevel = quota ? getStorageWarningLevel(quota.percentUsed) : "ok";

  const canUpload = useCallback(
    (fileSizeBytes: number): boolean => {
      if (!quota) return true;
      return quota.used + fileSizeBytes <= quota.limit;
    },
    [quota]
  );

  return {
    quota,
    teamCounts,
    loading,
    error,
    warningLevel,
    refresh: fetchQuota,
    canUpload,
  };
}
