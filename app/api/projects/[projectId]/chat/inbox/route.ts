import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000";

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.warn("[Inbox API] No Bearer token — returning empty items");
      return NextResponse.json({ items: [] }, { status: 200 });
    }

    const status = request.nextUrl.searchParams.get("status") ?? "";
    const base = BACKEND_URL.replace(/\/$/, "").replace(/\/api$/, "");
    const backendUrl = `${base}/api/projects/${projectId}/chat/inbox${status ? `?status=${encodeURIComponent(status)}` : ""}`;

    const headers: HeadersInit = { "Content-Type": "application/json", "Authorization": authHeader };
    let backendResponse: Response;
    try {
      backendResponse = await fetch(backendUrl, { method: "GET", headers });
    } catch (fetchErr) {
      console.error("[Inbox API] Backend unreachable:", fetchErr);
      return NextResponse.json({ items: [] }, { status: 200 });
    }

    const body = await backendResponse.text();
    if (!backendResponse.ok) {
      console.error("[Inbox API] Backend error:", backendResponse.status, body);
      return NextResponse.json({ items: [] }, { status: 200 });
    }
    return new NextResponse(body, {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[Inbox API] Error proxying request:", error);
    return NextResponse.json({ items: [] }, { status: 200 });
  }
}
