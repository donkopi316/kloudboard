import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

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

  const isOwner = project.user_id === user.id;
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

    // Try to use service client, fall back to regular client if service role key is not available
    let db;
    try {
      db = createServiceClient();
    } catch (clientError) {
      console.warn("Service client not available, using regular client:", clientError);
      // Fall back to regular client
      db = await createClient();
    }

    const { data: videos, error } = await db
      .from("videos")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });

    if (error) {
      const errorMsg = typeof error.message === "string" ? error.message : "";
      const missingTable = error.code === "42P01" || errorMsg.includes("does not exist") || errorMsg.includes("relation");
      
      if (missingTable) {
        // Table doesn't exist yet - return empty array so UI doesn't break
        console.warn("Videos table may not exist yet:", error.message);
        return NextResponse.json({ videos: [] });
      }

      // RLS or permission errors - return empty array gracefully
      if (error.code === "42501" || errorMsg.includes("permission") || errorMsg.includes("RLS")) {
        console.warn("Videos fetch failed due to permissions:", error.message);
        return NextResponse.json({ videos: [] });
      }

      console.error("Error fetching videos:", error);
      return NextResponse.json(
        { error: error.message || "Failed to fetch videos" },
        { status: 500 }
      );
    }

    // Fetch assignees for all videos
    let assigneesMap: Record<string, any[]> = {};
    if (videos && videos.length > 0) {
      try {
        const videoIds = videos.map((v: any) => v.id);
        const { data: allAssignees } = await db
          .from("video_assignees")
          .select("id, video_id, user_id, created_at")
          .in("video_id", videoIds);

        if (allAssignees && allAssignees.length > 0) {
          // Get unique user IDs
          const userIds = [...new Set(allAssignees.map((a: any) => a.user_id))];
          
          // Fetch user details - try users table first, then profiles as fallback
          let usersById: Record<string, any> = {};
          try {
            const { data: users, error: usersError } = await db
              .from("users")
              .select("id, email, full_name, avatar_url")
              .in("id", userIds);
            
            if (!usersError && users && users.length > 0) {
              usersById = users.reduce((acc: any, u: any) => {
                acc[u.id] = u;
                return acc;
              }, {});
            } else if (usersError) {
              console.warn("Users table query failed, trying profiles:", usersError.message);
              // Try profiles table as fallback
              const { data: profiles } = await db
                .from("profiles")
                .select("id, email, full_name, avatar_url")
                .in("id", userIds);
              if (profiles) {
                usersById = profiles.reduce((acc: any, u: any) => {
                  acc[u.id] = u;
                  return acc;
                }, {});
              }
            }
          } catch (usersError) {
            console.warn("Failed to fetch user details:", usersError);
          }

          // Group assignees by video_id with user details
          for (const assignee of allAssignees) {
            if (!assigneesMap[assignee.video_id]) {
              assigneesMap[assignee.video_id] = [];
            }
            assigneesMap[assignee.video_id].push({
              ...assignee,
              user: usersById[assignee.user_id] || null,
            });
          }
        }
      } catch (assigneesError) {
        // Assignees table might not exist yet - that's OK
        console.warn("Could not fetch assignees (table may not exist):", assigneesError);
      }
    }

    // Ensure videos have required default properties
    const videosWithDefaults = (videos || []).map((video: any) => ({
      ...video,
      checklist_stats: video.checklist_stats || { total: 0, completed: 0 },
      attachments: video.attachments || [],
      financial_summary: video.financial_summary || { income: 0, expenses: 0, net: 0 },
      assignees: assigneesMap[video.id] || [],
    }));

    return NextResponse.json({ videos: videosWithDefaults });
  } catch (err) {
    console.error("GET videos error:", err);
    // Return empty array on unexpected errors so UI doesn't break
    return NextResponse.json({ videos: [] });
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

    // Get the authenticated user
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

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

    // For writes, we need the service client to bypass RLS
    let serviceClient;
    try {
      serviceClient = createServiceClient();
    } catch (clientError) {
      console.error("Service client required for creating videos:", clientError);
      return NextResponse.json(
        { 
          error: "Service unavailable. Please set SUPABASE_SERVICE_ROLE_KEY in your .env.local file. " +
                 "Get it from Supabase Dashboard → Settings → API → service_role key."
        },
        { status: 503 }
      );
    }

    // Use regular client for reading stages (if needed)
    if (!status) {
      const { data: stages } = await supabase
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
      const errorMsg = typeof insertError.message === "string" ? insertError.message : "";
      const isRLSError = insertError.code === "42501" || errorMsg.includes("row-level security") || errorMsg.includes("RLS");
      
      if (isRLSError) {
        console.error("RLS error creating video:", insertError);
        return NextResponse.json(
          { 
            error: "Permission denied. Please set SUPABASE_SERVICE_ROLE_KEY in your .env.local file. " +
                   "Get it from Supabase Dashboard → Settings → API → service_role key. " +
                   "Alternatively, check your RLS policies for the videos table."
          },
          { status: 403 }
        );
      }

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
