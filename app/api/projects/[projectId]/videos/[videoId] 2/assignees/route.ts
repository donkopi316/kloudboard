import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string }>;
}

async function ensureAuthAndProjectAccess(
  request: NextRequest,
  projectId: string,
): Promise<{ error: NextResponse } | { userId: string }> {
  const supabase = await createClient();
  let userId: string | null = null;
  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const { data: { user: tokenUser }, error: tokenError } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser?.id) userId = tokenUser.id;
    } catch {
      // Ignore token parsing errors and fall back to cookie auth.
    }
  }

  if (!userId) {
    const { data: { user: cookieUser }, error } = await supabase.auth.getUser();
    if (error || !cookieUser?.id) {
      return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    }
    userId = cookieUser.id;
  }

  const service = createServiceClient();
  const { data: project } = await service
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .maybeSingle();

  if (!project) {
    return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  }

  const isOwner = project.user_id === userId;
  const { data: membership } = await service
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!isOwner && !membership) {
    return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  }

  return { userId };
}

async function ensureVideoInProject(projectId: string, videoId: string) {
  const service = createServiceClient();
  const { data: video } = await service
    .from("videos")
    .select("id")
    .eq("project_id", projectId)
    .eq("id", videoId)
    .maybeSingle();
  return !!video;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const access = await ensureAuthAndProjectAccess(request, projectId);
    if ("error" in access) return access.error;

    const videoExists = await ensureVideoInProject(projectId, videoId);
    if (!videoExists) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const service = createServiceClient();
    const { data: rows, error } = await service
      .from("video_assignees")
      .select("id, video_id, user_id, created_at")
      .eq("video_id", videoId)
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message || "Failed to fetch assignees" }, { status: 500 });
    }

    const userIds = [...new Set((rows || []).map((r) => r.user_id).filter(Boolean))];
    let userMap = new Map<string, { email: string | null; full_name: string | null; avatar_url: string | null }>();
    if (userIds.length > 0) {
      const { data: users } = await service
        .from("users")
        .select("id, email, full_name, avatar_url")
        .in("id", userIds);
      userMap = new Map(
        (users || []).map((u) => [
          u.id,
          {
            email: u.email ?? null,
            full_name: u.full_name ?? null,
            avatar_url: u.avatar_url ?? null,
          },
        ]),
      );
    }

    const assignees = (rows || []).map((r) => ({
      id: r.id,
      video_id: r.video_id,
      user_id: r.user_id,
      assigned_at: r.created_at,
      user: userMap.get(r.user_id),
    }));

    return NextResponse.json({ assignees });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const access = await ensureAuthAndProjectAccess(request, projectId);
    if ("error" in access) return access.error;

    const body = await request.json().catch(() => ({}));
    const userId = typeof body?.userId === "string" ? body.userId : "";
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }

    const videoExists = await ensureVideoInProject(projectId, videoId);
    if (!videoExists) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const service = createServiceClient();

    const [{ data: project }, { data: member }] = await Promise.all([
      service.from("projects").select("user_id").eq("id", projectId).maybeSingle(),
      service
        .from("project_members")
        .select("id")
        .eq("project_id", projectId)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
    const isOwner = project?.user_id === userId;
    if (!isOwner && !member) {
      return NextResponse.json({ error: "User is not a member of this project" }, { status: 400 });
    }

    const { data: existing } = await service
      .from("video_assignees")
      .select("id")
      .eq("video_id", videoId)
      .eq("user_id", userId)
      .maybeSingle();
    if (existing) {
      return NextResponse.json({ error: "User is already assigned to this card." }, { status: 409 });
    }

    const { data: inserted, error: insertError } = await service
      .from("video_assignees")
      .insert({
        video_id: videoId,
        user_id: userId,
      })
      .select("id, video_id, user_id, created_at")
      .single();

    if (insertError) {
      return NextResponse.json({ error: insertError.message || "Failed to add assignee" }, { status: 500 });
    }

    return NextResponse.json(
      {
        assignee: {
          id: inserted.id,
          video_id: inserted.video_id,
          user_id: inserted.user_id,
          assigned_at: inserted.created_at,
        },
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const access = await ensureAuthAndProjectAccess(request, projectId);
    if ("error" in access) return access.error;

    const userId = request.nextUrl.searchParams.get("userId")?.trim();
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }

    const videoExists = await ensureVideoInProject(projectId, videoId);
    if (!videoExists) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const service = createServiceClient();
    const { error } = await service
      .from("video_assignees")
      .delete()
      .eq("video_id", videoId)
      .eq("user_id", userId);

    if (error) {
      return NextResponse.json({ error: error.message || "Failed to remove assignee" }, { status: 500 });
    }

    return new NextResponse(null, { status: 204 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
