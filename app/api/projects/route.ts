import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  try {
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
      } catch {
        // ignore token parse errors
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

    // Projects owned by the user
    const { data: ownedProjects, error: ownedError } = await supabase
      .from("projects")
      .select("id, name, thumbnail_url, updated_at, user_id")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (ownedError) {
      console.warn("Projects list (owned) error:", ownedError.message);
      return NextResponse.json({ projects: [] });
    }

    // Projects where user is a member (not owner)
    const { data: memberships, error: memberError } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("user_id", user.id);

    if (memberError || !memberships?.length) {
      const list = ownedProjects || [];
      return NextResponse.json({
        projects: list.map((p) => ({
          id: p.id,
          name: p.name,
          thumbnail_url: p.thumbnail_url,
          updated_at: p.updated_at,
          owner: p.user_id === user?.id ? { id: p.user_id } : undefined,
        })),
      });
    }

    const memberProjectIds = memberships
      .map((m) => m.project_id)
      .filter((id) => !ownedProjects?.some((p) => p.id === id));

    if (memberProjectIds.length === 0) {
      const list = ownedProjects || [];
      return NextResponse.json({
        projects: list.map((p) => ({
          id: p.id,
          name: p.name,
          thumbnail_url: p.thumbnail_url,
          updated_at: p.updated_at,
          owner: p.user_id === user?.id ? { id: p.user_id } : undefined,
        })),
      });
    }

    const { data: memberProjects, error: memberProjectsError } = await supabase
      .from("projects")
      .select("id, name, thumbnail_url, updated_at, user_id")
      .in("id", memberProjectIds)
      .order("updated_at", { ascending: false });

    if (memberProjectsError) {
      const list = ownedProjects || [];
      return NextResponse.json({
        projects: list.map((p) => ({
          id: p.id,
          name: p.name,
          thumbnail_url: p.thumbnail_url,
          updated_at: p.updated_at,
          owner: p.user_id === user?.id ? { id: p.user_id } : undefined,
        })),
      });
    }

    const combined = [...(ownedProjects || []), ...(memberProjects || [])];
    const byUpdated = (a: { updated_at?: string }, b: { updated_at?: string }) =>
      (new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime());
    combined.sort(byUpdated);

    return NextResponse.json({
      projects: combined.map((p) => ({
        id: p.id,
        name: p.name,
        thumbnail_url: p.thumbnail_url,
        updated_at: p.updated_at,
        owner: p.user_id === user?.id ? { id: p.user_id } : undefined,
      })),
    });
  } catch (error) {
    console.warn("GET /api/projects error:", error);
    return NextResponse.json({ projects: [] });
  }
}
