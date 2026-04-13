import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

async function getCurrentUser(request: NextRequest): Promise<{ id: string } | null> {
  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const { data: { user }, error } = await supabaseClient.auth.getUser(token);
      if (!error && user) return user;
    } catch {
      // fall through to cookie auth
    }
  }

  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

/**
 * POST /api/projects/[projectId]/drive/documents
 * Creates a new blank kloudboard document.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const serviceClient = createServiceClient();

    // Check project membership
    const { data: project } = await serviceClient
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const isOwner = project.user_id === user.id;
    if (!isOwner) {
      const { data: membership } = await serviceClient
        .from("project_members")
        .select("id, permissions")
        .eq("project_id", projectId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!membership) {
        return NextResponse.json({ error: "Not a project member" }, { status: 403 });
      }

      const permissions = membership.permissions as Record<string, boolean> | null;
      if (!permissions?.drive_upload_files) {
        return NextResponse.json(
          { error: "You do not have permission to create files" },
          { status: 403 },
        );
      }
    }

    const body = await request.json();
    const name = (body.name || "Untitled document").trim();
    const parentId = body.parentId || null;

    const documentContent = {
      type: "doc",
      content: [{ type: "paragraph" }],
    };

    const shareToken = `rv-${crypto.randomUUID().slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

    const { data: driveFile, error: dbError } = await serviceClient
      .from("drive_files")
      .insert({
        project_id: projectId,
        parent_id: parentId,
        name: name.endsWith(".kdoc") ? name : `${name}.kdoc`,
        type: "doc",
        mime_type: "application/kloudboard.document",
        size: 0,
        storage_path: null,
        uploaded_by: user.id,
        trashed: false,
        document_content: documentContent,
        share_token: shareToken,
        share_mode: "private",
      })
      .select()
      .single();

    if (dbError) {
      console.error("[Drive Documents POST] Error creating document:", dbError);
      return NextResponse.json({ error: "Failed to create document" }, { status: 500 });
    }

    return NextResponse.json(driveFile, { status: 201 });
  } catch (error) {
    console.error("[Drive Documents POST] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
