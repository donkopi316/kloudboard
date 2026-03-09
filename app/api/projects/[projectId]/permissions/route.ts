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

    // Prefer cookie-based session (reliable for same-origin); fall back to Bearer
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
          // ignore invalid/expired token
        }
      }
    }
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (projectError || !project) {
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

    if (!isOwner && !membership) {
      return NextResponse.json(
        { error: "Access denied" },
        { status: 403 }
      );
    }

    const serviceClient = createServiceClient();

    const { data: permissions, error: permissionsError } = await serviceClient
      .from("project_permissions")
      .select("*")
      .eq("project_id", projectId)
      .order("role");

    if (permissionsError) {
      console.error("Error fetching permissions:", permissionsError);
      return NextResponse.json(
        { error: "Failed to fetch permissions" },
        { status: 500 }
      );
    }

    const { data: members } = await serviceClient
      .from("project_members")
      .select("role")
      .eq("project_id", projectId);

    const memberCounts = members?.reduce((acc: Record<string, number>, member) => {
      acc[member.role] = (acc[member.role] || 0) + 1;
      return acc;
    }, {}) || {};

    const roles = permissions?.map((perm) => ({
      role: perm.role,
      permissions: perm,
      member_count: memberCounts[perm.role] || 0,
    })) || [];

    return NextResponse.json({ roles }, { status: 200 });
  } catch (error: any) {
    console.error("Error in permissions API:", error);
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

    // Prefer cookie-based session (reliable for same-origin); fall back to Bearer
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
          // ignore invalid/expired token
        }
      }
    }
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { role, permissions, role_tier } = body;

    if (!role || role.trim().length === 0) {
      return NextResponse.json(
        { error: "Role name is required" },
        { status: 400 }
      );
    }

    const reservedNames = ['owner', 'guest', 'admin', 'freelancer', 'manager'];
    if (reservedNames.includes(role.toLowerCase())) {
      return NextResponse.json(
        {
          error: `Cannot use '${role}' as a role name. These are reserved system names. Create custom roles like "Video Editor", "Designer", "Producer" instead.`
        },
        { status: 400 }
      );
    }

    const finalRoleTier = role_tier || 'freelancer';
    if (finalRoleTier !== 'admin' && finalRoleTier !== 'freelancer' && finalRoleTier !== 'guest') {
      return NextResponse.json(
        { error: "role_tier must be 'admin', 'freelancer', or 'guest'" },
        { status: 400 }
      );
    }

    const { data: project } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (!project || project.user_id !== user.id) {
      return NextResponse.json(
        { error: "Only project owners can create roles" },
        { status: 403 }
      );
    }

    let serviceClient;
    try {
      serviceClient = createServiceClient();
    } catch (serviceError: unknown) {
      const msg = serviceError instanceof Error ? serviceError.message : "Service client unavailable";
      console.error("Permissions POST – service client:", msg);
      return NextResponse.json(
        { error: "Server configuration error. Please set SUPABASE_SERVICE_ROLE_KEY in environment." },
        { status: 503 }
      );
    }

    const { data: existingRole } = await serviceClient
      .from("project_permissions")
      .select("*")
      .eq("project_id", projectId)
      .eq("role", role.trim())
      .maybeSingle();

    if (existingRole) {
      return NextResponse.json(
        { error: "Role already exists" },
        { status: 400 }
      );
    }

    // Build insert row from known columns only; avoid undefined and extra keys that can break the insert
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
    const permPayload: Record<string, boolean> = {};
    const perms = permissions && typeof permissions === "object" ? permissions : {};
    for (const key of knownPermissionKeys) {
      const v = perms[key];
      permPayload[key] = v === true;
    }

    const insertRow = {
      project_id: projectId,
      role: role.trim(),
      role_tier: finalRoleTier,
      is_protected: false,
      is_template: true,
      ...permPayload,
    };

    const { data: newRole, error: createError } = await serviceClient
      .from("project_permissions")
      .insert(insertRow)
      .select()
      .single();

    if (createError) {
      console.error("Error creating role:", createError);
      const message =
        createError?.message || "Failed to create role";
      return NextResponse.json(
        { error: "Failed to create role", details: message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: true, role: newRole },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Error in create role API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
