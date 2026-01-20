import { useState, useEffect, useCallback } from "react";
import {
  StorageQuota,
  TeamCounts,
  getStorageWarningLevel,
} from "@/lib/storage";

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

      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(`${baseUrl}/projects/${projectId}/storage`, {
        credentials: "include",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        if (response.status === 404) {
          const defaultLimit = 10 * 1024 * 1024 * 1024;
          setQuota({
            limit: defaultLimit,
            used: 0,
            remaining: defaultLimit,
            percentUsed: 0,
            isBlocked: false,
            breakdown: {
              fromOwner: defaultLimit,
              fromAdmins: 0,
              fromFreelancers: 0,
              fromExtraPacks: 0,
            },
            extraPacks: 0,
          });
          setTeamCounts({
            owners: 1,
            admins: 0,
            freelancers: 0,
            guests: 0,
          });
          setLoading(false);
          return;
        }
        throw new Error("Failed to fetch storage quota");
      }

      const data = await response.json();
      setQuota(data.quota);
      setTeamCounts(data.teamCounts);
    } catch (err) {
      const defaultLimit = 10 * 1024 * 1024 * 1024;
      setQuota({
        limit: defaultLimit,
        used: 0,
        remaining: defaultLimit,
        percentUsed: 0,
        isBlocked: false,
        breakdown: {
          fromOwner: defaultLimit,
          fromAdmins: 0,
          fromFreelancers: 0,
          fromExtraPacks: 0,
        },
        extraPacks: 0,
      });
      setTeamCounts({
        owners: 1,
        admins: 0,
        freelancers: 0,
        guests: 0,
      });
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
