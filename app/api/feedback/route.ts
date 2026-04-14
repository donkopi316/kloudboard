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
    const { title, message, category, pageUrl, screenshotBase64, screenshotMimeType } = body;

    if (!message || message.trim().length === 0) {
      return NextResponse.json(
        { error: "Message is required" },
        { status: 400 }
      );
    }

    const userAgent = request.headers.get("user-agent") || "";

    // Use service client to bypass RLS
    const service = createServiceClient();

    // 1. Save to database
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

    // Auto-vote for the author
    if (data) {
      await service.from("feedback_votes").insert({
        feedback_id: data.id,
        user_id: user.id,
      });
    }

    // Upload screenshot to Supabase Storage if provided
    let screenshotUrl: string | null = null;
    if (screenshotBase64) {
      try {
        const ext = (screenshotMimeType || "image/png").split("/")[1] || "png";
        const path = `feedback/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const imgBuffer = Buffer.from(screenshotBase64, "base64");
        const { error: uploadErr } = await service.storage
          .from("feedback-screenshots")
          .upload(path, imgBuffer, {
            contentType: screenshotMimeType || "image/png",
            cacheControl: "3600",
            upsert: false,
          });
        if (!uploadErr) {
          const { data: { publicUrl } } = service.storage
            .from("feedback-screenshots")
            .getPublicUrl(path);
          screenshotUrl = publicUrl;
        } else {
          console.error("Screenshot upload error:", uploadErr.message);
        }
      } catch (err) {
        console.error("Screenshot upload failed:", err);
      }
    }

    // Roadmap items added by admins are not user feedback — skip notifications
    const isRoadmapItem = category === "roadmap";
    const sideEffects: Promise<unknown>[] = [];

    // 2. Send to Discord (fire-and-forget)
    if (DISCORD_WEBHOOK_URL && !isRoadmapItem) {
      const fields: { name: string; value: string; inline?: boolean }[] = [
        { name: "Message", value: message.trim() },
      ];
      if (user.email) {
        fields.push({ name: "User", value: user.email, inline: true });
      }
      if (pageUrl) {
        fields.push({ name: "Page", value: pageUrl, inline: true });
      }

      const embed: Record<string, unknown> = {
        title: "New Feedback",
        color: 0x155dfc,
        fields,
        timestamp: new Date().toISOString(),
      };
      if (screenshotUrl) {
        embed.image = { url: screenshotUrl };
      }

      sideEffects.push(
        fetch(DISCORD_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: "<@&1441705385160609843>",
            embeds: [embed],
          }),
        }).catch((err) => {
          console.error("Discord webhook error:", err);
        })
      );
    }

    // 3. Create GitHub Issue (fire-and-forget)
    if (GITHUB_TOKEN && GITHUB_REPO && !isRoadmapItem) {
      const issueTitle = title?.trim() || message.trim().slice(0, 80);
      const issueBody = [
        message.trim(),
        "",
        screenshotUrl ? `![Screenshot](${screenshotUrl})` : "",
        "---",
        `**User:** ${user.email || "anonymous"}`,
        pageUrl ? `**Page:** ${pageUrl}` : "",
        `**Feedback ID:** ${data?.id || "unknown"}`,
      ]
        .filter(Boolean)
        .join("\n");

      sideEffects.push(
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
        }).then(async (res) => {
          if (!res.ok) {
            const text = await res.text().catch(() => "");
            console.error(`GitHub issue creation failed: ${res.status} ${res.statusText}`, text);
          }
        }).catch((err) => {
          console.error("GitHub issue creation error:", err);
        })
      );
    }

    // Wait for all side-effects to complete before responding so that
    // serverless environments don't delay or drop these requests.
    if (sideEffects.length > 0) {
      await Promise.all(sideEffects);
    }

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    console.error("Error in feedback API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
