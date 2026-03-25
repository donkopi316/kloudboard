import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

const TRELLO_API_KEY = process.env.TRELLO_API_KEY || process.env.NEXT_PUBLIC_TRELLO_API_KEY || "";

interface RouteContext {
  params: Promise<{ boardId: string }>;
}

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

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { boardId } = await context.params;
    const user = await getAuthUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const trelloToken = request.nextUrl.searchParams.get("trello_token");
    if (!trelloToken) {
      return NextResponse.json({ error: "Missing trello_token" }, { status: 400 });
    }

    // Fetch board metadata (lists, labels, members) and cards separately
    // to avoid Trello's nested-resource duplication bug
    const headers = { Accept: "application/json" };
    const base = `https://api.trello.com/1`;
    const auth = `key=${TRELLO_API_KEY}&token=${trelloToken}`;

    const [boardRes, cardsRes] = await Promise.all([
      fetch(
        `${base}/boards/${boardId}?${auth}&lists=open&labels=all&members=all` +
          `&list_fields=name,pos&label_fields=name,color&member_fields=fullName,username`,
        { headers }
      ),
      fetch(
        `${base}/boards/${boardId}/cards?${auth}&filter=open` +
          `&fields=name,desc,idList,idLabels,idMembers,due`,
        { headers }
      ),
    ]);

    if (!boardRes.ok || !cardsRes.ok) {
      const failedRes = !boardRes.ok ? boardRes : cardsRes;
      const text = await failedRes.text().catch(() => "");
      console.error("[Trello board data] API error:", failedRes.status, text);
      return NextResponse.json(
        { error: "Failed to fetch Trello board data" },
        { status: failedRes.status >= 400 && failedRes.status < 500 ? failedRes.status : 502 }
      );
    }

    const board = await boardRes.json();
    const rawCards: any[] = await cardsRes.json();

    // Build lookup maps
    const listsById = new Map<string, string>();
    for (const list of board.lists || []) {
      listsById.set(list.id, list.name);
    }

    const labelsById = new Map<string, string>();
    for (const label of board.labels || []) {
      const labelName = label.name || label.color || "Unlabeled";
      labelsById.set(label.id, labelName);
    }

    const membersById = new Map<string, string>();
    for (const member of board.members || []) {
      membersById.set(member.id, member.fullName || member.username);
    }

    // Build ordered list names
    const sortedLists = [...(board.lists || [])].sort(
      (a: any, b: any) => (a.pos || 0) - (b.pos || 0)
    );
    const lists = sortedLists.map((l: any) => l.name as string);

    // Build cards
    const cards = rawCards.map((card: any) => ({
      title: card.name || "Untitled",
      description: card.desc || undefined,
      listName: listsById.get(card.idList) || "Unknown",
      labels: ((card.idLabels || []) as string[])
        .map((id) => labelsById.get(id))
        .filter(Boolean) as string[],
      members: ((card.idMembers || []) as string[])
        .map((id) => membersById.get(id))
        .filter(Boolean) as string[],
      dueDate: card.due || undefined,
    }));

    // Collect unique labels
    const allLabels = [
      ...new Set(cards.flatMap((c) => c.labels)),
    ];

    // Include ALL board members (not just those assigned to cards)
    // so the user can map/invite everyone from the previous workspace
    const allMembers = [
      ...new Set([
        ...Array.from(membersById.values()),
        ...cards.flatMap((c) => c.members),
      ]),
    ];

    const parsedBoard = {
      format: "trello" as const,
      lists,
      cards,
      labels: allLabels,
      members: allMembers,
    };

    return NextResponse.json(parsedBoard);
  } catch (error: any) {
    console.error("[Trello board data] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
