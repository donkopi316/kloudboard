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

    const serviceClient = createServiceClient();

    // Use service client for project/membership check so RLS does not block owners who aren't in project_members (e.g. onboarding-created projects)
    const { data: project } = await serviceClient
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
    const { data: membership } = await serviceClient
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

    // Private templates: only visible to the creator. Workspace/shared/marketplace: visible to all project members.
    const rawList = templates || [];
    const list = rawList.filter((t: { visibility?: string | null; created_by?: string }) => {
      const vis = (t.visibility ?? "private").toLowerCase();
      if (vis === "private") {
        return t.created_by === user.id;
      }
      return true;
    });
    const creatorIds = [...new Set(list.map((t: { created_by?: string }) => t.created_by).filter(Boolean))] as string[];
    let creatorMap = new Map<string, { full_name?: string | null; avatar_url?: string | null }>();
    if (creatorIds.length > 0) {
      const { data: users } = await serviceClient
        .from("users")
        .select("id, full_name, avatar_url")
        .in("id", creatorIds);
      creatorMap = new Map(
        (users || []).map((u: { id: string; full_name?: string | null; avatar_url?: string | null }) => [u.id, u])
      );
      // Fallback: Profile full name is stored in Supabase Auth user_metadata (Profile page); users table may not have it yet.
      for (const id of creatorIds) {
        const existing = creatorMap.get(id);
        if (!existing?.full_name?.trim()) {
          try {
            const { data: authUser } = await serviceClient.auth.admin.getUserById(id);
            const meta = authUser?.user?.user_metadata as { full_name?: string; avatar_url?: string } | undefined;
            const name = meta?.full_name?.trim() || null;
            if (name) {
              creatorMap.set(id, {
                full_name: name,
                avatar_url: existing?.avatar_url ?? meta?.avatar_url ?? null,
              });
            }
          } catch {
            // ignore
          }
        }
      }
    }
    const enriched = list.map((t: Record<string, unknown>) => {
      const creator = t.created_by ? creatorMap.get(String(t.created_by)) : undefined;
      return {
        ...t,
        creator_name: creator?.full_name ?? undefined,
        creator_avatar_url: creator?.avatar_url ?? undefined,
      };
    });

    return NextResponse.json({ templates: enriched }, { status: 200 });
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

    const serviceClient = createServiceClient();

    const { data: project } = await serviceClient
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
    const { data: membership } = await serviceClient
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
