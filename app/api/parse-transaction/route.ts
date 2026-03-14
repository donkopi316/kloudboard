import { NextRequest, NextResponse } from "next/server";
import { generateObject } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";
import type { LanguageModel } from "ai";

const transactionSchema = z.object({
  name: z.string().describe("Short, clear title for the transaction (e.g. 'Adobe Creative Cloud', 'Website redesign project')"),
  amount: z.number().positive().describe("The monetary amount of the transaction"),
  date: z.string().describe("Date in YYYY-MM-DD format. Use today's date if not specified"),
  category: z.string().optional().describe("Best-fit category name for this transaction (e.g. 'Software', 'Marketing', 'Freelance', 'Client project')"),
  notes: z.string().optional().describe("Any additional details or context mentioned that don't fit in other fields"),
  is_recurring: z.boolean().describe("Whether this is a recurring/subscription payment"),
  recurring_interval: z.enum(["weekly", "monthly", "yearly"]).optional().describe("How often the recurring payment happens"),
  assigned_to: z.string().optional().describe("User ID of the team member this transaction is assigned to"),
});

function fallbackParse(message: string, type: string) {
  // Try to extract amount from the message
  const amountMatch = message.match(/\$?\d[\d,]*\.?\d*/);
  const amount = amountMatch ? parseFloat(amountMatch[0].replace(/[$,]/g, "")) : 0;

  return NextResponse.json({
    data: {
      name: message.slice(0, 80).trim() || `New ${type}`,
      amount,
      date: new Date().toISOString().split("T")[0],
      is_recurring: false,
    },
  });
}

export async function POST(request: NextRequest) {
  let body: {
    message?: string;
    type?: string;
    existingCategories?: string[];
    existingPaymentSources?: string[];
    teamMembers?: { id: string; name?: string }[];
    currentData?: Record<string, unknown>;
    isEditing?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const message = body.message ?? "";
  const type = body.type ?? "expense";
  const existingCategories = body.existingCategories ?? [];
  const teamMembers = body.teamMembers ?? [];
  const isEditing = body.isEditing ?? false;

  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1";

  if (!apiKey) {
    return fallbackParse(message, type);
  }

  const openrouter = createOpenAI({ apiKey, baseURL });

  const today = new Date().toISOString().split("T")[0];

  const categoriesBlock = existingCategories.length > 0
    ? `Existing categories: ${existingCategories.join(", ")}\nPrefer using an existing category if it fits. Only suggest a new category name if none of the existing ones are appropriate.`
    : "No existing categories. Suggest a good category name for this transaction.";

  const membersBlock = teamMembers.length > 0
    ? teamMembers.map((m) => `- ID: "${m.id}" — Name: "${m.name ?? "Unknown"}"`).join("\n")
    : "No team members listed.";

  try {
    const { object } = await generateObject({
      model: openrouter("openai/gpt-4o-mini") as LanguageModel,
      schema: transactionSchema,
      prompt: `You are a financial transaction parser for a team workspace tool. Parse the user's natural language input into structured ${type} data.

TODAY'S DATE: ${today}

USER INPUT:
"${message}"

${isEditing ? "MODE: The user is EDITING an existing transaction. Only update the fields they mention." : "MODE: Creating a new transaction. Fill in as many fields as possible."}

${categoriesBlock}

TEAM MEMBERS:
${membersBlock}

INSTRUCTIONS:

1. **name** (required): Create a short, professional title for this ${type}. Examples: "Adobe Creative Cloud", "Q1 Marketing Campaign", "Client website project". Do NOT just repeat the user's input verbatim — distill it into a clean, concise title.

2. **amount** (required): Extract the monetary amount. Look for numbers with or without currency symbols. Parse "125 per month" as 125, "2k" as 2000, etc.

3. **date** (required): Use today's date (${today}) unless the user specifies a different date. Parse relative dates like "last Monday", "March 1st", etc. into YYYY-MM-DD format.

4. **category** (optional): Assign the most fitting category. Common categories include: Software, Marketing, Office, Equipment, Travel, Freelance, Consulting, Subscriptions, Utilities, Design, Development, Client Project, Salary, Revenue Share. Use existing categories when possible.

5. **notes** (optional): Include any extra details the user mentioned that don't fit in other fields. For example, if they describe what the subscription includes, or add context about a project.

6. **is_recurring** (required): Set to true if the input mentions subscriptions, monthly/weekly/yearly payments, recurring charges, or ongoing costs. Keywords: "subscription", "monthly", "per month", "recurring", "every week", "annually", "per year".

7. **recurring_interval** (optional, only if is_recurring is true): Determine the frequency — "weekly", "monthly", or "yearly". Default to "monthly" for subscriptions unless otherwise specified.

8. **assigned_to** (optional): If the user mentions a team member by name, match them to the correct user ID from the team members list. Match names flexibly (first name, nickname, partial match). If no person is mentioned or the person isn't in the team, omit this field.`,
    });

    return NextResponse.json({
      data: {
        name: object.name?.trim() || message.slice(0, 80).trim() || `New ${type}`,
        amount: object.amount || 0,
        date: object.date || today,
        category: object.category || undefined,
        notes: object.notes || undefined,
        is_recurring: object.is_recurring ?? false,
        recurring_interval: object.recurring_interval || undefined,
        assigned_to: object.assigned_to || undefined,
      },
    });
  } catch (err) {
    console.error("[parse-transaction]", err);
    return NextResponse.json(
      { error: "AI request failed" },
      { status: 502 },
    );
  }
}
