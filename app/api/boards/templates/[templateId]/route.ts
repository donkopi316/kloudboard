import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

interface RouteContext {
  params: Promise<{ templateId: string }>;
}

async function getAuthUser(
  request: NextRequest,
  supabase: Awaited<ReturnType<typeof createClient>>
) {
  let user: any = null;
  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const {
        data: { user: tokenUser },
        error: tokenError,
      } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser) user = tokenUser;
    } catch {
      // ignore and fall back to cookie-based auth
    }
  }

  if (!user) {
    const {
      data: { user: cookieUser },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !cookieUser) return null;
    user = cookieUser;
  }

  return user;
}

async function loadTemplate(
  templateId: string,
  serviceClient: ReturnType<typeof createServiceClient>
) {
  const { data: template, error } = await serviceClient
    .from("video_templates")
    .select("id, project_id, created_by, visibility")
    .eq("id", templateId)
    .maybeSingle();

  if (error || !template) {
    return { error: NextResponse.json({ error: "Template not found" }, { status: 404 }) };
  }

  return { template };
}

async function ensureCanManageTemplate(
  userId: string,
  template: { project_id: string; created_by: string | null }
) {
  const serviceClient = createServiceClient();

  // Project owner can always manage templates in their project
  const { data: project } = await serviceClient
    .from("projects")
    .select("user_id")
    .eq("id", template.project_id)
    .single();

  const isOwner = project?.user_id === userId;
  const isCreator = template.created_by === userId;

  if (!isOwner && !isCreator) {
    return NextResponse.json(
      { error: "You do not have permission to modify this template" },
      { status: 403 }
    );
  }

  return null;
}

/**
 * PATCH /api/boards/templates/:templateId
 * Body: { visibility }
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { templateId } = await context.params;
    const supabase = await createClient();
    const user = await getAuthUser(request, supabase);

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const serviceClient = createServiceClient();
    const loaded = await loadTemplate(templateId, serviceClient);
    if ("error" in loaded) return loaded.error;

    const permissionError = await ensureCanManageTemplate(user.id, loaded.template);
    if (permissionError) return permissionError;

    const body = await request.json().catch(() => ({}));
    const visibility = typeof body.visibility === "string" ? body.visibility : null;

    if (
      !visibility ||
      !["private", "workspace", "shared", "marketplace"].includes(visibility)
    ) {
      return NextResponse.json(
        { error: "Invalid visibility value" },
        { status: 400 }
      );
    }

    const { data: updated, error: updateError } = await serviceClient
      .from("video_templates")
      .update({ visibility })
      .eq("id", templateId)
      .select("id, visibility")
      .single();

    if (updateError || !updated) {
      console.error("Update template visibility error:", updateError);
      return NextResponse.json(
        { error: "Failed to update template" },
        { status: 500 }
      );
    }

    return NextResponse.json({ template: updated });
  } catch (err) {
    console.error("Template visibility PATCH error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/boards/templates/:templateId
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { templateId } = await context.params;
    const supabase = await createClient();
    const user = await getAuthUser(request, supabase);

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const serviceClient = createServiceClient();
    const loaded = await loadTemplate(templateId, serviceClient);
    if ("error" in loaded) return loaded.error;

    const permissionError = await ensureCanManageTemplate(user.id, loaded.template);
    if (permissionError) return permissionError;

    const { error: deleteError } = await serviceClient
      .from("video_templates")
      .delete()
      .eq("id", templateId);

    if (deleteError) {
      console.error("Delete template error:", deleteError);
      return NextResponse.json(
        { error: "Failed to delete template" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Template DELETE error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

