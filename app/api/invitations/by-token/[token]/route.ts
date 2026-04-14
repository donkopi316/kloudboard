import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const backendBase = (
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000"
).replace(/\/+$/, "").replace(/\/api\/?$/, "");

/**
 * Public proxy to backend GET invitation by token (no auth).
 * Used by the invite page to show project name and role before login.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const res = await fetch(
      `${backendBase}/api/invitations/by-token/${encodeURIComponent(token)}`,
      { method: "GET", headers: { "Content-Type": "application/json" } }
    );
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    console.error("[invitations by-token] proxy error:", e);
    return NextResponse.json(
      { error: "Failed to load invitation" },
      { status: 500 }
    );
  }
}
