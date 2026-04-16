import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

function getServiceClientIfAvailable(): ReturnType<typeof createServiceClient> | null {
  try {
    return createServiceClient();
  } catch {
    return null;
  }
}

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string }>;
}

type AuthResult =
  | { error: NextResponse }
  | { user: { id: string; email?: string; user_metadata?: { full_name?: string } } };

async function ensureProjectMember(projectId: string, request: NextRequest): Promise<AuthResult> {
  const supabase = await createClient();
  let user: { id: string; email?: string; user_metadata?: { full_name?: string } } | null = null;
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
  return { user };
}

async function ensureVideoInProject(
  projectId: string,
  videoId: string,
  supabase: Awaited<ReturnType<typeof createClient>>
) {
  const { data: video } = await supabase
    .from("videos")
    .select("id")
    .eq("id", videoId)
    .eq("project_id", projectId)
    .single();
  return !!video;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if ("error" in auth) return auth.error;

    const supabase = await createClient();
    let db: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createServiceClient> = supabase;

    let videoInProject = await ensureVideoInProject(projectId, videoId, supabase);
    if (!videoInProject) {
      const svc = getServiceClientIfAvailable();
      if (svc && (await ensureVideoInProject(projectId, videoId, svc))) {
        videoInProject = true;
        db = svc;
      }
    }
    if (!videoInProject) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const commentCols =
      "id, video_id, user_id, parent_id, content, created_at, updated_at";
    const { data: rows, error } = await db
      .from("video_comments")
      .select(commentCols)
      .eq("video_id", videoId)
      .order("created_at", { ascending: true });

    if (error) {
      const msg = (error as { message?: string }).message ?? "Failed to fetch comments";
      const svc = getServiceClientIfAvailable();
      if (svc) {
        const fallback = await svc
          .from("video_comments")
          .select(commentCols)
          .eq("video_id", videoId)
          .order("created_at", { ascending: true });
        if (!fallback.error && fallback.data != null) {
          const rows = fallback.data;
          const userIds = [...new Set(rows.map((r: { user_id: string }) => r.user_id))];
          let userMap: Record<string, { id: string; email?: string; full_name?: string }> = {};
          if (userIds.length > 0) {
            const { data: users } = await svc.from("users").select("id, email, full_name").in("id", userIds);
            if (users) for (const u of users) userMap[u.id] = u;
          }
          const comments = rows.map((r: Record<string, unknown>) => ({
            id: r.id,
            video_id: r.video_id,
            user_id: r.user_id,
            parent_id: (r as { parent_id?: string | null }).parent_id ?? null,
            content: r.content,
            is_edited: false,
            created_at: r.created_at,
            updated_at: r.updated_at,
            user: userMap[r.user_id as string]
              ? { id: r.user_id, email: userMap[r.user_id as string].email, full_name: userMap[r.user_id as string].full_name }
              : undefined,
          }));
          return NextResponse.json(comments);
        }
      }
      // Don't 500: return empty list so Comments tab loads; run add_video_comments_rls.sql to fix RLS
      return NextResponse.json([]);
    }

    const userIds = [...new Set((rows ?? []).map((r: { user_id: string }) => r.user_id))];
    let userMap: Record<string, { id: string; email?: string; full_name?: string; avatar_url?: string }> = {};
    if (userIds.length > 0) {
      const { data: users } = await db.from("users").select("id, email, full_name, avatar_url").in("id", userIds);
      if (users) for (const u of users) userMap[u.id] = u;
    }
    const comments = (rows ?? []).map((r: Record<string, unknown>) => ({
      id: r.id,
      video_id: r.video_id,
      user_id: r.user_id,
      parent_id: (r as { parent_id?: string | null }).parent_id ?? null,
      content: r.content,
      is_edited: r.is_edited ?? false,
      edited_at: (r as { edited_at?: string | null }).edited_at ?? null,
      created_at: r.created_at,
      updated_at: r.updated_at,
      user: userMap[r.user_id as string]
        ? { id: r.user_id, email: userMap[r.user_id as string].email, full_name: userMap[r.user_id as string].full_name, avatar_url: userMap[r.user_id as string].avatar_url }
        : undefined,
    }));
    return NextResponse.json(comments);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Internal server error";
    console.error("Error in GET comments API:", e);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if ("error" in auth) return auth.error;
    const supabase = await createClient();
    let videoInProject = await ensureVideoInProject(projectId, videoId, supabase);
    if (!videoInProject) {
      const svc = getServiceClientIfAvailable();
      if (svc) videoInProject = await ensureVideoInProject(projectId, videoId, svc);
    }
    if (!videoInProject) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }
    const body = await request.json().catch(() => ({}));
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    if (!content) {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }
    let parentId: string | null = null;
    const rawParent = body?.parent_id;
    const svcForRead = getServiceClientIfAvailable();
    if (rawParent != null && rawParent !== "") {
      const pid = String(rawParent).trim();
      if (!pid) {
        return NextResponse.json({ error: "Invalid parent_id" }, { status: 400 });
      }
      const dbCheck = svcForRead ?? supabase;
      const { data: parentRow, error: pErr } = await dbCheck
        .from("video_comments")
        .select("id, video_id, parent_id")
        .eq("id", pid)
        .eq("video_id", videoId)
        .maybeSingle();
      if (pErr || !parentRow) {
        return NextResponse.json({ error: "Parent comment not found" }, { status: 404 });
      }
      if ((parentRow as { parent_id?: string | null }).parent_id) {
        return NextResponse.json({ error: "Cannot reply to a reply" }, { status: 400 });
      }
      parentId = pid;
    }
    const insertPayload = {
      video_id: videoId,
      user_id: auth.user.id,
      content,
      parent_id: parentId,
    };
    const selectCols =
      "id, video_id, user_id, parent_id, content, created_at, updated_at";
    const user = auth.user;
    // Look up avatar from users table for the response
    let avatarUrl: string | undefined;
    const lookupDb = svcForRead ?? supabase;
    const { data: userRow } = await lookupDb.from("users").select("avatar_url").eq("id", user.id).maybeSingle();
    if (userRow) avatarUrl = (userRow as { avatar_url?: string }).avatar_url ?? undefined;
    const makePayload = (comment: Record<string, unknown>) => ({
      ...comment,
      user: { id: user.id, email: user.email, full_name: user.user_metadata?.full_name, avatar_url: avatarUrl },
    });

    // 1) Try service client first (no RLS when key is set)
    const svc = svcForRead ?? getServiceClientIfAvailable();
    if (svc) {
      const res = await svc
        .from("video_comments")
        .insert(insertPayload)
        .select(selectCols)
        .single();
      if (!res.error && res.data) {
        return NextResponse.json(makePayload(res.data), { status: 201 });
      }
    }

    // 2) User client (needs RLS: add_video_comments_rls.sql)
    const { data: comment, error } = await supabase
      .from("video_comments")
      .insert(insertPayload)
      .select(selectCols)
      .single();
    if (error) {
      console.error("Error creating comment:", error);
      let hint = "Set SUPABASE_SERVICE_ROLE_KEY in .env.local or run add_video_comments_rls.sql in Supabase SQL Editor.";
      const msg = (error as { message?: string }).message || "";
      if (msg.includes("does not exist") || msg.includes("relation")) {
        hint = "Run create_video_comments.sql and add_video_comments_rls.sql in Supabase SQL Editor.";
      }
      return NextResponse.json(
        { error: msg || "Failed to create comment.", hint },
        { status: 500 }
      );
    }
    return NextResponse.json(makePayload(comment!), { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Internal server error";
    console.error("Error in POST comments API:", e);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
