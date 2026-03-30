import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.NEXT_PUBLIC_BASE_URL ||
  "http://localhost:5000";

/**
 * Stream review voice audio for guest share links. Private B2 URLs are not
 * playable in <audio>; this proxies through the backend with share-token auth.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const url = searchParams.get("url");
    const projectId = searchParams.get("projectId");
    const fileId = searchParams.get("fileId");
    const shareToken = searchParams.get("shareToken");
    if (!url || !projectId || !fileId || !shareToken) {
      return NextResponse.json(
        { error: "Missing url, projectId, fileId, or shareToken" },
        { status: 400 },
      );
    }

    const base = BACKEND_URL.replace(/\/$/, "").replace(/\/api$/, "");
    const backendUrl = `${base}/api/projects/${encodeURIComponent(projectId)}/drive/files/${encodeURIComponent(fileId)}/reviews/guest/voice-file-proxy?url=${encodeURIComponent(url)}`;

    const res = await fetch(backendUrl, {
      method: "GET",
      headers: {
        "x-review-share-token": shareToken,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json(
        { error: text || `Backend returned ${res.status}` },
        { status: res.status === 403 ? 403 : 502 },
      );
    }

    const contentType = res.headers.get("content-type") || "audio/webm";
    const buffer = await res.arrayBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    console.error("[guest-voice-proxy]", error);
    return NextResponse.json({ error: "Proxy failed" }, { status: 500 });
  }
}
