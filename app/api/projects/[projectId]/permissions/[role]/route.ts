import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
    role: string;
  }>;
}

async function getAuthenticatedUser(request: NextRequest) {
  const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
  const supabase = await createClient();
  let user = null;
  const { data: { user: cookieUser }, error: cookieError } = await supabase.auth.getUser();
  if (!cookieError && cookieUser) {
    user = cookieUser;
  }
  if (!user) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "").trim();
      try {
        const supabaseClient = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        const { data: { user: tokenUser }, error: tokenError } = await supabaseClient.auth.getUser(token);
        if (!tokenError && tokenUser) {
          user = tokenUser;
        }
      } catch {
        // ignore invalid/expired token
      }
    }
  }
  return user;
}

const knownPermissionKeys = [
  "can_view_dashboard",
  "can_view_revenue",
  "can_view_expenses",
  "can_view_income",
  "can_view_chat",
  "can_view_team",
  "can_view_videos",
  "can_view_settings",
  "can_manage_team",
  "can_manage_settings",
  "can_view_economy",
  "can_view_wallet",
  "can_wallet_view_stats",
  "can_wallet_view_chart",
  "can_wallet_view_tasks",
  "can_wallet_view_history",
  "can_request_payout",
  "can_view_calendar",
  "can_calendar_view_schedule",
  "can_calendar_create_events",
  "can_calendar_edit_events",
  "can_calendar_delete_events",
  "can_calendar_manage_publishing",
  "can_calendar_view_subscriptions",
  "can_calendar_view_expenses",
  "can_calendar_view_deadlines",
  "can_view_drive",
  "can_drive_view_files",
  "can_drive_upload_files",
  "can_drive_download_files",
  "can_drive_delete_files",
  "can_drive_create_folders",
  "can_drive_manage_folders",
  "can_drive_share_files",
  "can_view_templates",
  "can_templates_view",
  "can_templates_create",
  "can_templates_edit",
  "can_templates_delete",
  "can_templates_apply",
  "can_approve_payouts",
  "can_execute_payouts",
  "can_complete_videos",
  "can_create_videos",
  "can_edit_videos",
  "can_delete_videos",
  "can_move_videos",
  "can_assign_members",
  "can_archive_videos",
  "can_duplicate_videos",
  "can_set_deadlines",
  "can_set_priority",
  "can_manage_stages",
  "can_bulk_actions",
  "can_add_comments",
  "can_manage_files",
] as const;

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, role: roleParam } = await context.params;
    const decodedRole = decodeURIComponent(roleParam);
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const supabase = await createClient();
    const { data: project } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (!project || project.user_id !== user.id) {
      return NextResponse.json(
        { error: "Only project owners can update template permissions" },
        { status: 403 }
      );
    }

    if (decodedRole.toLowerCase() === "owner") {
      return NextResponse.json(
        { error: "Cannot modify Owner role permissions" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { role: _roleName, role_tier, permissions: bodyPermissions } = body;
    const permissions = bodyPermissions && typeof bodyPermissions === "object" ? bodyPermissions : {};

    const serviceClient = createServiceClient();
    const { data: existingRow, error: fetchError } = await serviceClient
      .from("project_permissions")
      .select("role_tier")
      .eq("project_id", projectId)
      .eq("role", decodedRole)
      .maybeSingle();

    if (fetchError || !existingRow) {
      return NextResponse.json(
        { error: "Role not found" },
        { status: 404 }
      );
    }

    if (existingRow.role_tier === "guest") {
      return NextResponse.json(
        { error: "Guest role permissions are fixed and cannot be modified" },
        { status: 400 }
      );
    }

    const permPayload: Record<string, boolean> = {};
    for (const key of knownPermissionKeys) {
      const v = permissions[key];
      permPayload[key] = v === true;
    }

    const updatePayload: Record<string, unknown> = {
      ...permPayload,
      updated_at: new Date().toISOString(),
    };

    if (role_tier === "admin" || role_tier === "freelancer" || role_tier === "guest") {
      updatePayload.role_tier = role_tier;
    }

    const { data: updatedRole, error: updateError } = await serviceClient
      .from("project_permissions")
      .update(updatePayload)
      .eq("project_id", projectId)
      .eq("role", decodedRole)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating permissions:", updateError);
      return NextResponse.json(
        { error: "Failed to update template", details: updateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { permissions: updatedRole },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error("Error in PATCH permissions API:", error);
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
    const { projectId, role: roleParam } = await context.params;
    const decodedRole = decodeURIComponent(roleParam);

    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (decodedRole.toLowerCase() === "owner") {
      return NextResponse.json(
        { error: "Cannot delete Owner role" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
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

    if (project.user_id !== user.id) {
      return NextResponse.json(
        { error: "Only project owners can delete permission templates" },
        { status: 403 }
      );
    }

    const serviceClient = createServiceClient();
    const { data: existingRole, error: roleError } = await serviceClient
      .from("project_permissions")
      .select("role_tier,is_protected,is_template")
      .eq("project_id", projectId)
      .eq("role", decodedRole)
      .maybeSingle();

    if (roleError) {
      console.error("Error fetching role for delete:", roleError);
      return NextResponse.json(
        { error: "Failed to load role", details: roleError.message },
        { status: 500 }
      );
    }

    if (!existingRole) {
      return NextResponse.json(
        { error: "Role not found" },
        { status: 404 }
      );
    }

    if (existingRole.role_tier === "guest") {
      return NextResponse.json(
        { error: "Guest role permissions are fixed and cannot be deleted" },
        { status: 400 }
      );
    }

    if (existingRole.is_protected) {
      return NextResponse.json(
        { error: "This role is protected and cannot be deleted" },
        { status: 400 }
      );
    }

    const { error: deleteError } = await serviceClient
      .from("project_permissions")
      .delete()
      .eq("project_id", projectId)
      .eq("role", decodedRole);

    if (deleteError) {
      console.error("Error deleting permission template:", deleteError);
      return NextResponse.json(
        { error: "Failed to delete template", details: deleteError.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: true },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error("Error in DELETE permissions API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
