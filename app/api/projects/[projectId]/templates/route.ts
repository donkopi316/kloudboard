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

    const { data: templates, error: templatesError } = await serviceClient
      .from("video_templates")
      .select(`
        *,
        checklist_items:template_stage_checklists(*)
      `)
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });

    if (templatesError) {
      console.error("Error fetching templates:", templatesError);
      return NextResponse.json(
        { error: "Failed to fetch templates" },
        { status: 500 }
      );
    }

    return NextResponse.json({ templates: templates || [] }, { status: 200 });
  } catch (error: any) {
    console.error("Error in get templates API:", error);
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
  console.log('[Templates POST] Route handler called');
  try {
    const { projectId } = await context.params;
    console.log('[Templates POST] Request received:', {
      projectId,
      url: request.url,
      method: request.method
    });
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

    const body = await request.json();
    const { name, description, checklist_items } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: "Template name is required" },
        { status: 400 }
      );
    }

    const serviceClient = createServiceClient();

    const { data: template, error: templateError } = await serviceClient
      .from("video_templates")
      .insert({
        project_id: projectId,
        name: name.trim(),
        description: description?.trim() || null,
        created_by: user.id,
      })
      .select()
      .single();

    if (templateError) {
      console.error("Error creating template:", templateError);
      return NextResponse.json(
        { error: "Failed to create template" },
        { status: 500 }
      );
    }

    if (checklist_items && checklist_items.length > 0) {
      const items = checklist_items
        .filter((item: any) => item.title?.trim())
        .map((item: any, index: number) => ({
          template_id: template.id,
          title: item.title.trim(),
          description: item.description?.trim() || null,
          stage_name: item.stage_name || "",
          order_index: index + 1,
          ...(item.is_required !== undefined ? { is_required: item.is_required } : {}),
        }));

      if (items.length > 0) {
        const { error: itemsError } = await serviceClient
          .from("template_stage_checklists")
          .insert(items);

        if (itemsError) {
          console.error("Error creating checklist items:", itemsError);
        }
      }
    }

    const { data: completeTemplate } = await serviceClient
      .from("video_templates")
      .select(`
        *,
        checklist_items:template_stage_checklists(*)
      `)
      .eq("id", template.id)
      .single();

    return NextResponse.json({ template: completeTemplate }, { status: 201 });
  } catch (error: any) {
    console.error("Error in create template API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
