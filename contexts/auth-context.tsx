"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { clearAccessToken, setAccessToken } from "@/lib/utils/token";
import { tokenCall } from "@/lib/axios";
import { createClient } from "@/lib/supabase/client";
import posthog from "posthog-js";

type AuthUser = any;

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  logout: () => void;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Max consecutive transient failures before we give up and logout. */
const MAX_TRANSIENT_FAILURES = 3;

interface AuthProviderProps {
  children: React.ReactNode;
  /**
   * Optional user value provided from the server (e.g. from requireServerAuthUser()).
   * When present, the provider will skip the initial refreshUser() call so we avoid
   * a duplicate /auth/get-me on the client.
   */
  initialUser?: AuthUser | null;
}

export function AuthProvider({ children, initialUser }: AuthProviderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(initialUser ?? null);
  const [loading, setLoading] = useState<boolean>(!initialUser);
  const transientFailures = useRef(0);

  const logout = () => {
    posthog.capture("user_signed_out");
    posthog.reset();
    try {
      const supabase = createClient();
      if (supabase) void supabase.auth.signOut();
    } catch (_) { }
    clearAccessToken();
    setUser(null);
    transientFailures.current = 0;
    // Don't redirect to login on public/marketing pages
    const publicPrefixes = ["/invite", "/share", "/login", "/pricing", "/roadmap", "/blog", "/terms", "/privacy", "/refund", "/contact"];
    const isPublicPage = pathname === "/" || publicPrefixes.some((p) => pathname?.startsWith(p));
    if (!isPublicPage) {
      const redirect = pathname ? `?redirect=${encodeURIComponent(pathname)}` : "";
      router.push(`/login${redirect}`);
    }
  };

  const refreshUser = async () => {
    try {
      const { data } = await tokenCall("/auth/get-me");

      // Explicit auth rejection from backend — real logout
      if (!data.success) {
        logout();
        return;
      }

      const nextUser = data.data.user || null;
      if (!nextUser) {
        logout();
        return;
      }

      // Success — reset failure counter
      transientFailures.current = 0;
      setUser(nextUser);
      if (nextUser.id) {
        posthog.identify(nextUser.id, {
          email: nextUser.email,
          name: nextUser.full_name,
        });
      }
    } catch (err: any) {
      // Distinguish real auth failures from transient errors (network, timeout, 5xx).
      const status = err?.response?.status;
      const isAuthRejection = status === 401 || status === 403;

      if (isAuthRejection) {
        // Backend explicitly says the token is invalid — logout immediately
        logout();
        return;
      }

      // Transient error (network timeout, 502, CORS, etc.) — don't nuke the session
      transientFailures.current += 1;
      console.warn(
        `[AuthProvider] refreshUser transient failure ${transientFailures.current}/${MAX_TRANSIENT_FAILURES}:`,
        err?.message || err,
      );

      if (transientFailures.current >= MAX_TRANSIENT_FAILURES) {
        console.warn("[AuthProvider] Too many transient failures — logging out");
        logout();
      }
      // Otherwise keep the current user in state; the session may still be valid
    }
  };

  // Keep token stores in sync when Supabase auto-refreshes in the background
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "SIGNED_OUT") {
          clearAccessToken();
          setUser(null);
          return;
        }
        if (session?.access_token) {
          setAccessToken(session.access_token);
        }
      },
    );

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (initialUser) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        // Fast path: read the Supabase session from local storage (no network).
        // This gives us a user object instantly so we can unblock rendering,
        // then refine with the authoritative backend response afterwards.
        const supabase = createClient();
        if (supabase) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.user && !cancelled) {
            setUser(session.user);
            setLoading(false);
            if (session.access_token) {
              setAccessToken(session.access_token);
            }
          }
        }

        // Full refresh in background — updates user with backend data
        // (permissions, metadata, etc.) but the UI is already interactive.
        await refreshUser();
      } catch {
        // refreshUser handles its own errors
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialUser]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      logout,
      refreshUser,
    }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}


