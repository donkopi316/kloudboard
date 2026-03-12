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

    const trelloToken = request.nextUrl.searchParams.get("trello_token");
    if (!trelloToken) {
      return NextResponse.json({ error: "Missing trello_token" }, { status: 400 });
    }

    const res = await fetch(
      `https://api.trello.com/1/members/me/boards?key=${TRELLO_API_KEY}&token=${trelloToken}&fields=name,desc,dateLastActivity&filter=open`,
      { headers: { Accept: "application/json" } }
    );

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("[Trello boards] API error:", res.status, text);
      return NextResponse.json(
        { error: "Failed to fetch Trello boards" },
        { status: res.status >= 400 && res.status < 500 ? res.status : 502 }
      );
    }

    const boards = await res.json();

    const mapped = (boards as any[]).map((b) => ({
      id: b.id,
      name: b.name,
      description: b.desc || undefined,
      lastActivity: b.dateLastActivity || undefined,
    }));

    return NextResponse.json(mapped);
  } catch (error: any) {
    console.error("[Trello boards] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
