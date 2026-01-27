import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
    channelId: string;
  }>;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000";

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, channelId } = await context.params;
    const messageIds = request.nextUrl.searchParams.get("message_ids") ?? "";

    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Authorization required" },
        { status: 401 }
      );
    }

    const base = BACKEND_URL.replace(/\/$/, "").replace(/\/api$/, "");
    const backendUrl = `${base}/api/projects/${projectId}/chat/channels/${channelId}/messages/bulk-metadata?message_ids=${encodeURIComponent(messageIds)}`;

    const headers: HeadersInit = {
      "Content-Type": "application/json",
      "Authorization": authHeader,
    };

    let backendResponse: Response;
    try {
      backendResponse = await fetch(backendUrl, {
        method: "GET",
        headers,
      });
    } catch (fetchError) {
      console.error("[BulkMetadata API] Failed to connect to backend:", fetchError);
      return NextResponse.json(
        {
          error: "Failed to connect to backend server",
          details: fetchError instanceof Error ? fetchError.message : String(fetchError),
          backendUrl,
        },
        { status: 503 }
      );
    }

    const responseBody = await backendResponse.text();

    return new NextResponse(responseBody, {
      status: backendResponse.status,
      statusText: backendResponse.statusText,
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error("[BulkMetadata API] Error proxying bulk-metadata request:", error);
    return NextResponse.json(
      { error: "Internal server error", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
