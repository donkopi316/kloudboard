import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
    templateId: string;
  }>;
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, templateId } = await context.params;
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

    const { data: existingTemplate } = await serviceClient
      .from("video_templates")
      .select("created_by, visibility")
      .eq("id", templateId)
      .eq("project_id", projectId)
      .maybeSingle();

    const vis = (existingTemplate?.visibility ?? "private").toLowerCase();
    // Older templates may not have created_by set; in that case, allow project members/owners
    if (vis === "private" && existingTemplate?.created_by && existingTemplate.created_by !== user.id) {
      return NextResponse.json(
        { error: "Only the template creator can update this template" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { name, description, checklist_items } = body;

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name?.trim();
    if (description !== undefined)
      updateData.description = description?.trim() || null;
    updateData.updated_at = new Date().toISOString();

    // Perform the update without requiring a returned row; avoid "no rows" errors
    const { error: templateError } = await serviceClient
      .from("video_templates")
      .update(updateData)
      .eq("id", templateId)
      .eq("project_id", projectId);

    if (templateError) {
      console.error("Error updating template:", templateError);
      return NextResponse.json(
        { error: templateError.message || "Failed to update template" },
        { status: 500 }
      );
    }

    if (checklist_items !== undefined) {
      await serviceClient
        .from("template_stage_checklists")
        .delete()
        .eq("template_id", templateId);

      if (checklist_items.length > 0) {
        const items = checklist_items
          .filter((item: any) => item.title?.trim())
          .map((item: any, index: number) => ({
            template_id: templateId,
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
            console.error("Error updating checklist items:", itemsError);
          }
        }
      }
    }

    const { data: completeTemplate } = await serviceClient
      .from("video_templates")
      .select(`
        *,
        checklist_items:template_stage_checklists(*)
      `)
      .eq("id", templateId)
      .single();

    return NextResponse.json({ template: completeTemplate }, { status: 200 });
  } catch (error: any) {
    console.error("Error in update template API:", error);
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
    const { projectId, templateId } = await context.params;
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

    const { data: existingTemplate } = await serviceClient
      .from("video_templates")
      .select("created_by, visibility")
      .eq("id", templateId)
      .eq("project_id", projectId)
      .maybeSingle();

    const vis = (existingTemplate?.visibility ?? "private").toLowerCase();
    // Allow deleting older templates that don't have created_by set, as long as user is in the project
    if (vis === "private" && existingTemplate?.created_by && existingTemplate.created_by !== user.id) {
      return NextResponse.json(
        { error: "Only the template creator can delete this template" },
        { status: 403 }
      );
    }

    const { error: deleteError } = await serviceClient
      .from("video_templates")
      .delete()
      .eq("id", templateId)
      .eq("project_id", projectId);

    if (deleteError) {
      console.error("Error deleting template:", deleteError);
      return NextResponse.json(
        { error: "Failed to delete template" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: any) {
    console.error("Error in delete template API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
