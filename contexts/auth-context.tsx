"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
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
    clearAccessToken();
    setUser(null);
    // Don't redirect to login on invite page — allow unauthenticated users to view the invite
    if (!pathname?.startsWith("/invite")) {
      router.push("/login");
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
      } catch (_) {}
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

