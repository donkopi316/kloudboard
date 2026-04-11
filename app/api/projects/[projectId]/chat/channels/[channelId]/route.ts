import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";

interface RouteContext {
  params: Promise<{
    projectId: string;
    channelId: string;
  }>;
}

async function getAuthUser(
  request: NextRequest,
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import(
        "@supabase/supabase-js"
      );
      const client = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const {
        data: { user },
      } = await client.auth.getUser(token);
      if (user) return user;
    } catch {
      // fall through to cookie-based auth
    }
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, channelId } = await context.params;
    const supabase = await createClient();

    const user = await getAuthUser(request, supabase);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;
    if (!accessResult.ok.isOwner) {
      return NextResponse.json(
        { error: "Only the project owner can delete channels" },
        { status: 403 },
      );
    }

    const serviceClient = createServiceClient();

    // Don't allow deleting the general channel.
    const { data: channel, error: fetchError } = await serviceClient
      .from("chat_channels")
      .select("id, type")
      .eq("id", channelId)
      .eq("project_id", projectId)
      .maybeSingle();

    if (fetchError) {
      console.error("[Channel DELETE] fetch error:", fetchError);
      return NextResponse.json(
        { error: "Failed to load channel" },
        { status: 500 },
      );
    }
    if (!channel) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }
    if (channel.type === "general") {
      return NextResponse.json(
        { error: "The general channel cannot be deleted" },
        { status: 400 },
      );
    }

    const { error: deleteError } = await serviceClient
      .from("chat_channels")
      .delete()
      .eq("id", channelId)
      .eq("project_id", projectId);

    if (deleteError) {
      console.error("[Channel DELETE] delete error:", deleteError);
      return NextResponse.json(
        { error: "Failed to delete channel" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: any) {
    if (
      error?.code === "UND_ERR_CONNECT_TIMEOUT" ||
      error?.cause?.code === "UND_ERR_CONNECT_TIMEOUT" ||
      error?.message?.includes("timeout") ||
      error?.message?.includes("fetch failed")
    ) {
      console.error("[Channel DELETE] Supabase timeout:", error.message);
      return NextResponse.json(
        { error: "Authentication service unavailable" },
        { status: 503 },
      );
    }
    console.error("[Channel DELETE] unexpected error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
