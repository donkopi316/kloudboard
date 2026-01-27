import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const INBOX_PATH = /^\/api\/projects\/[^/]+\/chat\/inbox(?:\?|$|\/)/;
const MARK_READ_BULK_PATH = /^\/api\/projects\/[^/]+\/chat\/inbox\/mark-read-bulk$/;

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (request.method === "POST" && MARK_READ_BULK_PATH.test(pathname)) {
    const projectId = pathname.split("/")[3];
    const base =
      (process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000").replace(
        /\/$/,
        ""
      ).replace(/\/api$/, "");
    const backendUrl = `${base}/api/projects/${projectId}/chat/inbox/mark-read-bulk`;
    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (authHeader?.startsWith("Bearer ")) headers["Authorization"] = authHeader;
    try {
      const body = await request.text();
      const res = await fetch(backendUrl, { method: "POST", headers, body });
      if (!res.ok) {
        return NextResponse.json({ success: true }, { status: 200 });
      }
      const text = await res.text();
      return new NextResponse(text, { status: 200, headers: { "Content-Type": "application/json" } });
    } catch {
      return NextResponse.json({ success: true }, { status: 200 });
    }
  }

  const isGetInbox =
    request.method === "GET" && INBOX_PATH.test(pathname + (request.nextUrl.search || ""));

  if (isGetInbox) {
    const projectId = pathname.split("/")[3];
    const status = request.nextUrl.searchParams.get("status") ?? "";
    const base =
      (process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000").replace(
        /\/$/,
        ""
      ).replace(/\/api$/, "");
    const backendUrl = `${base}/api/projects/${projectId}/chat/inbox${status ? `?status=${encodeURIComponent(status)}` : ""}`;
    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (authHeader?.startsWith("Bearer ")) headers["Authorization"] = authHeader;

    try {
      const res = await fetch(backendUrl, { method: "GET", headers });
      const body = await res.text();
      if (!res.ok) {
        return NextResponse.json({ items: [] }, { status: 200 });
      }
      return new NextResponse(body, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch {
      return NextResponse.json({ items: [] }, { status: 200 });
    }
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
