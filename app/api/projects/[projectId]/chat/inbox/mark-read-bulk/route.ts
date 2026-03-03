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

export async function POST(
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

    const backendUrl = `${getBackendUrl()}/api/projects/${projectId}/chat/inbox/mark-read-bulk`;
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (accessToken) {
      headers["Authorization"] = `Bearer ${accessToken}`;
    }

    const body = await request.text();
    const res = await fetch(backendUrl, { method: "POST", headers, body });
    if (!res.ok) {
      return NextResponse.json({ success: true }, { status: 200 });
    }
    const text = await res.text();
    return new NextResponse(text, {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[Chat inbox mark-read-bulk POST] Error:", error);
    return NextResponse.json({ success: true }, { status: 200 });
  }
}
