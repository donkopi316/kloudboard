import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Chat API routes are handled by Next.js API routes; skip Supabase session refresh here.
  if (pathname.startsWith("/api/projects/") && pathname.includes("/chat/")) {
    return NextResponse.next();
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/projects/:path*",
    "/export/:path*",
    "/editor-00",
    "/auth/session-sync",
    "/t/:path*",
    "/templates/:path*",
    "/share/:path*",
    "/api/projects/:path*/chat/:path*",
  ],
};