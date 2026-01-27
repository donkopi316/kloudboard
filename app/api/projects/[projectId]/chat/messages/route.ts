import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId } = await context.params;

    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.warn("[Messages API] No valid Authorization header found");
      return NextResponse.json(
        { error: "Authorization required", debug: "No valid auth header" },
        { status: 401 }
      );
    }

    const backendUrl = `${BACKEND_URL}/api/projects/${projectId}/chat/messages`;

    const body = await request.text();

    const headers: HeadersInit = {
      "Content-Type": "application/json",
      "Authorization": authHeader,
    };

    let backendResponse: Response;
    try {
      backendResponse = await fetch(backendUrl, {
        method: "POST",
        headers,
        body,
      });
    } catch (fetchError) {
      console.error("[Messages API] Failed to connect to backend:", fetchError);
      return NextResponse.json(
        {
          error: "Failed to connect to backend server",
          details: fetchError instanceof Error ? fetchError.message : String(fetchError),
          backendUrl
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
    console.error("[Messages API] Error proxying message creation request:", error);
    return NextResponse.json(
      { error: "Internal server error", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
