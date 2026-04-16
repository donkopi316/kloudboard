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
  "/projects", "/templates", "/team",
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
      const port = request.nextUrl.port ? `:${request.nextUrl.port}` : "";
      const signupUrl = isLocal
        ? `${request.nextUrl.protocol}//app.localhost${port}/login?via=${encodeURIComponent(via)}`
        : `${APP_DOMAIN}/login?via=${encodeURIComponent(via)}`;
      return NextResponse.redirect(signupUrl, 307);
    }

    // On kloudboard.com (or localhost in dev) — redirect app routes to app domain.
    if (!isMarketingRoute(pathname)) {
      if (isLocal) {
        // Localhost: redirect to app.localhost so marketing and app are separated
        const port = request.nextUrl.port ? `:${request.nextUrl.port}` : "";
        return NextResponse.redirect(
          `${request.nextUrl.protocol}//app.localhost${port}${pathname}${request.nextUrl.search}`,
          307,
        );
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

  // Dashboard sub-routes: skip middleware session refresh entirely.
  // The client-side AuthProvider + onAuthStateChange listener handle
  // token refresh and auth state. Running updateSession() here added
  // 200-500ms of blocking overhead on every navigation for no benefit
  // (the backend auth guard validates JWTs independently).
  if (isDashboardFastPath(pathname)) {
    return NextResponse.next();
  }

  if (pathname === "/") {
    const sessionResponse = await updateSession(request);
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    const rewrite = NextResponse.rewrite(url);
    sessionResponse.cookies.getAll().forEach((c) => rewrite.cookies.set(c));
    return rewrite;
  }

  // Redirect marketing-only routes to kloudboard.com (or localhost in dev)
  if (isMarketingRoute(pathname)) {
    const appHost = hostnameFromRequestHeaders(request.headers);
    const isLocalApp = appHost === "app.localhost";
    if (isLocalApp) {
      const port = request.nextUrl.port ? `:${request.nextUrl.port}` : "";
      return NextResponse.redirect(
        `${request.nextUrl.protocol}//localhost${port}${pathname}${request.nextUrl.search}`,
        307,
      );
    }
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
