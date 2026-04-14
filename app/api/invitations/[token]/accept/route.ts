import { NextRequest, NextResponse } from "next/server";
import { getPostHogClient } from "@/lib/posthog-server";

export const dynamic = "force-dynamic";

const backendBase = (
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000"
).replace(/\/+$/, "").replace(/\/api\/?$/, "");

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const authHeader = request.headers.get("authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Authorization required" },
        { status: 401 }
      );
    }

    const res = await fetch(
      `${backendBase}/api/invitations/${encodeURIComponent(token)}/accept`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
        },
      }
    );

    const data = await res.json().catch(() => ({}));

    if (res.ok && data?.member?.user_id) {
      const posthog = getPostHogClient();
      posthog.capture({
        distinctId: data.member.user_id,
        event: "invitation_accepted",
        properties: {
          project_id: data.member.project_id,
          role_type: data.member.role_tier,
        },
      });
    }

    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    console.error("[invitations accept] proxy error:", e);
    return NextResponse.json(
      { error: "Failed to accept invitation" },
      { status: 500 }
    );
  }
}
