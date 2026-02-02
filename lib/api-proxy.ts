/**
 * Proxy incoming Next.js API request to the backend so that all processing
 * happens on the backend. Forwards method, path, query, headers (with auth),
 * and body. Use for any route that has an equivalent backend endpoint.
 */
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const BACKEND_BASE =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://localhost:5000";

function getBackendOrigin(): string {
  return BACKEND_BASE.replace(/\/$/, "").replace(/\/api\/?$/, "");
}

/**
 * Get Bearer token from request Authorization header or from Supabase session (cookies).
 */
async function getAccessTokenForRequest(request: NextRequest): Promise<string | null> {
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.replace("Bearer ", "").trim();
  }
  try {
    const supabase = await createClient();
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();
    if (!error && session?.access_token) {
      return session.access_token;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Proxy the request to the backend. Uses the same path as the incoming request
 * (e.g. /api/projects/123/team). Adds Bearer token from header or session if missing.
 * Returns the backend response (status, body, headers) so the frontend receives
 * the same as if it had called the backend directly.
 */
export async function proxyToBackend(request: NextRequest): Promise<NextResponse> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const search = url.search;
  const backendOrigin = getBackendOrigin();
  const backendUrl = `${backendOrigin}${pathname}${search}`;

  const token = await getAccessTokenForRequest(request);
  const headers: HeadersInit = new Headers(request.headers);
  if (token && !headers.get("authorization") && !headers.get("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  // Avoid forwarding host and connection; backend will set its own
  headers.delete("host");
  headers.delete("connection");

  const method = request.method;
  let body: BodyInit | undefined;
  let isFormData = false;
  const contentType = request.headers.get("content-type") || "";
  if (method !== "GET" && method !== "HEAD") {
    try {
      if (contentType.includes("application/json")) {
        body = await request.text();
      } else if (contentType.includes("multipart/form-data")) {
        body = await request.formData();
        isFormData = true;
      } else {
        body = await request.arrayBuffer();
      }
    } catch {
      body = undefined;
    }
  }
  if (isFormData) {
    headers.delete("content-type");
    headers.delete("Content-Type");
  }

  try {
    const backendResponse = await fetch(backendUrl, {
      method,
      headers,
      body,
    });

    const responseHeaders = new Headers();
    backendResponse.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower !== "transfer-encoding" && lower !== "connection") {
        responseHeaders.set(key, value);
      }
    });

    const responseBody = await backendResponse.text();
    return new NextResponse(responseBody, {
      status: backendResponse.status,
      statusText: backendResponse.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("[api-proxy] Backend request failed:", backendUrl, error);
    return NextResponse.json(
      { error: "Backend unavailable" },
      { status: 502 }
    );
  }
}
