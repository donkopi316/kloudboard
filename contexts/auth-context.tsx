"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { clearAccessToken } from "@/lib/utils/token";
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

function getBackendBase(): string {
  const rawBase =
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    "http://localhost:5000";
  return rawBase.replace(/\/$/, "").replace(/\/api$/, "");
}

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

  const logout = () => {
    posthog.capture("user_signed_out");
    posthog.reset();
    try {
      const supabase = createClient();
      if (supabase) void supabase.auth.signOut();
    } catch (_) { }
    clearAccessToken();
    setUser(null);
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

      if (!data.success) {
        logout();
        return;
      }

      const nextUser = data.data.user || null;
      if (!nextUser) {
        logout();
        return;
      }

      setUser(nextUser);
      if (nextUser.id) {
        posthog.identify(nextUser.id, {
          email: nextUser.email,
          name: nextUser.full_name,
        });
      }
    } catch {
      logout();
    }
  };

  useEffect(() => {
    // When we already have a user from the server, skip the initial refresh to avoid
    // an extra /auth/get-me round-trip on the client. Consumers can still call
    // refreshUser() manually if they need to re-validate.
    if (initialUser) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await refreshUser();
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


