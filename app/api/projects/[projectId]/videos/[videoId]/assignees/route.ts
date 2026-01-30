import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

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

/** Get Supabase client that runs as the authenticated user (for RLS). Uses token from request or cookies. */
async function getUserClient(request: NextRequest): Promise<Awaited<ReturnType<typeof createClient>> | null> {
  const authHeader = request.headers.get("authorization");
  let token: string | null = authHeader?.startsWith("Bearer ") ? authHeader.replace("Bearer ", "").trim() : null;
  if (!token) {
    const supabase = await createClient();
    const { data: { session } } = await supabase.auth.getSession();
    token = session?.access_token ?? null;
  }
  if (!token) return null;
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } } }
  );
}

async function ensureProjectMember(projectId: string, request: NextRequest) {
  const supabase = await createClient();
  let user = null;
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const client = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user: u }, error } = await client.auth.getUser(token);
      if (!error && u) user = u;
    } catch { }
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

type DbClient = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createServiceClient>;

async function getDbForWrite(
  request: NextRequest,
  projectId: string,
  videoId: string
): Promise<DbClient | null> {
  const service = getServiceClientIfAvailable();
  if (service) {
    const { data } = await service
      .from("videos")
      .select("id")
      .eq("id", videoId)
      .eq("project_id", projectId)
      .single();
    if (data) return service;
  }
  const userClient = await getUserClient(request);
  if (!userClient) return null;
  const { data } = await userClient
    .from("videos")
    .select("id")
    .eq("id", videoId)
    .eq("project_id", projectId)
    .single();
  return data ? userClient : null;
}

async function getDbForRead(projectId: string, videoId: string): Promise<DbClient | null> {
  const service = getServiceClientIfAvailable();
  if (service) {
    const { data } = await service.from("videos").select("id").eq("id", videoId).eq("project_id", projectId).single();
    if (data) return service;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("videos").select("id").eq("id", videoId).eq("project_id", projectId).single();
  return data ? supabase : null;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    const db = await getDbForRead(projectId, videoId);
    if (!db) return NextResponse.json({ error: "Video not found" }, { status: 404 });

    const { data: rows, error } = await db
      .from("video_assignees")
      .select("id, video_id, user_id, created_at")
      .eq("video_id", videoId);

    if (error) {
      console.warn("Video assignees fetch failed (table may be missing):", error.message);
      return NextResponse.json([]);
    }

    const list = rows ?? [];
    if (list.length === 0) return NextResponse.json([]);

    const userIds = [...new Set(list.map((r: { user_id: string }) => r.user_id))];
    const { data: users } = await db
      .from("users")
      .select("id, email, full_name, avatar_url")
      .in("id", userIds);

    const userMap = new Map((users ?? []).map((u: { id: string; email?: string; full_name?: string | null; avatar_url?: string | null }) => [u.id, u]));

    const assignees = list.map((r: { id: string; video_id: string; user_id: string; created_at: string }) => ({
      id: r.id,
      video_id: r.video_id,
      user_id: r.user_id,
      assigned_at: r.created_at,
      user: userMap.get(r.user_id)
        ? {
          id: r.user_id,
          email: userMap.get(r.user_id)?.email ?? "",
          full_name: userMap.get(r.user_id)?.full_name ?? undefined,
          avatar_url: userMap.get(r.user_id)?.avatar_url ?? undefined,
        }
        : undefined,
    }));

    return NextResponse.json(assignees);
  } catch (e) {
    console.warn("Assignees GET error:", e);
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => ({}));
    const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";
    if (!userId) {
      return NextResponse.json({ error: "user_id is required" }, { status: 400 });
    }

    const db = await getDbForWrite(request, projectId, videoId);
    if (!db) {
      return NextResponse.json(
        { error: "Video not found or not authorized. Ensure you are signed in and send Authorization: Bearer <token> if using RLS." },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();
    const { data: row, error } = await db
      .from("video_assignees")
      .insert({ video_id: videoId, user_id: userId })
      .select("id, video_id, user_id, created_at")
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "User is already assigned" }, { status: 409 });
      }
      const msg = (error as { message?: string }).message ?? String(error);
      console.warn("Video assignee insert failed:", msg);
      return NextResponse.json(
        { error: "Failed to add assignee", details: msg },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        id: row?.id ?? crypto.randomUUID(),
        video_id: videoId,
        user_id: userId,
        assigned_at: row?.created_at ?? now,
      },
      { status: 201 }
    );
  } catch (e) {
    console.warn("Assignees POST error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");
    if (!userId) {
      return NextResponse.json({ error: "userId query is required" }, { status: 400 });
    }

    const db = await getDbForWrite(request, projectId, videoId);
    if (!db) {
      return NextResponse.json(
        { error: "Video not found or not authorized. Ensure you are signed in and send Authorization: Bearer <token> if using RLS." },
        { status: 404 }
      );
    }

    const { error } = await db
      .from("video_assignees")
      .delete()
      .eq("video_id", videoId)
      .eq("user_id", userId);

    if (error) {
      const msg = (error as { message?: string }).message ?? String(error);
      console.warn("Video assignee delete failed:", msg);
      return NextResponse.json(
        { error: "Failed to remove assignee", details: msg },
        { status: 500 }
      );
    }

    return new NextResponse(null, { status: 204 });
  } catch (e) {
    console.warn("Assignees DELETE error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
