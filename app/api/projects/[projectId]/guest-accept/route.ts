import { createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { GUEST_DEFAULTS } from "@/lib/permissions/defaults";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

async function getCurrentUser(request: NextRequest): Promise<{ id: string; email?: string; full_name?: string } | null> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user }, error } = await supabaseClient.auth.getUser(token);
      if (!error && user) return { id: user.id, email: user.email ?? undefined };
    } catch {}
  }

  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return { id: user.id, email: user.email ?? undefined };
}

/**
 * POST /api/projects/[projectId]/guest-accept
 *
 * Body: { file_id: string }
 *
 * Creates a project_member with role_tier='guest' and grants
 * view-only access to the specified file. If the user is already
 * a member, returns their existing membership.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const fileId = body.file_id as string | undefined;
    if (!fileId) {
      return NextResponse.json({ error: "file_id is required" }, { status: 400 });
    }

    const serviceClient = createServiceClient();

    // Verify project exists
    const { data: project, error: projectError } = await serviceClient
      .from("projects")
      .select("id, name, user_id")
      .eq("id", projectId)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check if already a member
    const { data: existing } = await serviceClient
      .from("project_members")
      .select("id, role_tier, role")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({
        member: existing,
        project: { id: project.id, name: project.name },
        already_member: true,
      });
    }

    // Owner can't be a guest of their own project
    if (project.user_id === user.id) {
      return NextResponse.json({
        project: { id: project.id, name: project.name },
        already_member: true,
      });
    }

    // Verify the file exists and belongs to this project
    const { data: file } = await serviceClient
      .from("drive_files")
      .select("id, name")
      .eq("id", fileId)
      .eq("project_id", projectId)
      .maybeSingle();

    if (!file) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    // Create guest member with default guest permissions
    const guestPermissions = { ...GUEST_DEFAULTS };
    const { data: member, error: memberError } = await serviceClient
      .from("project_members")
      .insert({
        project_id: projectId,
        user_id: user.id,
        role: "Guest",
        role_tier: "guest",
        is_owner: false,
        invited_by: project.user_id,
        permissions: guestPermissions,
        // Store which files/folders this guest has access to
        // The permissions JSON can include a guest_file_access array
      })
      .select()
      .single();

    if (memberError) {
      console.error("[Guest Accept] Error creating member:", memberError);
      // Might be a unique constraint — try fetching again
      const { data: retryExisting } = await serviceClient
        .from("project_members")
        .select("id, role_tier, role")
        .eq("project_id", projectId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (retryExisting) {
        return NextResponse.json({
          member: retryExisting,
          project: { id: project.id, name: project.name },
          already_member: true,
        });
      }
      return NextResponse.json({ error: "Failed to join project" }, { status: 500 });
    }

    // Store the file access grant in the permissions JSON.
    // guest_file_ids tracks which specific files this guest can view.
    // The guest has no page-level access (page_drive, page_chat) by default —
    // the owner can grant those later via Settings > Members.
    const permissionsWithAccess = {
      ...guestPermissions,
      guest_file_ids: [fileId],
    };
    await serviceClient
      .from("project_members")
      .update({ permissions: permissionsWithAccess })
      .eq("id", member.id);

    return NextResponse.json({
      member,
      project: { id: project.id, name: project.name },
      already_member: false,
    }, { status: 201 });
  } catch (error) {
    console.error("[Guest Accept] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
