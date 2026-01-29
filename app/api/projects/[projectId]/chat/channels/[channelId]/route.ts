import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string; channelId: string }>;
}

/** PATCH: update channel name/description. Caller must be project owner or channel creator. */
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, channelId } = await context.params;

    let user: { id: string } | null = null;
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "").trim();
      try {
        const { createClient: createSupabaseClient } = await import(
          "@supabase/supabase-js"
        );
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
      const supabase = await createClient();
      const { data: { user: cookieUser }, error: authError } =
        await supabase.auth.getUser();
      if (authError || !cookieUser) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      user = cookieUser;
    }

    const serviceClient = createServiceClient();

    const { data: projectRow, error: projectErr } = await serviceClient
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (projectErr || !projectRow) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const { data: membership } = await serviceClient
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    const isOwner = projectRow.user_id === user.id;
    const isMember = !!membership;
    if (!isOwner && !isMember) {
      return NextResponse.json(
        { error: "Not a project member" },
        { status: 403 }
      );
    }

    const { data: channel, error: channelErr } = await serviceClient
      .from("chat_channels")
      .select("id, project_id, type, created_by")
      .eq("id", channelId)
      .eq("project_id", projectId)
      .maybeSingle();

    if (channelErr || !channel) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    if (channel.type === "dm") {
      return NextResponse.json(
        { error: "DM channels cannot be updated" },
        { status: 403 }
      );
    }

    const isCreator = channel.created_by === user.id;
    if (!isOwner && !isCreator) {
      return NextResponse.json(
        { error: "Only the project owner or channel creator can update this channel" },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.name !== "undefined") {
      payload.name = body.name === "" || body.name == null ? null : String(body.name).trim();
    }
    if (typeof body.description !== "undefined") {
      payload.description =
        body.description === "" || body.description == null
          ? null
          : String(body.description).trim();
    }

    const { data: updated, error: updateErr } = await serviceClient
      .from("chat_channels")
      .update(payload)
      .eq("id", channelId)
      .select()
      .single();

    if (updateErr) {
      console.error("[chat/channels PATCH]", updateErr);
      return NextResponse.json(
        { error: "Failed to update channel" },
        { status: 500 }
      );
    }

    return NextResponse.json({ channel: updated });
  } catch (error) {
    console.error("[chat/channels PATCH]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
