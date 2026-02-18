import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const backendBase =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://localhost:5000";

/**
 * Proxy to backend waitlist count. Returns a fallback when the backend is
 * unreachable (e.g. not running) to avoid "Failed to proxy" / ECONNRESET errors.
 */
export async function GET() {
  try {
    const res = await fetch(`${backendBase}/api/waitlist-count`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    const data = await res.json().catch(() => ({ count: 0 }));
    return NextResponse.json(
      typeof data?.count === "number" ? data : { count: 0 },
      { status: 200 }
    );
  } catch (e) {
    // Backend down or connection reset: return fallback so the page still works
    return NextResponse.json({ count: 0 }, { status: 200 });
  }
}
