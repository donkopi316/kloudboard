import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
    role: string;
  }>;
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, role } = await context.params;
    const decodedRole = decodeURIComponent(role);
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
    const { permissions } = body;

    if (!permissions) {
      return NextResponse.json(
        { error: "Permissions are required" },
        { status: 400 }
      );
    }

    if (decodedRole.toLowerCase() === "owner") {
      return NextResponse.json(
        { error: "Cannot modify Owner role permissions" },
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
        { error: "Only project owners can update permissions" },
        { status: 403 }
      );
    }

    const serviceClient = createServiceClient();

    const { data: existingRole, error: roleError } = await serviceClient
      .from("project_permissions")
      .select("role_tier")
      .eq("project_id", projectId)
      .eq("role", decodedRole)
      .maybeSingle();

    if (roleError || !existingRole) {
      return NextResponse.json(
        { error: "Role not found" },
        { status: 404 }
      );
    }

    if (existingRole.role_tier === 'guest') {
      return NextResponse.json(
        {
          error: "Guest role permissions are fixed and cannot be modified. Guests can only view chat/videos and leave comments."
        },
        { status: 400 }
      );
    }

    const { data: updatedRole, error: updateError } = await serviceClient
      .from("project_permissions")
      .update(permissions)
      .eq("project_id", projectId)
      .eq("role", decodedRole)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating permissions:", updateError);
      return NextResponse.json(
        { error: "Failed to update permissions" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: true, role: updatedRole },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error in update permissions API:", error);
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
    const { projectId, role } = await context.params;
    const decodedRole = decodeURIComponent(role);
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

    if (decodedRole.toLowerCase() === "owner") {
      return NextResponse.json(
        { error: "Cannot delete Owner role" },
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
        { error: "Only project owners can delete roles" },
        { status: 403 }
      );
    }

    const serviceClient = createServiceClient();

    const { data: roleData, error: roleError } = await serviceClient
      .from("project_permissions")
      .select("is_protected, role_tier")
      .eq("project_id", projectId)
      .eq("role", decodedRole)
      .maybeSingle();

    if (roleError || !roleData) {
      return NextResponse.json(
        { error: "Role not found" },
        { status: 404 }
      );
    }

    if (roleData.is_protected) {
      return NextResponse.json(
        { error: `Cannot delete ${decodedRole} role - it is protected. You can only modify its permissions.` },
        { status: 400 }
      );
    }

    const { data: members } = await serviceClient
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("role", decodedRole);

    if (members && members.length > 0) {
      return NextResponse.json(
        { error: `Cannot delete role with active members (${members.length} members)` },
        { status: 400 }
      );
    }

    const { error: deleteError } = await serviceClient
      .from("project_permissions")
      .delete()
      .eq("project_id", projectId)
      .eq("role", decodedRole);

    if (deleteError) {
      console.error("Error deleting role:", deleteError);
      return NextResponse.json(
        { error: "Failed to delete role" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: true, message: "Role deleted successfully" },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error in delete role API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
