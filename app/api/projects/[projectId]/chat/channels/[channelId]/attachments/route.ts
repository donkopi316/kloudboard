import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const BACKEND_BASE =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

function getBackendOrigin(): string {
  return BACKEND_BASE.replace(/\/$/, "").replace(/\/api\/?$/, "");
}

async function getToken(request: NextRequest): Promise<string | null> {
  const authHeader =
    request.headers.get("authorization") ||
    request.headers.get("Authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.replace("Bearer ", "").trim();
  }
  try {
    const supabase = await createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) return session.access_token;
  } catch {
    // ignore
  }
  return null;
}

/**
 * Chat attachment uploads — proxy multipart/form-data to the backend.
 * Only forwards content-type and authorization headers to avoid issues
 * with double-forwarded proxy headers through CloudFront.
 */
export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  const backendUrl = `${getBackendOrigin()}${url.pathname}${url.search}`;
  const token = await getToken(request);

  const headers: Record<string, string> = {};
  const ct = request.headers.get("content-type");
  if (ct) headers["content-type"] = ct;
  if (token) headers["authorization"] = `Bearer ${token}`;

  try {
    const body = await request.arrayBuffer();

    const backendRes = await fetch(backendUrl, {
      method: "POST",
      headers,
      body,
    });

    const responseBody = await backendRes.text();
    const responseHeaders = new Headers();
    backendRes.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower !== "transfer-encoding" && lower !== "connection") {
        responseHeaders.set(key, value);
      }
    });

    return new NextResponse(responseBody, {
      status: backendRes.status,
      statusText: backendRes.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("[chat-attachments] Proxy error:", error);
    return NextResponse.json(
      { error: "Backend unavailable" },
      { status: 502 },
    );
  }
}
