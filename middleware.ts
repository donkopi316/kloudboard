import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import {
  MARKETING_ROUTES,
  MARKETING_DOMAIN,
  APP_DOMAIN,
  hostnameFromRequestHeaders,
  isMarketingHost,
  isAppHost,
  isAppHostnameFromUrl,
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

  // Chat API routes: skip Supabase session refresh.
  if (pathname.startsWith("/api/projects/") && pathname.includes("/chat/")) {
    return NextResponse.next();
  }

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

  if (isAppHost(host)) {
    // On app.kloudboard.com — redirect root to /dashboard (same-origin URL so CloudFront Host matches)
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url, 308);
    }
    // Redirect marketing-only routes to kloudboard.com
    if (isMarketingRoute(pathname) && !isSharedRoute(pathname)) {
      return NextResponse.redirect(
        `${MARKETING_DOMAIN}${pathname}${request.nextUrl.search}`,
        308,
      );
    }
  } else if (
    pathname === "/" &&
    isAppHostnameFromUrl(request.nextUrl.hostname)
  ) {
    // Proxy sent a non-public Host / X-Forwarded-Host but the browser URL is still app.kloudboard.com
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url, 308);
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
