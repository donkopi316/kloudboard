import { NextRequest, NextResponse } from "next/server";
import { generateObject } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";
import type { LanguageModel } from "ai";
import { metaLlama, metaLlamaModelName } from "@/lib/llm/meta-llama";

const taskSchema = z.object({
  title: z.string().describe("Short, actionable task title"),
  description: z.string().optional().describe("Brief context or details about the task"),
  deadline: z.string().optional().describe("Deadline in YYYY-MM-DD format, only if explicitly stated"),
  assigned_to: z.string().optional().describe("User ID of the person responsible for the task"),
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
  const senderId: string = (body as any).sender_id ?? "";

  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1";
  if (!apiKey) {
    return fallbackFromMessage(message);
  }

  const openrouter = createOpenAI({ apiKey, baseURL });

  try {
    // If Meta Llama is not configured, fall back to a simple heuristic.
    if (!process.env.OPENROUTER_API_KEY) {
      return fallbackFromMessage(message);
    }
    const contextBlock = context.length
      ? context
        .map((m: { content: string; user_name?: string; created_at?: string }) =>
          `[${m.created_at ?? ""}] ${m.user_name ?? "Someone"}: ${m.content}`
        )
        .join("\n")
      : "No additional context.";
    const membersBlock =
      teamMembers.length > 0
        ? teamMembers.map((m) => `- ID: "${m.id}" — Name: "${m.name ?? "Unknown"}"`).join("\n")
        : "No team members listed.";

    const { object } = await generateObject({
      model: openrouter("openai/gpt-4o-mini") as LanguageModel,
      schema: taskSchema,
      prompt: `You are a task extraction assistant for a team collaboration tool. Analyze the chat message and surrounding conversation context to create a task.

TARGET MESSAGE (the message the user wants to turn into a task):
"${message}"

CONVERSATION CONTEXT (surrounding messages for understanding):
${contextBlock}

TEAM MEMBERS:
${membersBlock}

MESSAGE SENDER ID: "${senderId}"

INSTRUCTIONS:

1. **title** (required): Create a short, actionable task title. Use verb-first format (e.g. "Review design mockups", "Send invoice to client", "Update homepage copy"). Do NOT just repeat the message — distill it into a clear task.

2. **description** (optional): Add a brief description ONLY if the message or context contains extra details, requirements, or specifications that wouldn't fit in the title. Keep it concise. Omit if the title is self-explanatory.

3. **deadline** (optional): Extract a deadline ONLY if a specific date is explicitly mentioned in the message or context (e.g. "by Friday", "due March 20", "before end of week"). Convert relative dates to absolute YYYY-MM-DD format based on today. Do NOT infer or guess deadlines — only extract when clearly stated.

4. **assigned_to** (optional): Determine who should do this task. Use the exact user ID from the team members list.
   - If the message says something like "Hey [Name], can you..." or "@[Name] please do..." — assign to that person.
   - If the message is a self-directed task like "I need to..." or "I'll handle..." — assign to the message sender.
   - If the message is a general request or instruction with no clear assignee — assign to the message sender (ID: "${senderId}").
   - Match names flexibly (first name, nickname, partial match).`,
    });

    const title = (object.title && object.title.trim()) || message.slice(0, 80).trim() || "New task";

    // Return only the task fields; keep OpenRouter config server-side.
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
