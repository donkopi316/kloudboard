"use client";

import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-client";

export interface AffiliatePromoter {
  referral_link: string;
  clicks: number;
  signups: number;
  customers: number;
  commissions_total: number;
  currency: string;
}

interface UseAffiliateResult {
  isPromoter: boolean;
  promoter: AffiliatePromoter | null;
  isLoading: boolean;
  isEnrolling: boolean;
  enroll: () => Promise<boolean>;
  refetch: () => void;
}

export function useAffiliate(): UseAffiliateResult {
  const [isPromoter, setIsPromoter] = useState(false);
  const [promoter, setPromoter] = useState<AffiliatePromoter | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEnrolling, setIsEnrolling] = useState(false);

  const fetchAffiliate = useCallback(async () => {
    try {
      const res = await apiFetch("/api/affiliate/me");
      if (!res.ok) {
        setIsPromoter(false);
        setPromoter(null);
        return;
      }
      const data = await res.json();
      if (data.isPromoter && data.promoter) {
        setIsPromoter(true);
        setPromoter(data.promoter);
      } else {
        setIsPromoter(false);
        setPromoter(null);
      }
    } catch {
      setIsPromoter(false);
      setPromoter(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const enroll = useCallback(async (): Promise<boolean> => {
    setIsEnrolling(true);
    try {
      const res = await apiFetch("/api/affiliate/enroll", {
        method: "POST",
      });
      if (!res.ok) return false;
      const data = await res.json();
      if (data.promoter) {
        setIsPromoter(true);
        setPromoter(data.promoter);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      setIsEnrolling(false);
    }
  }, []);

  useEffect(() => {
    fetchAffiliate();
  }, [fetchAffiliate]);

  return { isPromoter, promoter, isLoading, isEnrolling, enroll, refetch: fetchAffiliate };
}
