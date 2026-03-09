import { NextRequest, NextResponse } from "next/server";
import { generateObject } from "ai";
import { z } from "zod";
import type { LanguageModel } from "ai";
import { metaLlama, metaLlamaModelName } from "@/lib/llm/meta-llama";

const taskSchema = z.object({
  title: z.string().describe("Short task title derived from the message"),
  description: z.string().optional().describe("Optional longer description or context"),
  deadline: z.string().optional().describe("Date in YYYY-MM-DD format if mentioned or implied"),
  assigned_to: z.string().optional().describe("User ID of the assignee from the provided team member list, if someone is clearly responsible"),
});

function fallbackFromMessage(message: string) {
  const trimmed = message.trim();
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0] ?? trimmed;
  const title = firstLine.slice(0, 80) || "New task";
  const description =
    lines.length > 1
      ? lines.slice(1).join("\n").slice(0, 2000)
      : trimmed.slice(0, 2000);
  return NextResponse.json({
    title,
    description,
    deadline: "",
    assigned_to: "",
  });
}

export async function POST(request: NextRequest) {
  let body: { message?: string; context?: unknown[]; team_members?: { id: string; name?: string }[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const message: string = body.message ?? "";
  const context = (body.context ?? []) as Array<{ content: string; user_name?: string; created_at?: string }>;
  const teamMembers = (body.team_members ?? []) as Array<{ id: string; name?: string }>;

  try {
    // If Meta Llama is not configured, fall back to a simple heuristic.
    if (!process.env.OPENROUTER_API_KEY) {
      return fallbackFromMessage(message);
    }
    const contextBlock = context.length
      ? context
        .map((m: { content: string; user_name?: string }) => `- ${m.user_name ?? "Someone"}: ${m.content}`)
        .join("\n")
      : "No additional context.";
    const membersBlock =
      teamMembers.length > 0
        ? teamMembers.map((m) => `- ${m.id}: ${m.name ?? "Unknown"}`).join("\n")
        : "No team members listed.";

    const { object } = await generateObject({
      model: metaLlama(metaLlamaModelName) as LanguageModel,
      schema: taskSchema,
      prompt: `You are a task extraction assistant. Given a chat message and nearby conversation, extract or infer exactly one actionable task.

Chat message to turn into a task:
"${message}"

Recent conversation context (chronological):
${contextBlock}

Team members (id => display name):
${membersBlock}

Your job:
- Understand what work needs to be done from the message + context.
- Write a clear, short task title.
- Optionally expand into a description that includes the key instructions and important context so someone can do the task without reading the entire chat.
- Infer a deadline only when a date or time is explicitly mentioned or obviously implied.
- Infer an assignee only when it is clear who should own the task.

Output rules:
- title: Required. One short, specific task title (e.g. "Prepare Cloud assignment brief for Jane" or "Send meeting notes to Don").
- description: Optional but recommended. Summarize the work and include crucial details from the chat, but do NOT include entire transcripts.
- deadline: Optional. Only if dates or phrases like "by Friday" or "tomorrow" appear. Convert to YYYY-MM-DD in the user's likely timezone; otherwise leave empty.
- assigned_to: Optional. Only set if the message clearly indicates the responsible person. Use exactly one of the team member IDs from the list above (the part before the colon), otherwise leave empty.`,
    });

    const title = (object.title && object.title.trim()) || message.slice(0, 80).trim() || "New task";

    const basePayload = {
      title,
      description: object.description ?? "",
      deadline: object.deadline ?? "",
      assigned_to: object.assigned_to ?? "",
    };

    // In development, include sensitive OpenRouter config so the client
    // can print it in the browser console for debugging.
    if (process.env.NODE_ENV === "development") {
      return NextResponse.json({
        ...basePayload,
        __debugOpenRouter: {
          OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
          OPENROUTER_BASE_URL: process.env.OPENROUTER_BASE_URL,
        },
      });
    }

    return NextResponse.json(basePayload);
  } catch (err) {
    console.error("[parse-chat-task]", err);
    return NextResponse.json(
      { error: "AI request failed" },
      { status: 502 }
    );
  }
}
