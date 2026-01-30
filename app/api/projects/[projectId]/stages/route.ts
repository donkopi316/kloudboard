import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId } = await context.params;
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
      } catch (tokenAuthError) {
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

    const isMember = !!membership;

    if (!isOwner && !isMember) {
      return NextResponse.json(
        { error: "Not a project member" },
        { status: 403 }
      );
    }

    const serviceClient = createServiceClient();

    const { data: stages, error: stagesError } = await serviceClient
      .from("kanban_stages")
      .select("*")
      .eq("project_id", projectId)
      .order("order_index", { ascending: true });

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

async function requireProjectMember(
  request: NextRequest,
  context: RouteContext
): Promise<{ projectId: string; user: { id: string } } | NextResponse> {
  const { projectId } = await context.params;
  const supabase = await createClient();

  let user: { id: string } | null = null;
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
    } catch (_) {}
  }

  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    user = cookieUser;
  }

  const { data: project } = await supabase
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const isOwner = project.user_id === user.id;
  const { data: membership } = await supabase
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!isOwner && !membership) {
    return NextResponse.json({ error: "Not a project member" }, { status: 403 });
  }

  return { projectId, user };
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const authResult = await requireProjectMember(request, context);
    if (authResult instanceof NextResponse) return authResult;
    const { projectId } = authResult;

    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const color = typeof body.color === "string" ? body.color.trim() || "#6366f1" : "#6366f1";

    if (!name) {
      return NextResponse.json(
        { error: "Column name is required" },
        { status: 400 }
      );
    }

    const serviceClient = createServiceClient();

    const { data: existingStages } = await serviceClient
      .from("kanban_stages")
      .select("order_index")
      .eq("project_id", projectId)
      .order("order_index", { ascending: false })
      .limit(1);

    const nextOrderIndex =
      existingStages?.length
        ? (existingStages[0]?.order_index ?? 0) + 1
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
        { error: "Failed to add column" },
        { status: 500 }
      );
    }

    return NextResponse.json({ stage }, { status: 201 });
  } catch (error: any) {
    console.error("Error in POST stages API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
