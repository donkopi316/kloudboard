import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000";

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.warn("[Inbox Mark-Read API] No Bearer token — no-op");
      return NextResponse.json({ success: true }, { status: 200 });
    }

    const backendUrl = `${BACKEND_URL.replace(/\/$/, "").replace(/\/api$/, "")}/api/projects/${projectId}/chat/inbox/mark-read-bulk`;
    const body = await request.text();
    const headers: HeadersInit = { "Content-Type": "application/json", "Authorization": authHeader };

    let backendResponse: Response;
    try {
      backendResponse = await fetch(backendUrl, { method: "POST", headers, body });
    } catch (fetchErr) {
      console.error("[Inbox Mark-Read API] Backend unreachable:", fetchErr);
      return NextResponse.json({ success: true }, { status: 200 });
    }

    const responseBody = await backendResponse.text();
    if (!backendResponse.ok) {
      console.error("[Inbox Mark-Read API] Backend error:", backendResponse.status, responseBody);
      return NextResponse.json({ success: true }, { status: 200 });
    }
    return new NextResponse(responseBody, {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[Inbox Mark-Read API] Error proxying request:", error);
    return NextResponse.json({ success: true }, { status: 200 });
  }
}
