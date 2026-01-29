import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.NEXT_PUBLIC_BASE_URL ||
  "http://localhost:5000";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; channelId: string }> }
) {
  try {
    const { projectId, channelId } = await context.params;
    const authHeader =
      request.headers.get("authorization") ||
      request.headers.get("Authorization");
    const contentType = request.headers.get("content-type");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Authorization required" },
        { status: 401 }
      );
    }

    const base = BACKEND_URL.replace(/\/$/, "").replace(/\/api$/, "");
    const backendUrl = `${base}/api/projects/${projectId}/chat/channels/${channelId}/attachments`;

    const headers: HeadersInit = {
      Authorization: authHeader,
    };
    if (contentType) {
      headers["Content-Type"] = contentType;
    }

    const response = await fetch(backendUrl, {
      method: "POST",
      headers,
      body: request.body,
      duplex: "half",
    } as RequestInit);

    const responseText = await response.text();
    return new NextResponse(responseText, {
      status: response.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[Attachments API] Error:", error);
    return NextResponse.json(
      {
        error: "Failed to upload attachment",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
