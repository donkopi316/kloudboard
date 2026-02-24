import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

async function getAuthUser(request: NextRequest, supabase: Awaited<ReturnType<typeof createClient>>) {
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
      return null;
    }
    user = cookieUser;
  }
  return user;
}

async function verifyProjectAccess(
  projectId: string,
  userId: string
) {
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
    !!userId &&
    String(project.user_id).toLowerCase().trim() === String(userId).toLowerCase().trim();
  const { data: membership } = await service
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  const isMember = !!membership;

  if (!isOwner && !isMember) {
    return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  }
  return { error: null };
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId } = await context.params;
    const supabase = await createClient();

    const user = await getAuthUser(request, supabase);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await verifyProjectAccess(projectId, user.id);
    if (access.error) return access.error;

    const serviceClient = createServiceClient();
    const boardId = request.nextUrl.searchParams.get("board_id");

    let stages: any[] | null = null;
    let stagesError: any = null;

    if (boardId) {
      const result = await serviceClient
        .from("kanban_stages")
        .select("*")
        .eq("project_id", projectId)
        .or(`board_id.eq.${boardId},board_id.is.null`)
        .order("order_index", { ascending: true });

      if (result.error && result.error.message?.includes("board_id")) {
        // board_id column doesn't exist yet — fall back to unfiltered
        const fallback = await serviceClient
          .from("kanban_stages")
          .select("*")
          .eq("project_id", projectId)
          .order("order_index", { ascending: true });
        stages = fallback.data;
        stagesError = fallback.error;
      } else {
        stages = result.data;
        stagesError = result.error;
      }
    } else {
      const result = await serviceClient
        .from("kanban_stages")
        .select("*")
        .eq("project_id", projectId)
        .order("order_index", { ascending: true });
      stages = result.data;
      stagesError = result.error;
    }

    if (stagesError) {
      console.error("Error fetching stages:", stagesError);
      return NextResponse.json(
        { error: "Failed to fetch stages" },
        { status: 500 }
      );
    }

    return NextResponse.json({ stages: stages || [] }, { status: 200 });
  } catch (error: any) {
    if (error?.code === 'UND_ERR_CONNECT_TIMEOUT' ||
        error?.cause?.code === 'UND_ERR_CONNECT_TIMEOUT' ||
        error?.message?.includes('timeout') ||
        error?.message?.includes('fetch failed')) {
      console.error("[Stages GET] Supabase connection timeout:", error.message);
      return NextResponse.json({ error: "Authentication service unavailable" }, { status: 503 });
    }
    
    console.error("Error in get stages API:", error);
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
    const supabase = await createClient();

    const user = await getAuthUser(request, supabase);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await verifyProjectAccess(projectId, user.id);
    if (access.error) return access.error;

    const body = await request.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : null;
    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const color = typeof body.color === "string" ? body.color : "#6366f1";

    const serviceClient = createServiceClient();

    const { data: existingStages } = await serviceClient
      .from("kanban_stages")
      .select("order_index")
      .eq("project_id", projectId)
      .order("order_index", { ascending: false })
      .limit(1);

    const nextOrderIndex =
      existingStages && existingStages.length > 0
        ? (existingStages[0].order_index ?? 0) + 1
        : 1;

    const { data: stage, error: insertError } = await serviceClient
      .from("kanban_stages")
      .insert({
        project_id: projectId,
        name,
        color,
        order_index: nextOrderIndex,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Error creating stage:", insertError);
      return NextResponse.json(
        { error: "Failed to create stage" },
        { status: 500 }
      );
    }

    return NextResponse.json({ stage }, { status: 201 });
  } catch (error: unknown) {
    if (
      (error as any)?.code === "UND_ERR_CONNECT_TIMEOUT" ||
      (error as any)?.cause?.code === "UND_ERR_CONNECT_TIMEOUT" ||
      (error as any)?.message?.includes("timeout") ||
      (error as any)?.message?.includes("fetch failed")
    ) {
      console.error("[Stages POST] Supabase connection timeout:", (error as Error).message);
      return NextResponse.json(
        { error: "Authentication service unavailable" },
        { status: 503 }
      );
    }
    console.error("Error in POST stages API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
