import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const SUPABASE_MIDDLEWARE_TIMEOUT_MS = 5_000;
const SESSION_CACHE_TTL_MS = 60_000;

type SessionCacheEntry = {
  sessionUser: { id: string } | null;
  expiresAt: number;
};

const sessionCache = new Map<string, SessionCacheEntry>();

function getSessionCacheKey(request: NextRequest): string {
  const all = request.cookies.getAll();
  const sbCookies = all
    .filter((c) => c.name.startsWith("sb-"))
    .map((c) => `${c.name}=${c.value}`)
    .sort()
    .join(";");
  return sbCookies || "no-cookies";
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Supabase middleware getSession timeout after ${ms}ms`));
    }, ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const cacheKey = getSessionCacheKey(request);
  const cached = sessionCache.get(cacheKey);
  const now = Date.now();
  let sessionUser: { id: string } | null = null;

  if (cached && cached.expiresAt > now) {
    sessionUser = cached.sessionUser;
  } else {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) {
      console.warn(
        "[Supabase middleware] missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
      );
      sessionUser = null;
    } else {
      const supabase = createServerClient(
        supabaseUrl,
        supabaseAnonKey,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(
              cookiesToSet: Array<{ name: string; value: string; options?: any }>,
            ) {
              cookiesToSet.forEach(
                ({
                  name,
                  value,
                  options,
                }: {
                  name: string;
                  value: string;
                  options?: any;
                }) => request.cookies.set(name, value),
              );
              supabaseResponse = NextResponse.next({
                request,
              });
              cookiesToSet.forEach(
                ({
                  name,
                  value,
                  options,
                }: {
                  name: string;
                  value: string;
                  options?: any;
                }) => supabaseResponse.cookies.set(name, value, options),
              );
            },
          },
        },
      );

      try {
        const {
          data: { session },
        } = await withTimeout(
          supabase.auth.getSession(),
          SUPABASE_MIDDLEWARE_TIMEOUT_MS,
        );
        sessionUser = session?.user ?? null;
        sessionCache.set(cacheKey, {
          sessionUser,
          expiresAt: now + SESSION_CACHE_TTL_MS,
        });
      } catch (error) {
        console.warn("[Supabase middleware] getSession failed or timed out:", error);
        sessionUser = null;
      }
    }
  }

  const publicRoutes = [
    "/",
    "/login",
    "/auth",
    "/pricing",
    "/beta",
    "/invite",
    "/api",
  ];
  // Dashboard + project switch URLs: allow through so client can restore session from localStorage
  // (middleware only sees cookies; email/password login may store session there).
  const isDashboardRoute =
    request.nextUrl.pathname.startsWith("/dashboard") ||
    request.nextUrl.pathname.startsWith("/projects");
  const isPublicRoute =
    publicRoutes.some((route) => request.nextUrl.pathname.startsWith(route)) ||
    isDashboardRoute;

  if (!sessionUser && !isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}