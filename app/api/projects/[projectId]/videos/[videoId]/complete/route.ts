import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string }>;
}

async function ensureAuthAndProjectAccess(
  request: NextRequest,
  projectId: string
): Promise<{ error: NextResponse } | null> {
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
      if (!tokenError && tokenUser) user = tokenUser;
    } catch {
      /* ignore */
    }
  }

  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) {
      return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    }
    user = cookieUser;
  }

  const { data: project } = await supabase
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (!project) {
    return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  }

  const isOwner = project.user_id === user.id;
  const { data: membership } = await supabase
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!isOwner && !membership) {
    return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  }

  return null;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const access = await ensureAuthAndProjectAccess(request, projectId);
    if (access?.error) return access.error;

    const body = await request.json().catch(() => ({}));
    const contributors = Array.isArray(body.contributors) ? body.contributors : [];

    const serviceClient = createServiceClient();

    const { data: video, error: videoError } = await serviceClient
      .from("videos")
      .select("id, title")
      .eq("project_id", projectId)
      .eq("id", videoId)
      .single();

    if (videoError || !video) {
      return NextResponse.json(
        { error: "Video not found" },
        { status: 404 }
      );
    }

    const { error: updateError } = await serviceClient
      .from("videos")
      .update({
        status: "Completed",
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        is_completed: true,
        is_archived: true,
      })
      .eq("id", videoId)
      .eq("project_id", projectId);

    if (updateError) {
      console.error("Error updating video:", updateError);
      return NextResponse.json(
        { error: updateError.message || "Failed to complete video" },
        { status: 500 }
      );
    }

    // If no contributors, return early with success
    if (contributors.length === 0) {
      return NextResponse.json({ payout_lines: [] });
    }

    const userIds = contributors.map((c: { user_id?: string }) => c.user_id).filter(Boolean);
    const { data: users } = await serviceClient
      .from("users")
      .select("id, email, full_name")
      .in("id", userIds);
    const userMap = new Map((users || []).map((u: { id: string; email?: string; full_name?: string | null }) => [u.id, u]));

    const { data: configs } = await serviceClient
      .from("member_payout_configs")
      .select(`
        amount,
        project_members!inner (
          user_id
        )
      `)
      .eq("project_id", projectId)
      .eq("payout_type", "per_item");

    type ConfigRow = { amount?: unknown; project_members?: { user_id?: string } | { user_id?: string }[] };
    const getUserId = (c: ConfigRow): string | undefined => {
      const pm = c.project_members;
      if (!pm) return undefined;
      return Array.isArray(pm) ? pm[0]?.user_id : pm?.user_id;
    };

    const defaultRateByUser = new Map<string, number>();
    (configs || []).forEach((c: ConfigRow) => {
      const uid = getUserId(c);
      if (uid != null) defaultRateByUser.set(uid, Number(c.amount) || 0);
    });

    const now = new Date().toISOString();
    const payoutLines: Array<Record<string, unknown>> = [];

    for (const c of contributors) {
      const userId = c.user_id;
      if (!userId) continue;

      const userRecord = userMap.get(userId);
      // Accept both payload keys during transition:
      // - amount: current frontend contract
      // - amount_override: legacy contract
      const payloadAmount = Number(
        c.amount ?? c.amount_override,
      );
      const amount =
        Number.isFinite(payloadAmount) && payloadAmount >= 0
          ? payloadAmount
          : (defaultRateByUser.get(userId) ?? 0);

      const { data: inserted, error: insertError } = await serviceClient
        .from("payout_lines")
        .insert({
          project_id: projectId,
          video_id: videoId,
          contributor_id: null,
          freelancer_user_id: userId,
          video_title: video.title || null,
          freelancer_email: userRecord?.email ?? "",
          freelancer_name: userRecord?.full_name ?? null,
          amount,
          currency: "USD",
          rate_source: "override",
          payment_profile_id: null,
          status: "pending_approval",
          needs_rate: false,
          metadata: {},
          created_at: now,
        })
        .select("id, amount, status, freelancer_user_id")
        .single();

      if (insertError) {
        console.error("Error inserting payout line:", insertError);
        return NextResponse.json(
          { error: insertError.message || "Failed to create payout lines" },
          { status: 500 }
        );
      }
      if (inserted) payoutLines.push(inserted);
    }

    return NextResponse.json({ payout_lines: payoutLines });
  } catch (err) {
    console.error("Complete video error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
