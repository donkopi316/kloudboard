import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

/**
 * Returns the current user's project_members.permissions for the project.
 * Uses service client so RLS cannot block reading the permissions column.
 * Used by useProjectPermissions to ensure sidebar and pages see correct access.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const supabase = await createClient();

    let user = null;
    const { data: { user: cookieUser }, error: cookieError } = await supabase.auth.getUser();
    if (!cookieError && cookieUser) user = cookieUser;
    if (!user) {
      const authHeader = request.headers.get("authorization");
      if (authHeader?.startsWith("Bearer ")) {
        const token = authHeader.replace("Bearer ", "").trim();
        const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
        const client = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        const { data: { user: tokenUser }, error: tokenError } = await client.auth.getUser(token);
        if (!tokenError && tokenUser) user = tokenUser;
      }
    }
    if (!user) {
      // When there is no authenticated Supabase user (e.g. local dev without Supabase auth wired up),
      // fall back to "no permissions" instead of 401 so the frontend doesn't spam errors.
      return NextResponse.json({ isOwner: false, permissions: null }, { status: 200 });
    }

    const service = createServiceClient();
    const { data: project, error: projectError } = await service
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .maybeSingle();

    if (projectError || !project) {
      // Return 200 with no permissions so UI (e.g. after invite redirect) doesn't break on 404
      return NextResponse.json({ isOwner: false, permissions: null });
    }

    const isOwner = project.user_id === user.id;
    if (isOwner) {
      return NextResponse.json({ isOwner: true, permissions: null, role_tier: "owner", role: "owner" });
    }

    const { data: member, error: memberError } = await service
      .from("project_members")
      .select("permissions, role_tier, role")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (memberError || !member) {
      console.log("[member-permissions] No member row found for user:", user.id, "project:", projectId, "error:", memberError?.message);
      return NextResponse.json({ isOwner: false, permissions: null, role_tier: null, role: null });
    }

    const permissions =
      member.permissions != null && typeof member.permissions === "object"
        ? member.permissions
        : null;

    const permKeyCount = permissions ? Object.keys(permissions).filter(k => k.startsWith("page_")).length : 0;
    console.log("[member-permissions] user:", user.id, "role_tier:", member.role_tier, "role:", member.role, "has_permissions:", !!permissions, "page_keys:", permKeyCount);

    return NextResponse.json({
      isOwner: false,
      permissions,
      role_tier: member.role_tier ?? null,
      role: member.role ?? null,
    });
  } catch (err) {
    console.error("member-permissions GET:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
