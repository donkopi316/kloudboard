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

  if (isMarketingHost(host)) {
    // On kloudboard.com (or localhost in dev) — redirect app routes to app domain
    if (!isMarketingRoute(pathname)) {
      return NextResponse.redirect(
        `${APP_DOMAIN}${pathname}${request.nextUrl.search}`,
        307,
      );
    }
    // Marketing routes don't need session refresh
    return NextResponse.next();
  }

  // --- App host (app.kloudboard.com, app.localhost, internal hosts) ---

  // Dashboard sub-routes: skip session refresh — client-side AuthProvider
  // already guards these and redirects to /login when unauthenticated.
  if (isDashboardFastPath(pathname)) {
    return NextResponse.next();
  }

  // --- Domain-based routing (production only) ---

  if (isMarketingHost(host)) {
    // On kloudboard.com — redirect app routes to app.kloudboard.com
    if (!isMarketingRoute(pathname) && !isSharedRoute(pathname)) {
      return NextResponse.redirect(
        `${APP_DOMAIN}${pathname}${request.nextUrl.search}`,
        308,
      );
    }
    // Marketing routes don't need session refresh
    return NextResponse.next();
  }

  // Any non-marketing host is treated as the app host.
  // This covers app.kloudboard.com, internal Amplify/CloudFront hostnames,
  // and localhost.

  // On localhost, show the landing page and marketing routes directly
  // (no separate marketing domain). In production, redirect to /dashboard.
  const isLocal = host === "localhost" || host === "127.0.0.1";

  if (pathname === "/") {
    if (isLocal) {
      return NextResponse.next();
    }
    const sessionResponse = await updateSession(request);
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    const rewrite = NextResponse.rewrite(url);
    // Preserve any session cookies set by updateSession
    sessionResponse.cookies.getAll().forEach((c) => rewrite.cookies.set(c));
    return rewrite;
  }
  // Redirect marketing-only routes to kloudboard.com (production only)
  if (!isLocal && isMarketingRoute(pathname) && !isSharedRoute(pathname)) {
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
