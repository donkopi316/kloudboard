import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

const BACKEND_BASE =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://localhost:5000";

function getBackendUrl(): string {
  return BACKEND_BASE.replace(/\/$/, "").replace(/\/api\/?$/, "");
}

export async function GET(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ projectId: string; channelId: string; messageId: string }>;
  }
) {
  const { projectId, channelId, messageId } = await params;
  let authHeader =
    request.headers.get("authorization") ||
    request.headers.get("Authorization");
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
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      authHeader = `Bearer ${session.access_token}`;
    }
  }
  const base = getBackendUrl();
  const backendUrl = `${base}/api/projects/${projectId}/chat/channels/${channelId}/attachments/${messageId}/download`;

  const headers: HeadersInit = {};
  if (authHeader?.startsWith("Bearer ")) {
    headers["Authorization"] = authHeader;
  }

  try {
    const res = await fetch(backendUrl, {
      headers,
      cache: "no-store",
    });

    if (!res.ok) {
      return new NextResponse(null, { status: res.status });
    }

    const blob = await res.blob();
    const contentType = res.headers.get("content-type") || "application/octet-stream";
    const contentDisposition = res.headers.get("content-disposition") || "attachment";

    return new NextResponse(blob, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": contentDisposition,
      },
    });
  } catch (error) {
    console.error("[chat-attachment-download] Proxy error:", error);
    return new NextResponse(null, { status: 502 });
  }
}
