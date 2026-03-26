import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { google } from "googleapis";

interface ChatContextMessage {
  content: string;
  user_name?: string;
  created_at?: string;
}

interface RequestBody {
  title: string;
  description?: string;
  deadline?: string;
  assignedToUserId?: string;
  contextMessages?: ChatContextMessage[];
  sourceMessageId?: string;
}

function buildGoogleTaskNotes(body: RequestBody, projectId: string) {
  const lines: string[] = [];
  if (body.description) {
    lines.push(body.description.trim());
  }
  if (body.contextMessages && body.contextMessages.length > 0) {
    lines.push("");
    lines.push("Context from chat:");
    const snippet = body.contextMessages.slice(-6);
    for (const msg of snippet) {
      const author = msg.user_name || "Someone";
      const content =
        typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
      lines.push(`- ${author}: ${content}`);
    }
  }
  lines.push("");
  lines.push(`Source: kloudboard project ${projectId}`);
  if (body.sourceMessageId) {
    lines.push(`Chat message id: ${body.sourceMessageId}`);
  }
  return lines.join("\n").trim();
}

async function createGoogleTaskForUser(userId: string, body: RequestBody, projectId: string) {
  const supabase = await createClient();
  const { data: user, error } = await supabase
    .from("users")
    .select("google_refresh_token, email")
    .eq("id", userId)
    .maybeSingle();

  if (error || !user?.google_refresh_token) {
    return null;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    return null;
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  oauth2Client.setCredentials({
    refresh_token: user.google_refresh_token,
  });

  const tasks = google.tasks({ version: "v1", auth: oauth2Client });
  const notes = buildGoogleTaskNotes(body, projectId);

  const requestBody: any = {
    title: body.title,
    notes,
  };

  if (body.deadline) {
    // Google Tasks uses RFC3339 dateTime; assume due at end of day UTC.
    requestBody.due = new Date(`${body.deadline}T23:59:00Z`).toISOString();
  }

  const res = await tasks.tasks.insert({
    tasklist: "@default",
    requestBody,
  });

  return res.data;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
  let body: RequestBody;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!body.title || typeof body.title !== "string") {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }

  let googleTaskId: string | null = null;
  let googleError: string | null = null;

  try {
    const googleTask = await createGoogleTaskForUser(userId, body, projectId);
    if (googleTask?.id) {
      googleTaskId = googleTask.id;
    } else if (!googleTask) {
      // This happens when the user has not connected Google properly
      // (missing refresh token or missing Google client env vars).
      googleError = "Google Tasks is not connected for this user";
    }
  } catch (err: any) {
    console.error("[tasks/from-chat] Failed to create Google Task", err);
    const message: string =
      err?.response?.data?.error?.message ||
      err?.message ||
      "";

    if (err && (err.code === 403 || err.status === 403)) {
      if (
        message.includes("tasks.googleapis.com") ||
        message.includes("Google Tasks API has not been used in project")
      ) {
        googleError =
          "Google Tasks API is disabled for this Google Cloud project. Enable it in Google Cloud Console, then try again.";
      } else {
        googleError =
          "Google account is missing Google Tasks permission. Please disconnect and reconnect Google in Calendar settings.";
      }
    } else {
      googleError = "Failed to create Google Task";
    }
  }

  // For now, rely on existing in-memory tasks via useTasks; this endpoint is mainly for Google sync.
  return NextResponse.json({
    ok: true,
    googleTaskId,
    googleError,
  });
}

