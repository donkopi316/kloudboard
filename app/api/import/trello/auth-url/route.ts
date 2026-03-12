import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

const TRELLO_API_KEY = process.env.TRELLO_API_KEY || process.env.NEXT_PUBLIC_TRELLO_API_KEY || "";

async function getAuthUser(request: NextRequest) {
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
      // ignore
    }
  }

  if (!user) {
    const supabase = await createClient();
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) return null;
    user = cookieUser;
  }
  return user;
}

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!TRELLO_API_KEY) {
      return NextResponse.json(
        { error: "Trello API key not configured" },
        { status: 500 }
      );
    }

    const returnUrl = request.nextUrl.searchParams.get("return_url") || "";

    const url =
      `https://trello.com/1/authorize` +
      `?expiration=1hour` +
      `&name=Kloudboard` +
      `&scope=read` +
      `&response_type=token` +
      `&key=${TRELLO_API_KEY}` +
      `&return_url=${encodeURIComponent(returnUrl)}`;

    return NextResponse.json({ url });
  } catch (error: any) {
    console.error("[Trello auth-url] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
