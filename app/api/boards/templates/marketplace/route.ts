import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

async function getAuthUser(
  request: NextRequest,
  supabase: Awaited<ReturnType<typeof createClient>>
) {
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
      const {
        data: { user: tokenUser },
        error: tokenError,
      } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser) user = tokenUser;
    } catch {
      // ignore
    }
  }

  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) return null;
    user = cookieUser;
  }
  return user;
}

/**
 * GET /api/boards/templates/marketplace
 * Returns board templates that are shared to the community (visibility = 'marketplace').
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const user = await getAuthUser(request, supabase);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const serviceClient = createServiceClient();

    const { data: rows, error } = await serviceClient
      .from("video_templates")
      .select("id, name, description, created_by, created_at, updated_at, use_count, visibility")
      .eq("visibility", "marketplace")
      .order("created_at", { ascending: false });

    if (error) {
      if (error.message?.includes("visibility")) {
        return NextResponse.json({ templates: [] });
      }
      console.error("Marketplace templates error:", error);
      return NextResponse.json({ error: "Failed to fetch templates" }, { status: 500 });
    }

    const list = rows || [];
    const creatorIds = [...new Set(list.map((t: Record<string, unknown>) => t.created_by).filter(Boolean))] as string[];
    let creatorMap = new Map<string, { full_name?: string | null; avatar_url?: string | null }>();
    if (creatorIds.length > 0) {
      const { data: users } = await serviceClient
        .from("users")
        .select("id, full_name, avatar_url")
        .in("id", creatorIds);
      creatorMap = new Map(
        (users || []).map((u: { id: string; full_name?: string | null; avatar_url?: string | null }) => [u.id, u])
      );
      for (const id of creatorIds) {
        const existing = creatorMap.get(id);
        if (!existing?.full_name?.trim()) {
          try {
            const { data: authUser } = await serviceClient.auth.admin.getUserById(id);
            const meta = authUser?.user?.user_metadata as { full_name?: string; avatar_url?: string } | undefined;
            const name = meta?.full_name?.trim() || null;
            if (name) {
              creatorMap.set(id, {
                full_name: name,
                avatar_url: existing?.avatar_url ?? meta?.avatar_url ?? null,
              });
            }
          } catch {
            // ignore
          }
        }
      }
    }

    const templates = list.map((t: Record<string, unknown>) => {
      const creator = t.created_by ? creatorMap.get(String(t.created_by)) : undefined;
      return {
        id: t.id,
        name: t.name,
        description: t.description ?? undefined,
        creator_name: creator?.full_name ?? undefined,
        creator_avatar_url: creator?.avatar_url ?? undefined,
        use_count: typeof t.use_count === "number" ? t.use_count : 0,
        stage_count: 0,
        card_count: 0,
        created_at: t.created_at,
      };
    });

    return NextResponse.json({ templates });
  } catch (err: unknown) {
    console.error("Marketplace templates error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

