import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

/**
 * Returns the current user's project_members.permissions for the project.
 *
 * Uses the authenticated user's own Supabase client (cookie or bearer token)
 * so queries go through RLS — no service role key required. Relies on these
 * RLS policies being in place:
 *   - `projects` SELECT allowed for rows where `user_id = auth.uid()` OR
 *     where the user has a matching `project_members` row
 *   - `project_members` SELECT allowed for rows where `user_id = auth.uid()`
 *
 * Used by useProjectPermissions to render the sidebar and gate page access.
 *
 * This will eventually be moved to the NestJS backend; see
 * `docs/handoffs/nestjs-member-permissions.md`.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;

    // Prefer cookie-based auth — the server client carries the session through
    // to RLS automatically.
    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createSupabaseClient> =
      await createClient();
    let user = null;

    const { data: { user: cookieUser }, error: cookieError } = await supabase.auth.getUser();
    if (!cookieError && cookieUser) user = cookieUser;

    // Fallback: bearer token. Build a Supabase client that forwards the token
    // on every request so RLS evaluates against `auth.uid()` for this user.
    if (!user) {
      const authHeader = request.headers.get("authorization");
      if (authHeader?.startsWith("Bearer ")) {
        const token = authHeader.replace("Bearer ", "").trim();
        const tokenClient = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          },
        );
        const { data: { user: tokenUser }, error: tokenError } =
          await tokenClient.auth.getUser(token);
        if (!tokenError && tokenUser) {
          user = tokenUser;
          supabase = tokenClient;
        }
      }
    }

    if (!user) {
      // Soft fallback: return "no permissions" instead of 401 so the frontend
      // doesn't spam errors during early render / invite redirect / logout.
      return NextResponse.json({ isOwner: false, permissions: null }, { status: 200 });
    }

    // Owner check — read the project row via the user-scoped client (RLS applies).
    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .maybeSingle();

    if (projectError) {
      console.error("[member-permissions] projects read failed:", projectError.message);
    }

    if (!project) {
      // Return 200 with no permissions so UI (e.g. after invite redirect) doesn't break on 404
      return NextResponse.json({ isOwner: false, permissions: null });
    }

    const isOwner = project.user_id === user.id;
    if (isOwner) {
      return NextResponse.json({
        isOwner: true,
        permissions: null,
        role_tier: "owner",
        role: "owner",
      });
    }

    // Member lookup — read our own project_members row (RLS applies).
    const { data: member, error: memberError } = await supabase
      .from("project_members")
      .select("permissions, role_tier, role")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (memberError) {
      console.error("[member-permissions] project_members read failed:", memberError.message);
    }

    if (!member) {
      console.log(
        "[member-permissions] No member row found for user:",
        user.id,
        "project:",
        projectId,
      );
      return NextResponse.json({
        isOwner: false,
        permissions: null,
        role_tier: null,
        role: null,
      });
    }

    const permissions =
      member.permissions != null && typeof member.permissions === "object"
        ? member.permissions
        : null;

    return NextResponse.json({
      isOwner: false,
      permissions,
      role_tier: member.role_tier ?? null,
      role: member.role ?? null,
    });
  } catch (err) {
    console.error("[member-permissions] GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
