import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ templateId: string }>;
}

async function getAuthUser(
  request: NextRequest,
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
      const {
        data: { user: tokenUser },
        error: tokenError,
      } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser) user = tokenUser;
    } catch {
      // ignore
    }
  }

  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) return null;
    user = cookieUser;
  }
  return user;
}

/**
 * GET /api/boards/templates/:templateId/preview
 * Returns template data for preview (BoardTemplatePreview shape).
 * Templates are stored in video_templates; returns minimal stages/cards if not present.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { templateId } = await context.params;
    const supabase = await createClient();

    const user = await getAuthUser(request, supabase);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const serviceClient = createServiceClient();

    const { data: template, error: templateError } = await serviceClient
      .from("video_templates")
      .select("id, name, description, project_id, created_by, created_at, updated_at, visibility")
      .eq("id", templateId)
      .maybeSingle();

    if (templateError || !template) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    const vis = (template.visibility ?? "private").toLowerCase();
    if (vis === "private" && template.created_by !== user.id) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    const { data: membership } = await serviceClient
      .from("project_members")
      .select("id")
      .eq("project_id", template.project_id)
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: project } = await serviceClient
      .from("projects")
      .select("user_id")
      .eq("id", template.project_id)
      .single();

    const isMember = !!membership;
    const isOwner = project?.user_id === user.id;
    if (!isOwner && !isMember) {
      return NextResponse.json({ error: "Not allowed to view this template" }, { status: 403 });
    }

    const preview = {
      id: template.id,
      name: template.name,
      description: template.description ?? undefined,
      visibility: "private" as const,
      stages: [],
      labels: [],
      cards: [],
      created_at: template.created_at,
      updated_at: template.updated_at,
    };

    return NextResponse.json({ template: preview });
  } catch (err: unknown) {
    console.error("Template preview error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
