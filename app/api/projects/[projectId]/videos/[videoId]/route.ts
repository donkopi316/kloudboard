import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{
    projectId: string;
    videoId: string;
  }>;
}

function getServiceClientIfAvailable(): ReturnType<typeof createServiceClient> | null {
  try {
    if (
      process.env.SUPABASE_SERVICE_ROLE_KEY
    )
      return createServiceClient();
  } catch {
    // ignore
  }
  return null;
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, videoId } = await context.params;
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
        if (!tokenError && tokenUser) {
          user = tokenUser;
        }
      } catch {
        // ignore
      }
    }

    if (!user) {
      const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
      if (authError || !cookieUser) {
        return NextResponse.json(
          { error: "Unauthorized" },
          { status: 401 }
        );
      }
      user = cookieUser;
    }

    const { data: project } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (!project) {
      return NextResponse.json(
        { error: "Project not found" },
        { status: 404 }
      );
    }

    const isOwner = project.user_id === user.id;
    const { data: membership } = await supabase
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!isOwner && !membership) {
      return NextResponse.json(
        { error: "Not a project member" },
        { status: 403 }
      );
    }

    const db = getServiceClientIfAvailable() ?? supabase;
    const { data: video, error: videoError } = await db
      .from("videos")
      .select("*")
      .eq("id", videoId)
      .eq("project_id", projectId)
      .single();

    if (videoError || !video) {
      return NextResponse.json(
        { error: "Video not found" },
        { status: 404 }
      );
    }

    let checklist_items: Array<Record<string, unknown>> = [];
    const { data: checklistRows, error: checklistError } = await db
      .from("video_checklist_items")
      .select("id, video_id, title, stage_name, is_header, order_index, is_completed, completed_at, completed_by, assigned_to, created_at, updated_at")
      .eq("video_id", videoId)
      .order("order_index", { ascending: true });
    if (checklistError) {
      console.warn("Video checklist fetch failed (table may be missing or schema mismatch):", checklistError.message);
    } else if (Array.isArray(checklistRows)) {
      checklist_items = checklistRows.map((row) => ({
        id: row.id,
        video_id: row.video_id,
        title: row.title,
        stage_name: row.stage_name ?? "default",
        is_header: row.is_header ?? false,
        order_index: row.order_index ?? 0,
        is_completed: row.is_completed ?? false,
        completed_at: row.completed_at ?? undefined,
        completed_by: row.completed_by ?? undefined,
        assigned_to: row.assigned_to ?? undefined,
        created_at: row.created_at,
        updated_at: row.updated_at,
      }));
    }
    const total = checklist_items.length;
    const completed = checklist_items.filter((i) => i.is_completed).length;
    const checklist_stats = { total, completed };

    const videoWithDefaults = {
      ...video,
      checklist_items,
      financials: (video as any).financials ?? [],
      checklist_stats,
    };

    return NextResponse.json(
      { video: videoWithDefaults },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
        },
      }
    );
  } catch (error: unknown) {
    console.error("Error in GET video API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

async function ensureAuthAndMembership(
  request: NextRequest,
  projectId: string,
  supabase: Awaited<ReturnType<typeof createClient>>
) {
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
      // ignore
    }
  }
  let accessToken: string | null = null;
  if (authHeader?.startsWith("Bearer ")) {
    accessToken = authHeader.replace("Bearer ", "").trim();
  }
  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    user = cookieUser;
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) accessToken = session.access_token;
  }
  const { data: project } = await supabase
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();
  if (!project) return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  const isOwner = project.user_id === user.id;
  const { data: membership } = await supabase
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!isOwner && !membership) return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  return { user, accessToken };
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, videoId } = await context.params;
    const supabase = await createClient();
    const authResult = await ensureAuthAndMembership(request, projectId, supabase);
    if ("error" in authResult) return authResult.error;

    const body = await request.json().catch(() => ({}));
    const updatePayload: Record<string, unknown> = {};
    if (body.status !== undefined) updatePayload.status = body.status;
    if (body.kanban_stage_id !== undefined) updatePayload.kanban_stage_id = body.kanban_stage_id;
    if (body.order_index !== undefined) updatePayload.order_index = body.order_index;
    if (body.title !== undefined) {
      const raw = body.title;
      const trimmed =
        typeof raw === "string"
          ? raw.trim()
          : raw === null || raw === ""
            ? ""
            : String(raw).trim();
      if (!trimmed) {
        return NextResponse.json(
          { error: "Title cannot be empty" },
          { status: 400 }
        );
      }
      updatePayload.title = trimmed;
    }
    if (body.description !== undefined) {
      const raw = body.description;
      updatePayload.description =
        raw === "" || raw === null
          ? null
          : (typeof raw === "string" ? raw.trim() : String(raw).trim()) || null;
    }
    if (body.due_date !== undefined) {
      updatePayload.due_date =
        body.due_date === null || body.due_date === "" ? null : body.due_date;
    }
    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    let db: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createServiceClient>;
    const serviceClient = getServiceClientIfAvailable();
    if (serviceClient) {
      db = serviceClient;
    } else {
      const token =
        authResult.accessToken ??
        (await supabase.auth.getSession()).data.session?.access_token;
      if (!token) {
        return NextResponse.json(
          { error: "Session expired or invalid. Please sign in again." },
          { status: 401 }
        );
      }
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      db = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          global: {
            headers: { Authorization: `Bearer ${token}` },
          },
        }
      );
    }

    const { data: video, error } = await db
      .from("videos")
      .update({ ...updatePayload, updated_at: new Date().toISOString() })
      .eq("id", videoId)
      .eq("project_id", projectId)
      .select()
      .single();

    if (error || !video) {
      const status = error?.code === "PGRST116" || error?.message?.includes("0 rows") ? 404 : 500;
      const message =
        error?.message ||
        "Video not found or update denied. If updates never persist, set SUPABASE_SERVICE_ROLE_KEY in .env.local.";
      return NextResponse.json({ error: message }, { status });
    }

    const videoWithDefaults = {
      ...video,
      checklist_items: (video as any).checklist_items ?? [],
      financials: (video as any).financials ?? [],
      checklist_stats: (video as any).checklist_stats ?? { total: 0, completed: 0 },
    };
    return NextResponse.json(
      { video: videoWithDefaults },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
        },
      }
    );
  } catch (error: unknown) {
    console.error("Error in PATCH video API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, videoId } = await context.params;
    const supabase = await createClient();
    const authResult = await ensureAuthAndMembership(request, projectId, supabase);
    if ("error" in authResult) return authResult.error;

    const serviceClient = getServiceClientIfAvailable();
    if (!serviceClient) {
      return NextResponse.json(
        { error: "Delete requires service client" },
        { status: 500 }
      );
    }

    const { error: deleteError } = await serviceClient
      .from("videos")
      .delete()
      .eq("id", videoId)
      .eq("project_id", projectId);

    if (deleteError) {
      console.error("Error deleting video:", deleteError);
      const status = deleteError?.code === "PGRST116" ? 404 : 500;
      return NextResponse.json(
        { error: deleteError.message || "Failed to delete video" },
        { status }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("Error in DELETE video API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
