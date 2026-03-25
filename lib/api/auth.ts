import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";

/**
 * Authenticate the request via Bearer token or cookie-based session.
 * Returns the Supabase User or null if unauthenticated.
 */
export async function getAuthUser(
  request: NextRequest,
  supabase?: Awaited<ReturnType<typeof createClient>>
): Promise<User | null> {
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
        return tokenUser;
      }
    } catch {
      // ignore — fall through to cookie auth
    }
  }

  const client = supabase ?? await createClient();
  const { data: { user: cookieUser }, error: authError } = await client.auth.getUser();
  if (authError || !cookieUser) {
    return null;
  }
  return cookieUser;
}

/**
 * Verify the user is an owner or member of the project.
 * Returns `{ error: NextResponse }` on failure, `{ error: null }` on success.
 */
export async function verifyProjectAccess(
  projectId: string,
  userId: string
): Promise<{ error: NextResponse | null }> {
  const service = createServiceClient();

  const { data: project } = await service
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (!project) {
    return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  }

  const isOwner =
    !!project.user_id &&
    !!userId &&
    String(project.user_id).toLowerCase().trim() === String(userId).toLowerCase().trim();

  if (isOwner) return { error: null };

  const { data: membership } = await service
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!membership) {
    return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  }

  return { error: null };
}
