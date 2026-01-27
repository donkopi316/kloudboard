import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
    channelId: string;
    messageId: string;
  }>;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:5000";

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, channelId, messageId } = await context.params;
    
    // Get the Authorization header from the incoming request
    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
    
    // Check if Authorization header is present (required for backend)
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Authorization required" },
        { status: 401 }
      );
    }
    
    // Forward the request to the backend
    const backendUrl = `${BACKEND_URL.replace(/\/$/, "").replace(/\/api$/, "")}/api/projects/${projectId}/chat/channels/${channelId}/messages/${messageId}/reply`;
    
    // Get the request body
    const body = await request.text();
    
    // Prepare headers for the backend request
    const headers: HeadersInit = {
      "Content-Type": "application/json",
      "Authorization": authHeader,
    };
    
    // Forward the request to the backend
    let backendResponse: Response;
    try {
      backendResponse = await fetch(backendUrl, {
        method: "POST",
        headers,
        body,
      });
    } catch (fetchError) {
      console.error("[Reply API] Failed to connect to backend:", fetchError);
      return NextResponse.json(
        { 
          error: "Failed to connect to backend server",
          details: fetchError instanceof Error ? fetchError.message : String(fetchError),
          backendUrl 
        },
        { status: 503 }
      );
    }
    
    // Get the response body
    const responseBody = await backendResponse.text();
    
    // Return the response with the same status
    return new NextResponse(responseBody, {
      status: backendResponse.status,
      statusText: backendResponse.statusText,
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error("Error proxying reply request:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
