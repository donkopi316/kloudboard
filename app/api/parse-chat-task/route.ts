import { NextRequest, NextResponse } from "next/server";
import { generateObject } from "ai";
import { openai } from "@ai-sdk/openai";
import { z } from "zod";
import type { LanguageModel } from "ai";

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

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return fallbackFromMessage(message);
  }

  try {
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
      model: openai("gpt-4o-mini") as LanguageModel,
      schema: taskSchema,
      prompt: `You are a task extraction assistant. Given a chat message and optional context, extract or infer a single task.

Chat message to turn into a task:
"${message}"

Recent conversation context:
${contextBlock}

Team members (use the exact "id" as assigned_to if you assign someone; only assign if the message clearly implies who should do it):
${membersBlock}

Rules:
- title: Required. One short, clear task title (e.g. "Review design mockups" or "Send meeting notes to Don").
- description: Optional. Only if there is extra detail worth keeping.
- deadline: Optional. Only if a date or time is mentioned or strongly implied. Use YYYY-MM-DD.
- assigned_to: Optional. Only if the message clearly indicates who should do the task. Use exactly one of the team member IDs from the list above, or leave empty.`,
    });

    const title = (object.title && object.title.trim()) || message.slice(0, 80).trim() || "New task";
    return NextResponse.json({
      title,
      description: object.description ?? "",
      deadline: object.deadline ?? "",
      assigned_to: object.assigned_to ?? "",
    });
  } catch (err) {
    console.error("[parse-chat-task]", err);
    return NextResponse.json(
      { error: "AI request failed" },
      { status: 502 }
    );
  }
}
