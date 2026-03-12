import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string }>;
}

function getServiceClientIfAvailable(): ReturnType<typeof createServiceClient> | null {
  try {
    if (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY
    )
      return createServiceClient();
  } catch {
    // ignore
  }
  return null;
}

async function ensureProjectMember(projectId: string, request: NextRequest) {
  const supabase = await createClient();
  let user: { id: string } | null = null;
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const client = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user: u }, error } = await client.auth.getUser(token);
      if (!error && u) user = u;
    } catch {}
  }
  if (!user) {
    const { data: { user: cookieUser }, error } = await supabase.auth.getUser();
    if (error || !cookieUser) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    user = cookieUser;
  }
  const { data: project } = await supabase.from("projects").select("user_id").eq("id", projectId).single();
  if (!project) return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  const isOwner = project.user_id === user.id;
  const { data: membership } = await supabase.from("project_members").select("id").eq("project_id", projectId).eq("user_id", user.id).maybeSingle();
  if (!isOwner && !membership) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return {};
}

async function fetchActivityWithUsers(
  db: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createServiceClient>,
  videoId: string
) {
  const activityCols = "id, video_id, user_id, action_type, entity_type, entity_id, details, created_at";
  const { data: rows, error } = await db
    .from("video_activity_logs")
    .select(activityCols)
    .eq("video_id", videoId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) return { rows: null, error };

  const userIds = [...new Set((rows ?? []).map((r: { user_id: string }) => r.user_id))];
  let userMap: Record<string, { id: string; email?: string; full_name?: string; avatar_url?: string }> = {};
  if (userIds.length > 0) {
    const { data: users } = await db.from("users").select("id, email, full_name, avatar_url").in("id", userIds);
    if (users) for (const u of users) userMap[u.id] = u;
  }

  const activity = (rows ?? []).map((r: Record<string, unknown>) => ({
    id: r.id,
    video_id: r.video_id,
    user_id: r.user_id,
    action_type: r.action_type,
    entity_type: r.entity_type,
    entity_id: r.entity_id ?? null,
    details: r.details ?? {},
    created_at: r.created_at,
    user: userMap[r.user_id as string]
      ? {
          id: r.user_id,
          email: userMap[r.user_id as string].email,
          full_name: userMap[r.user_id as string].full_name,
          avatar_url: userMap[r.user_id as string].avatar_url,
        }
      : undefined,
  }));

  return { rows: activity, error: null };
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if ("error" in auth && auth.error) return auth.error;

    const supabase = await createClient();

    // Try with user client first
    const result = await fetchActivityWithUsers(supabase, videoId);

    if (result.error) {
      // Table may not exist or RLS issue - try service client
      const svc = getServiceClientIfAvailable();
      if (svc) {
        const svcResult = await fetchActivityWithUsers(svc, videoId);
        if (!svcResult.error && svcResult.rows) {
          return NextResponse.json({ activity: svcResult.rows });
        }
      }
      // Return empty array if table doesn't exist yet
      return NextResponse.json({ activity: [] });
    }

    return NextResponse.json({ activity: result.rows });
  } catch (e) {
    console.error("Error in GET activity:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
