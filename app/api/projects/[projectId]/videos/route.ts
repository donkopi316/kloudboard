import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { type B2Bucket, getSignedDownloadUrl, getPublicUrl } from "@/lib/b2/client";

const SUPABASE_VIDEO_ATTACHMENTS_BUCKET = "video-attachments";
const SIGNED_URL_EXPIRY = 86400;

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

async function ensureAuthAndProjectAccess(
  request: NextRequest,
  projectId: string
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

  const { data: project } = await supabase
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
  const { data: membership } = await supabase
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
    const { data: videos, error } = await serviceClient
      .from("videos")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching videos:", error);
      return NextResponse.json(
        { error: error.message || "Failed to fetch videos" },
        { status: 500 }
      );
    }

    const allVideos = videos || [];

    // Fetch attachments for all videos
    const videoIds = allVideos.map((v: any) => v.id);
    if (videoIds.length > 0) {
      try {
        const { data: attachmentRows } = await serviceClient
          .from("video_attachments")
          .select("id, video_id, name, storage_bucket, storage_key, file_type, file_size, is_cover, created_at")
          .in("video_id", videoIds);

        if (attachmentRows && attachmentRows.length > 0) {
          const attachmentsWithUrls = await Promise.all(
            attachmentRows.map(async (row) => {
              let file_url = "";
              try {
                if (row.storage_bucket === SUPABASE_VIDEO_ATTACHMENTS_BUCKET) {
                  const { data: signed } = await serviceClient.storage
                    .from(SUPABASE_VIDEO_ATTACHMENTS_BUCKET)
                    .createSignedUrl(row.storage_key, SIGNED_URL_EXPIRY);
                  file_url = signed?.signedUrl ?? "";
                } else {
                  try {
                    file_url = await getSignedDownloadUrl(
                      row.storage_bucket as B2Bucket,
                      row.storage_key,
                      SIGNED_URL_EXPIRY
                    );
                  } catch {
                    file_url = getPublicUrl(row.storage_bucket as B2Bucket, row.storage_key);
                  }
                }
              } catch {
                // URL generation failed — card will fall back to proxy route
              }
              return {
                id: row.id,
                video_id: row.video_id,
                name: row.name,
                file_url,
                file_type: row.file_type ?? undefined,
                file_size: row.file_size ?? undefined,
                is_cover: row.is_cover,
                created_at: row.created_at,
              };
            })
          );

          // Group by video_id
          const byVideo = new Map<string, typeof attachmentsWithUrls>();
          for (const att of attachmentsWithUrls) {
            if (!byVideo.has(att.video_id)) byVideo.set(att.video_id, []);
            byVideo.get(att.video_id)!.push(att);
          }

          for (const video of allVideos as any[]) {
            video.attachments = byVideo.get(video.id) || [];
          }
        }
      } catch (e) {
        // Attachments table may not exist — continue without them
        console.warn("Failed to fetch video attachments for list:", e);
      }

      // Fetch labels for all videos
      try {
        const { data: labelRows } = await serviceClient
          .from("video_labels")
          .select("id, video_id, label_id, created_at")
          .in("video_id", videoIds);

        if (labelRows && labelRows.length > 0) {
          // Fetch all referenced project labels
          const labelIds = [...new Set(labelRows.map((r) => r.label_id))];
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
      } catch (e) {
        console.warn("Failed to fetch video labels for list:", e);
      }

      // Fetch assignees for all videos
      try {
        const { data: assigneeRows } = await serviceClient
          .from("video_assignees")
          .select("id, video_id, user_id, created_at")
          .in("video_id", videoIds);

        if (assigneeRows && assigneeRows.length > 0) {
          // Collect unique user IDs to fetch profiles
          const userIds = [...new Set(assigneeRows.map((a) => a.user_id))];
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
      } catch (e) {
        console.warn("Failed to fetch video assignees for list:", e);
      }

      // Fetch comment counts for all videos
      try {
        const { data: commentCounts } = await serviceClient
          .from("video_comments")
          .select("video_id")
          .in("video_id", videoIds);

        if (commentCounts && commentCounts.length > 0) {
          const countByVideo = new Map<string, number>();
          for (const row of commentCounts) {
            countByVideo.set(row.video_id, (countByVideo.get(row.video_id) || 0) + 1);
          }
          for (const video of allVideos as any[]) {
            video.comment_count = countByVideo.get(video.id) || 0;
          }
        }
      } catch (e) {
        console.warn("Failed to fetch video comment counts for list:", e);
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

    const insertPayload: Record<string, unknown> = {
      project_id: projectId,
      title,
      description,
      status: status || "add",
    };
    if (template_id) insertPayload.template_id = template_id;
    if (due_date) insertPayload.due_date = due_date;

    const { data: video, error: insertError } = await serviceClient
      .from("videos")
      .insert(insertPayload)
      .select()
      .single();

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
