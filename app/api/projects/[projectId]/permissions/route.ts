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
  console.log('[Permissions POST] Route handler called');
  try {
    const { projectId } = await context.params;
    console.log('[Permissions POST] Request received:', {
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

    const body = await request.json();
    console.log('[Permissions POST] Request body:', { role: body.role, role_tier: body.role_tier, hasPermissions: !!body.permissions });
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

    const serviceClient = createServiceClient();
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

    const { data: newRole, error: createError } = await serviceClient
      .from("project_permissions")
      .insert({
        project_id: projectId,
        role: role.trim(),
        role_tier: finalRoleTier,
        is_protected: false,
        is_template: true,
        ...permissions,
      })
      .select()
      .single();

    if (createError) {
      console.error("Error creating role:", createError);
      return NextResponse.json(
        { error: "Failed to create role" },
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
