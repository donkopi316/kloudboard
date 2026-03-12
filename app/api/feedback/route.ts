import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

const DISCORD_WEBHOOK_URL = process.env.NEXT_PUBLIC_DISCORD_FEEDBACK_WEBHOOK_URL;
const GITHUB_TOKEN = process.env.NEXT_PUBLIC_GITHUB_FEEDBACK_TOKEN;
const GITHUB_REPO = process.env.NEXT_PUBLIC_GITHUB_FEEDBACK_REPO; // e.g. "kloudboard/kloudboard-frontend"

// Get all feedback posts
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const service = createServiceClient();

    const status = request.nextUrl.searchParams.get("status");
    const sort = request.nextUrl.searchParams.get("sort") || "votes";

    let query = service
      .from("feedback")
      .select("*");

    if (status && status !== "all") {
      query = query.eq("status", status);
    }

    if (sort === "votes") {
      query = query.order("vote_count", { ascending: false }).order("created_at", { ascending: false });
    } else {
      query = query.order("created_at", { ascending: false });
    }

    const { data: feedback, error } = await query;

    if (error) {
      console.error("Error fetching feedback:", error);
      return NextResponse.json(
        { error: "Failed to fetch feedback" },
        { status: 500 }
      );
    }

    // Get user's votes if authenticated
    let userVotes: string[] = [];
    if (user) {
      const { data: votes } = await service
        .from("feedback_votes")
        .select("feedback_id")
        .eq("user_id", user.id);

      userVotes = (votes || []).map((v) => v.feedback_id);
    }

    return NextResponse.json({ feedback: feedback || [], userVotes });
  } catch (error) {
    console.error("Error in feedback GET API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { title, message, category, pageUrl } = body;

    if (!message || message.trim().length === 0) {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 }
      );
    }

    const userAgent = request.headers.get("user-agent") || "";

    // Use service client to bypass RLS
    const service = createServiceClient();

    // 1. Save to database (primary, awaited work)
    const { data, error } = await service
      .from("feedback")
      .insert({
        user_id: user.id,
        title: title?.trim() || null,
        message: message.trim(),
        category: category || "feature",
        page_url: pageUrl || "",
        user_agent: userAgent,
        status: "open",
        vote_count: 1,
      })
      .select()
      .single();

    if (error) {
      console.error("Error saving feedback:", error);
      return NextResponse.json(
        { error: "Failed to save feedback" },
        { status: 500 }
      );
    }

    // 2. Kick off secondary work in the background
    if (data) {
      // Auto-vote for the author (non-blocking)
      (async () => {
        try {
          await service.from("feedback_votes").insert({
            feedback_id: data.id,
            user_id: user.id,
          });
        } catch (err) {
          console.error("Error auto-voting for feedback:", err);
        }
      })();
    }

    (async () => {
      const tasks: Promise<unknown>[] = [];

      // Send to Discord
      if (DISCORD_WEBHOOK_URL) {
        const fields: { name: string; value: string; inline?: boolean }[] = [
          { name: "Message", value: message.trim() },
        ];
        if (user.email) {
          fields.push({ name: "User", value: user.email, inline: true });
        }
        if (pageUrl) {
          fields.push({ name: "Page", value: pageUrl, inline: true });
        }

        tasks.push(
          fetch(DISCORD_WEBHOOK_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content: "<@&1441705385160609843>",
              embeds: [
                {
                  title: "New Feedback",
                  color: 0x155dfc,
                  fields,
                  timestamp: new Date().toISOString(),
                },
              ],
            }),
          })
        );
      }

      // Create GitHub issue
      if (GITHUB_TOKEN && GITHUB_REPO) {
        const issueTitle = title?.trim() || message.trim().slice(0, 80);
        const issueBody = [
          message.trim(),
          "",
          "---",
          `**User:** ${user.email || "anonymous"}`,
          pageUrl ? `**Page:** ${pageUrl}` : "",
          `**Feedback ID:** ${data?.id || "unknown"}`,
        ]
          .filter(Boolean)
          .join("\n");

        tasks.push(
          fetch(`https://api.github.com/repos/${GITHUB_REPO}/issues`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${GITHUB_TOKEN}`,
              "Content-Type": "application/json",
              Accept: "application/vnd.github+json",
            },
            body: JSON.stringify({
              title: `[Feedback] ${issueTitle}`,
              body: issueBody,
              labels: ["feedback", "user-submitted"],
            }),
          })
        );
      }

      if (tasks.length > 0) {
        try {
          await Promise.allSettled(tasks);
        } catch (err) {
          console.error("Error in feedback background tasks:", err);
        }
      }
    })();

    // Respond to the client as soon as the main record is saved
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    console.error("Error in feedback API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
