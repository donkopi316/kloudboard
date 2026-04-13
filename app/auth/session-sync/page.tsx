"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { setAccessToken } from "@/lib/utils/token";
import { Skeleton } from "@/components/ui/skeleton";

function SessionSyncContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams?.get("next") ?? "/dashboard";

  useEffect(() => {
    let cancelled = false;

    async function syncAndRedirect() {
      console.log("[session-sync] Starting sync, next:", next);
      try {
        const supabase = createClient();
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();

        console.log("[session-sync] getSession result:", {
          hasSession: !!session,
          hasToken: !!session?.access_token,
          userId: session?.user?.id,
          email: session?.user?.email,
          error: error?.message || null,
        });

        if (!cancelled && session?.access_token && !error) {
          setAccessToken(session.access_token);

          // Track FirstPromoter referral for OAuth signups
          const justSignedUp = localStorage.getItem("justSignedUp");
          if (justSignedUp && session.user?.email && typeof window !== "undefined" && (window as any).fpr) {
            (window as any).fpr("referral", { email: session.user.email });
          }

          // Track affiliate referral if user signed up via a template link
          const refCode = localStorage.getItem("kloudboard_ref");
          if (refCode && session.user?.email) {
            try {
              const { getBackendUrl } = await import("@/lib/api-client");
              await fetch(`${getBackendUrl()}/api/auth/track-referral`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ ref_code: refCode, email: session.user.email }),
              });
              localStorage.removeItem("kloudboard_ref");
            } catch {
              // non-critical — don't block auth flow
            }
          }
        }
      } catch (err) {
        console.error("[session-sync] Failed to sync session:", err instanceof Error ? err.message : err);
      }

      if (!cancelled) {
        const destination = next.startsWith("/") ? next : `/${next}`;
        console.log("[session-sync] Redirecting to:", destination);
        router.replace(destination);
      }
    }

    syncAndRedirect();
    return () => {
      cancelled = true;
    };
  }, [router, next, searchParams]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f4f4f6]">
      <div className="flex flex-col items-center gap-4">
        <Skeleton className="h-8 w-8 rounded-full" />
        <Skeleton className="h-4 w-40" />
      </div>
    </div>
  );
}

/**
 * Client-side page that syncs token storage with Supabase session after OAuth.
 * The OAuth callback runs server-side and cannot update localStorage/cookies.
 * This page runs in the browser, syncs the token, then redirects.
 */
export default function SessionSyncPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f6]">
          <div className="flex flex-col items-center gap-4">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
      }
    >
      <SessionSyncContent />
    </Suspense>
  );
}
