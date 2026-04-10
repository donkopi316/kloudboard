"use client";

import { useEffect, useCallback } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";

/**
 * Syncs onboarding step to URL query param (?onboarding=N).
 * Uses router.replace to avoid polluting browser history.
 */
export function useOnboardingUrlSync(step: number, open: boolean) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Update URL when step changes
  useEffect(() => {
    if (!open) return;

    const current = searchParams.get("onboarding");
    const target = String(step);

    if (current !== target) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("onboarding", target);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  }, [step, open, pathname, router, searchParams]);

  // Clear URL param when modal closes
  const clearParam = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    if (params.has("onboarding")) {
      params.delete("onboarding");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
  }, [pathname, router, searchParams]);

  return { clearParam };
}
