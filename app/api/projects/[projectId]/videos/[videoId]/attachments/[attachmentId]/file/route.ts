import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

const BACKEND_BASE =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:5000";

function getBackendUrl(): string {
  return BACKEND_BASE.replace(/\/$/, "").replace(/\/api\/?$/, "");
}

const FORWARD_RESPONSE_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "etag",
  "accept-ranges",
  "cache-control",
  "content-disposition",
] as const;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string; videoId: string; attachmentId: string }> }
) {
  const { projectId, videoId, attachmentId } = await params;
  let authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
  if (!authHeader) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll() {},
        },
      }
    );
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      authHeader = `Bearer ${session.access_token}`;
    }
  }

  if (!authHeader?.startsWith("Bearer ")) {
    return new NextResponse(null, { status: 401 });
  }

  const base = getBackendUrl();
  const backendUrl = `${base}/api/projects/${projectId}/videos/${videoId}/attachments/${attachmentId}/file`;

  const headers: Record<string, string> = {
    Authorization: authHeader,
  };
  const range = request.headers.get("range");
  if (range) {
    headers["Range"] = range;
  }
  const ifRange = request.headers.get("if-range");
  if (ifRange) {
    headers["If-Range"] = ifRange;
  }

  try {
    const res = await fetch(backendUrl, {
      headers,
      cache: "no-store",
    });

    const out = new Headers();
    for (const name of FORWARD_RESPONSE_HEADERS) {
      const v = res.headers.get(name);
      if (v) {
        out.set(name, v);
      }
    }
    if (!out.has("cache-control")) {
      out.set("Cache-Control", "private, max-age=300");
    }
    if (!out.has("accept-ranges")) {
      out.set("Accept-Ranges", "bytes");
    }

    return new NextResponse(res.body, {
      status: res.status,
      headers: out,
    });
  } catch (error) {
    console.error("[attachment-file] Proxy error:", error);
    return new NextResponse(null, { status: 502 });
  }
}
