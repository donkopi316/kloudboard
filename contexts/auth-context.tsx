"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
  getUserIdFromToken,
} from "@/lib/utils/token";
import { tokenCall } from "@/lib/axios";
import { createClient } from "@/lib/supabase/client";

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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = () => {
    try {
      const supabase = createClient();
      if (supabase) void supabase.auth.signOut();
    } catch (_) { }
    clearAccessToken();
    setUser(null);
    // Don't redirect to login on invite page — allow unauthenticated users to view the invite
    if (!pathname?.startsWith("/invite")) {
      // For share pages, redirect to login with return URL so they come back after auth
      const redirect = pathname?.startsWith("/share") ? `?redirect=${encodeURIComponent(pathname)}` : "";
      router.push(`/login${redirect}`);
    }
  };

  const refreshUser = async () => {
    let token = getAccessToken();
    if (!token) {
      try {
        const supabase = createClient();
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();
        if (session?.access_token && !error) {
          setAccessToken(session.access_token);
          token = session.access_token;
        }
      } catch (_) { }
    }
    // After full page load/refresh, storage may not be ready immediately — wait for document then retry
    if (!token && typeof document !== "undefined" && document.readyState !== "complete") {
      await new Promise<void>((r) => {
        if (document.readyState === "complete") {
          r();
          return;
        }
        window.addEventListener("load", () => r(), { once: true });
      });
      token = getAccessToken();
    }
    if (!token) {
      await new Promise((r) => setTimeout(r, 50));
      token = getAccessToken();
      if (!token) {
        try {
          const supabase = createClient();
          const {
            data: { session },
            error,
          } = await supabase.auth.getSession();
          if (session?.access_token && !error) {
            setAccessToken(session.access_token);
            token = session.access_token;
          }
        } catch (_) { }
      }
    }
    if (!token) {
      logout();
      return;
    }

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
    } catch {
      // Retry once after refreshing session (avoids logout on refresh when token expired)
      try {
        const currentToken = getAccessToken();
        const currentUserId = currentToken ? getUserIdFromToken(currentToken) : null;
        const supabase = createClient();
        const { data: refreshData, error: refreshError } =
          await supabase.auth.refreshSession();
        if (!refreshError && refreshData?.session?.access_token) {
          const newUserId = getUserIdFromToken(refreshData.session.access_token);
          if (!currentUserId || currentUserId === newUserId) {
            setAccessToken(refreshData.session.access_token);
            const { data: retryData } = await tokenCall("/auth/get-me");
            if (retryData?.success && retryData?.data?.user) {
              setUser(retryData.data.user);
              return;
            }
          }
        }
      } catch (_) { }
      logout();
    }
  };

  useEffect(() => {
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
  }, []);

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


