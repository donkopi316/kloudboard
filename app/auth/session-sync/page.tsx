"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { setAccessToken } from "@/lib/utils/token";

function SessionSyncContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams?.get("next") ?? "/dashboard";

  useEffect(() => {
    let cancelled = false;

    async function syncAndRedirect() {
      try {
        const supabase = createClient();
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();

        if (!cancelled && session?.access_token && !error) {
          setAccessToken(session.access_token);
        }
      } catch (err) {
        console.warn("[session-sync] Failed to sync session:", err);
      }

      if (!cancelled) {
        router.replace(next.startsWith("/") ? next : `/${next}`);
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
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2463eb] border-t-transparent" />
        <p className="text-sm text-muted-foreground">Completing sign in...</p>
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
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2463eb] border-t-transparent" />
            <p className="text-sm text-muted-foreground">Completing sign in...</p>
          </div>
        </div>
      }
    >
      <SessionSyncContent />
    </Suspense>
  );
}
