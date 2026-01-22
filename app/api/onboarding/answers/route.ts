import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Payload = {
  userId?: string;
  projectId?: string;
  usageType?: { value: string };
  contentFormats?: Array<{ id: string; name: string; description?: string }>;
  platforms?: Array<{ id: string; name: string; custom?: boolean }>;
  teamSize?: { value: string };
  tools?: Array<{ id: string; name: string; custom?: boolean }>;
  paymentMethods?: {
    method: string;
    apps?: Array<{ id: string; name: string }>;
    automation_description?: string;
  };
};

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Supabase environment variables are missing" },
      { status: 500 },
    );
  }

  let payload: Payload = {};
  try {
    payload = (await request.json()) as Payload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!payload.userId || !payload.projectId) {
    return NextResponse.json(
      { error: "userId and projectId are required" },
      { status: 400 },
    );
  }

  try {
    const supabase = createServiceClient();
    const { error } = await supabase
      .from("onboarding_answers")
      .upsert(
        {
          user_id: payload.userId,
          project_id: payload.projectId,
          usage_type: payload.usageType,
          content_formats: payload.contentFormats,
          platforms: payload.platforms,
          team_size: payload.teamSize,
          tools: payload.tools,
          payment_methods: payload.paymentMethods,
        },
        { onConflict: "user_id" },
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
