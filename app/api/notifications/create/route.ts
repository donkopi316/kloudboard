import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED_TYPES = ["task_assigned", "added_to_card"] as const;

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (error || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    } else {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const body = await request.json();
    const { user_id, type, title, message, link } = body as {
      user_id?: string;
      type?: string;
      title?: string;
      message?: string;
      link?: string;
    };

    if (!user_id || !type || !title || !message) {
      return NextResponse.json(
        { error: "Missing user_id, type, title, or message" },
        { status: 400 }
      );
    }
    if (!ALLOWED_TYPES.includes(type as (typeof ALLOWED_TYPES)[number])) {
      return NextResponse.json({ error: "Disallowed notification type" }, { status: 400 });
    }

    const service = createServiceClient();
    const { data, error } = await service
      .from("notifications")
      .insert({
        user_id,
        type,
        title,
        message,
        link: link ?? null,
        read: false,
        email_sent: false,
        metadata: {},
      })
      .select("id")
      .single();

    if (error) {
      console.warn("[notifications/create]", error.message);
      return NextResponse.json(
        { error: error.message || "Failed to create notification" },
        { status: 500 }
      );
    }
    return NextResponse.json({ id: data.id });
  } catch (e) {
    console.warn("[notifications/create]", e);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
