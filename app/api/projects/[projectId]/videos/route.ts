import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

async function ensureAuthAndProjectAccess(
  request: NextRequest,
  projectId: string,
): Promise<{ error: NextResponse } | null> {
  const supabase = await createClient();
  let user = null;
  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user: tokenUser }, error: tokenError } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser) user = tokenUser;
    } catch {
      /* ignore */
    }
  }

  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) {
      return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    }
    user = cookieUser;
  }

  // Use service client to bypass RLS — the user is already authenticated at this point.
  // Cookie-based client can fail when RLS on the projects table restricts reads to owners only.
  const service = createServiceClient();

  const { data: project } = await service
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (!project) {
    return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  }

  const isOwner =
    !!project.user_id &&
    !!user.id &&
    String(project.user_id).toLowerCase().trim() === String(user.id).toLowerCase().trim();
  const { data: membership } = await service
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!isOwner && !membership) {
    return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  }

  return null;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const access = await ensureAuthAndProjectAccess(request, projectId);
    if (access?.error) return access.error;

    const serviceClient = createServiceClient();
    const boardId = request.nextUrl.searchParams.get("board_id");
    const limitParam = request.nextUrl.searchParams.get("limit");
    const limit =
      limitParam != null && !Number.isNaN(Number(limitParam))
        ? Math.min(1000, Math.max(1, Number(limitParam)))
        : null;

    let videos: any[] | null = null;
    let error: any = null;

    // Try with board_id filter first; fall back to unfiltered if column doesn't exist yet
    if (boardId) {
      let query = serviceClient
        .from("videos")
        .select(
          "id, project_id, board_id, template_id, title, description, status, script_id, video_url, thumbnail_url, publish_date, custom_fields, order_index, due_date, is_archived, archived_at, completed_at, cover_image_url, created_at, updated_at",
        )
        .eq("project_id", projectId)
        .or(`board_id.eq.${boardId},board_id.is.null`)
        .order("status")
        .order("order_index", { ascending: true })
        .order("created_at", { ascending: false });

      if (limit) {
        query = query.limit(limit);
      }

      const result = await query;

      if (result.error && result.error.message?.includes("board_id")) {
        // board_id column doesn't exist yet — fall back to unfiltered
        const fallback = await serviceClient
          .from("videos")
          .select("*")
          .eq("project_id", projectId)
          .order("status")
          .order("order_index", { ascending: true })
          .order("created_at", { ascending: false });
        videos = fallback.data;
        error = fallback.error;
      } else {
        videos = result.data;
        error = result.error;
      }
    } else {
      let query = serviceClient
        .from("videos")
        .select(
          "id, project_id, board_id, template_id, title, description, status, script_id, video_url, thumbnail_url, publish_date, custom_fields, order_index, due_date, is_archived, archived_at, completed_at, cover_image_url, created_at, updated_at",
        )
        .eq("project_id", projectId)
        .order("status")
        .order("order_index", { ascending: true })
        .order("created_at", { ascending: false });

      if (limit) {
        query = query.limit(limit);
      }

      const result = await query;
      videos = result.data;
      error = result.error;
    }

    if (error) {
      console.error("Error fetching videos:", error);
      return NextResponse.json(
        { error: error.message || "Failed to fetch videos" },
        { status: 500 }
      );
    }

    const allVideos = videos || [];
    const videoIds = allVideos.map((v: any) => v.id);

    if (videoIds.length > 0) {
      // Run all list enrichment queries in parallel (no signed URLs in list — cards load thumbnails via proxy by id).
      const [attachmentRows, labelRows, assigneeRows, commentCounts] = await Promise.all([
        serviceClient
          .from("video_attachments")
          .select("id, video_id, name, storage_bucket, storage_key, file_type, file_size, is_cover, created_at")
          .in("video_id", videoIds)
          .then((r) => (r.data ?? [])),
        serviceClient
          .from("video_labels")
          .select("id, video_id, label_id, created_at")
          .in("video_id", videoIds)
          .then((r) => (r.data ?? [])),
        serviceClient
          .from("video_assignees")
          .select("id, video_id, user_id, created_at")
          .in("video_id", videoIds)
          .then((r) => (r.data ?? [])),
        serviceClient
          .from("video_comments")
          .select("video_id")
          .in("video_id", videoIds)
          .then((r) => (r.data ?? [])),
      ]);

      // Attachments: return metadata only; thumbnails load via /attachments/:id/image.
      // Always set `attachments` + `attachment_count` so clients never see `undefined` and
      // can show the paperclip count without per-card fetches.
      const attachmentsByVideo = new Map<string, any[]>();
      for (const row of attachmentRows) {
        if (!attachmentsByVideo.has(row.video_id)) attachmentsByVideo.set(row.video_id, []);
        attachmentsByVideo.get(row.video_id)!.push({
          id: row.id,
          video_id: row.video_id,
          name: row.name,
          file_url: "",
          file_type: row.file_type ?? undefined,
          file_size: row.file_size ?? undefined,
          is_cover: row.is_cover,
          created_at: row.created_at,
        });
      }
      for (const video of allVideos as any[]) {
        const att = attachmentsByVideo.get(video.id) || [];
        video.attachments = att;
        video.attachment_count = att.length;
      }

      // Labels
      if (labelRows.length > 0) {
        const labelIds = [...new Set(labelRows.map((r: any) => r.label_id))];
        const { data: projectLabels } = await serviceClient
          .from("project_labels")
          .select("id, name, color")
          .in("id", labelIds);
        const labelMap = new Map<string, any>();
        if (projectLabels) {
          for (const l of projectLabels) {
            labelMap.set(l.id, l);
          }
        }
        const labelsByVideo = new Map<string, any[]>();
        for (const row of labelRows) {
          if (!labelsByVideo.has(row.video_id)) labelsByVideo.set(row.video_id, []);
          labelsByVideo.get(row.video_id)!.push({
            id: row.id,
            video_id: row.video_id,
            label_id: row.label_id,
            created_at: row.created_at,
            label: labelMap.get(row.label_id) || null,
          });
        }
        for (const video of allVideos as any[]) {
          video.labels = labelsByVideo.get(video.id) || [];
        }
      }

      // Assignees
      if (assigneeRows.length > 0) {
        const userIds = [...new Set(assigneeRows.map((a: any) => a.user_id))];
        const { data: users } = await serviceClient
          .from("users")
          .select("id, email, full_name, avatar_url")
          .in("id", userIds);
        const userMap = new Map<string, any>();
        if (users) {
          for (const u of users) {
            userMap.set(u.id, u);
          }
        }
        const assigneesByVideo = new Map<string, any[]>();
        for (const row of assigneeRows) {
          if (!assigneesByVideo.has(row.video_id)) assigneesByVideo.set(row.video_id, []);
          const user = userMap.get(row.user_id);
          assigneesByVideo.get(row.video_id)!.push({
            id: row.id,
            video_id: row.video_id,
            user_id: row.user_id,
            assigned_at: row.created_at,
            user: user ? {
              id: user.id,
              email: user.email,
              full_name: user.full_name,
              avatar_url: user.avatar_url,
            } : undefined,
          });
        }
        for (const video of allVideos as any[]) {
          video.assignees = assigneesByVideo.get(video.id) || [];
        }
      }

      // Comment counts
      if (commentCounts.length > 0) {
        const countByVideo = new Map<string, number>();
        for (const row of commentCounts) {
          countByVideo.set(row.video_id, (countByVideo.get(row.video_id) || 0) + 1);
        }
        for (const video of allVideos as any[]) {
          video.comment_count = countByVideo.get(video.id) || 0;
        }
      }
    }

    return NextResponse.json({ videos: allVideos });
  } catch (err) {
    console.error("GET videos error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId } = await context.params;
    const access = await ensureAuthAndProjectAccess(request, projectId);
    if (access?.error) return access.error;

    const body = await request.json().catch(() => ({}));
    const title = body.title?.trim();
    const description = body.description?.trim() || null;
    let status = body.status?.trim() || null;
    const template_id = body.template_id || null;
    const due_date = body.due_date || null;
    const board_id = body.board_id || null;

    if (!title) {
      return NextResponse.json(
        { error: "Title is required" },
        { status: 400 }
      );
    }

    const serviceClient = createServiceClient();

    if (!status) {
      const { data: stages } = await serviceClient
        .from("kanban_stages")
        .select("name")
        .eq("project_id", projectId)
        .order("order_index", { ascending: true })
        .limit(1);
      status = stages?.[0]?.name || null;
    }

    const finalStatus = status || "add";
    const { data: maxRow } = await serviceClient
      .from("videos")
      .select("order_index")
      .eq("project_id", projectId)
      .eq("status", finalStatus)
      .order("order_index", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextOrderIndex =
      maxRow?.order_index != null && typeof maxRow.order_index === "number"
        ? maxRow.order_index + 1
        : 0;

    const insertPayload: Record<string, unknown> = {
      project_id: projectId,
      title,
      description,
      status: finalStatus,
      order_index: nextOrderIndex,
    };
    if (template_id) insertPayload.template_id = template_id;
    if (due_date) insertPayload.due_date = due_date;
    if (board_id) insertPayload.board_id = board_id;

    let video: any = null;
    let insertError: any = null;

    const result = await serviceClient
      .from("videos")
      .insert(insertPayload)
      .select()
      .single();

    if (result.error && board_id && result.error.message?.includes("board_id")) {
      // board_id column doesn't exist yet — retry without it
      delete insertPayload.board_id;
      const retry = await serviceClient
        .from("videos")
        .insert(insertPayload)
        .select()
        .single();
      video = retry.data;
      insertError = retry.error;
    } else {
      video = result.data;
      insertError = result.error;
    }

    if (insertError) {
      console.error("Error creating video:", insertError);
      return NextResponse.json(
        { error: insertError.message || "Failed to create video" },
        { status: 500 }
      );
    }

    return NextResponse.json({ video }, { status: 201 });
  } catch (error: unknown) {
    console.error("Error in POST videos API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
