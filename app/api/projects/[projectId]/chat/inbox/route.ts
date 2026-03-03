import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";

const BACKEND_BASE =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.NEXT_PUBLIC_BASE_URL ||
  "http://localhost:5000";

function getBackendUrl(): string {
  return BACKEND_BASE.replace(/\/$/, "").replace(/\/api$/, "");
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;

    let user: { id: string } | null = null;
    let accessToken: string | null = null;
    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");

    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "").trim();
      try {
        const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
        const supabaseClient = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        const {
          data: { user: tokenUser },
          error: tokenError,
        } = await supabaseClient.auth.getUser(token);
        if (!tokenError && tokenUser) {
          user = tokenUser;
          accessToken = token;
        }
      } catch {
        // ignore
      }
    }

    if (!user) {
      const supabase = await createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      user = session.user;
      accessToken = session.access_token ?? null;
    }

    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;

    const status = request.nextUrl.searchParams.get("status") ?? "";
    const backendUrl = `${getBackendUrl()}/api/projects/${projectId}/chat/inbox${status ? `?status=${encodeURIComponent(status)}` : ""}`;
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (accessToken) {
      headers["Authorization"] = `Bearer ${accessToken}`;
    }

    const res = await fetch(backendUrl, { method: "GET", headers });
    const body = await res.text();
    if (!res.ok) {
      return NextResponse.json({ items: [] }, { status: 200 });
    }
    return new NextResponse(body, {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[Chat inbox GET] Error:", error);
    return NextResponse.json({ items: [] }, { status: 200 });
  }
}
