import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import {
  MARKETING_ROUTES,
  MARKETING_DOMAIN,
  APP_DOMAIN,
  hostnameFromRequestHeaders,
  isMarketingHost,
} from "@/lib/domains";

function isMarketingRoute(pathname: string): boolean {
  if (pathname === "/") return true;
  return MARKETING_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route + "/"),
  );
}

const DASHBOARD_FAST_PATHS = [
  "/chat", "/board", "/economy", "/calendar", "/settings",
  "/drive", "/dashboard", "/kloudie", "/account", "/payouts",
  "/projects", "/templates",
];

function isDashboardFastPath(pathname: string): boolean {
  return DASHBOARD_FAST_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
}

/** Paths that should never be redirected between domains. */
function isSharedRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/invite/") ||
    pathname.startsWith("/share/") ||
    pathname.startsWith("/t/") ||
    pathname.startsWith("/b/") ||
    pathname.match(/\.\w+$/) !== null // static files (.ico, .png, etc.)
  );
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const host = hostnameFromRequestHeaders(request.headers);

  // Shared routes (API, auth, static) are never redirected between domains.
  if (isSharedRoute(pathname)) {
    // Chat API routes: skip Supabase session refresh.
    if (pathname.startsWith("/api/projects/") && pathname.includes("/chat/")) {
      return NextResponse.next();
    }
    return updateSession(request);
  }

  // --- Domain-based routing ---
  // Must run BEFORE dashboard fast-path bypass so that app routes on the
  // marketing host get redirected to the app domain.

  const isLocal = host === "localhost" || host === "127.0.0.1";

  if (isMarketingHost(host)) {
    // Affiliate referral links: redirect to app signup so the FP tracking script captures the click.
    const via = request.nextUrl.searchParams.get("via") || request.nextUrl.searchParams.get("fpr");
    if (via && pathname === "/") {
      const signupUrl = isLocal
        ? `${request.nextUrl.origin}/login?via=${encodeURIComponent(via)}`
        : `${APP_DOMAIN}/login?via=${encodeURIComponent(via)}`;
      return NextResponse.redirect(signupUrl, 307);
    }

    // On kloudboard.com (or localhost in dev) — redirect app routes to app domain.
    // On localhost, skip the redirect (same host) and just let dashboard fast-path handle it.
    if (!isMarketingRoute(pathname)) {
      if (isLocal) {
        // Localhost: let it through — no separate app domain to redirect to
        if (isDashboardFastPath(pathname)) {
          return updateSession(request);
        }
        return updateSession(request);
      }
      return NextResponse.redirect(
        `${APP_DOMAIN}${pathname}${request.nextUrl.search}`,
        307,
      );
    }
    // Marketing routes don't need session refresh
    return NextResponse.next();
  }

  // --- App host (app.kloudboard.com, app.localhost, internal hosts) ---

  // Dashboard sub-routes: refresh session (keeps tokens alive) but don't
  // redirect — client-side AuthProvider handles unauthenticated state.
  if (isDashboardFastPath(pathname)) {
    return updateSession(request);
  }

  if (pathname === "/") {
    const sessionResponse = await updateSession(request);
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    const rewrite = NextResponse.rewrite(url);
    sessionResponse.cookies.getAll().forEach((c) => rewrite.cookies.set(c));
    return rewrite;
  }

  // Redirect marketing-only routes to kloudboard.com
  if (isMarketingRoute(pathname)) {
    return NextResponse.redirect(
      `${MARKETING_DOMAIN}${pathname}${request.nextUrl.search}`,
      307,
    );
  }

  // --- Session refresh for protected routes ---
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all paths except Next.js internals and static files.
     * Include "/" explicitly so app-host redirect to /dashboard always runs
     * (some proxy/edge stacks are picky about regex-only matchers).
     */
    "/",
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
