import { NextRequest, NextResponse } from "next/server";
import { generateObject } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";
import type { LanguageModel } from "ai";

const transactionSchema = z.object({
  name: z
    .string()
    .describe(
      "Short, clear title for the transaction (e.g. 'Adobe Creative Cloud', 'Website redesign project')",
    ),
  amount: z
    .number()
    .positive()
    .describe("The monetary amount of the transaction"),
  date: z
    .string()
    .describe(
      "Date in YYYY-MM-DD format. If the user specifies an exact date, use that exact date. If they describe work or payment for a particular month (e.g. 'for February 2026') but no specific day, use the LAST day of that month in that year. If they only mention a month without a year (e.g. 'for February'), assume the current year. Only fall back to today's date if no date or period can be inferred at all.",
    ),
  category: z
    .string()
    .optional()
    .describe(
      "Best-fit category name for this transaction (e.g. 'Software', 'Marketing', 'Freelance', 'Client project')",
    ),
  notes: z
    .string()
    .optional()
    .describe(
      "Any additional details or context mentioned that don't fit in other fields",
    ),
  is_recurring: z
    .boolean()
    .describe("Whether this is a recurring/subscription payment"),
  recurring_interval: z
    .enum(["weekly", "monthly", "yearly"])
    .optional()
    .describe("How often the recurring payment happens"),
  payment_source: z
    .string()
    .optional()
    .describe(
      "Name of the payment method or income source (e.g. 'Stripe', 'PayPal', 'Bank transfer', 'Cash'). Only set if the user clearly mentions it.",
    ),
  mentioned_person_name: z
    .string()
    .optional()
    .describe(
      "The exact name of the person mentioned in the input, if any. Do NOT guess — only extract if a person's name is clearly stated.",
    ),
});

/**
 * Strict name matching: only assign if the mentioned name is a close match
 * to an actual team member. Compares lowercase, checks if the mentioned name
 * is contained in the member's full name or vice versa, but requires at least
 * 3 characters to avoid false positives on very short strings.
 */
function findTeamMember(
  mentionedName: string | undefined,
  teamMembers: { id: string; name?: string }[],
): string | undefined {
  if (!mentionedName || mentionedName.length < 2 || teamMembers.length === 0) return undefined;

  const mentioned = mentionedName.toLowerCase().trim();

  for (const member of teamMembers) {
    const memberName = (member.name ?? "").toLowerCase().trim();
    if (!memberName) continue;

    // Exact match
    if (memberName === mentioned) return member.id;

    // First name exact match (e.g. "arpit" matches "Arpit Sharma")
    const firstName = memberName.split(/\s+/)[0];
    if (firstName === mentioned) return member.id;

    // Last name exact match
    const nameParts = memberName.split(/\s+/);
    if (nameParts.length > 1 && nameParts[nameParts.length - 1] === mentioned) return member.id;
  }

  return undefined;
}

/**
 * Given a transaction date and recurring interval, compute the next payment date.
 * For monthly: same day next month. For weekly: +7 days. For yearly: same day next year.
 */
/**
 * Compute next payment date using pure string/number math to avoid
 * timezone issues with Date objects and toISOString().
 */
function computeNextPaymentDate(dateStr: string, interval: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;

  let year = parseInt(parts[0], 10);
  let month = parseInt(parts[1], 10); // 1-12
  const day = parseInt(parts[2], 10);

  if (isNaN(year) || isNaN(month) || isNaN(day)) return dateStr;

  switch (interval) {
    case "weekly": {
      // Use UTC to avoid timezone shifts
      const d = new Date(Date.UTC(year, month - 1, day + 7));
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    }
    case "monthly":
      month += 1;
      if (month > 12) { month = 1; year += 1; }
      break;
    case "yearly":
      year += 1;
      break;
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function fallbackParse(message: string, type: string) {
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

  const categoriesBlock =
    existingCategories.length > 0
      ? `Existing categories: ${existingCategories.join(
          ", ",
        )}\nPrefer using an existing category if it fits. Only suggest a new category name if none of the existing ones are appropriate.`
      : "No existing categories. Suggest a good category name for this transaction.";

  const membersBlock =
    teamMembers.length > 0
      ? teamMembers.map((m) => `- Name: "${m.name ?? "Unknown"}"`).join("\n")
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

TEAM MEMBERS (for reference only):
${membersBlock}

INSTRUCTIONS:

1. **name** (required): Create a short, professional title for this ${type}. Examples: "Adobe Creative Cloud", "Q1 Marketing Campaign", "Client website project". Do NOT just repeat the user's input verbatim — distill it into a clean, concise title.

2. **amount** (required): Extract the monetary amount. Look for numbers with or without currency symbols. Parse "125 per month" as 125, "2k" as 2000, etc.

3. **date** (required): If the user specifies an exact date (e.g. "March 16, 2026" or "2005.3.16"), use that exact date. If they describe work or payment **for a specific month** like "for February 2026" or "for the month of February", but no exact day, use the **LAST day of that month** in that year. If they only mention a month without a year (e.g. "for February"), assume the **current year** (${today.slice(0, 4)}). Parse relative dates like "last Monday", "March 1st", etc. into YYYY-MM-DD format. Only fall back to today's date (${today}) if the input does not imply any specific date or month at all.

4. **category** (optional): Assign the most fitting category. Common categories include: Software, Marketing, Office, Equipment, Travel, Freelance, Consulting, Subscriptions, Utilities, Design, Development, Client Project, Salary, Revenue Share. Use existing categories when possible.

5. **notes** (optional): Include any extra details the user mentioned that don't fit in other fields. For example, if they describe what the subscription includes, or add context about a project.

6. **is_recurring** (required): Set to true if the input mentions subscriptions, monthly/weekly/yearly payments, recurring charges, or ongoing costs. Keywords: "subscription", "monthly", "per month", "recurring", "every week", "annually", "per year".

7. **recurring_interval** (optional, only if is_recurring is true): Determine the frequency — "weekly", "monthly", or "yearly". Default to "monthly" for subscriptions unless otherwise specified.

8. **payment_source** (optional): If the user clearly mentions how the money is paid or received (e.g. "via Stripe", "by bank transfer", "through PayPal", "in cash"), set this to a short name for that method (for example "Stripe", "Bank transfer", "PayPal", "Cash"). Otherwise, omit this field.

9. **mentioned_person_name** (optional): Extract the EXACT name of a person mentioned in the input, if any. ONLY extract a name if the user explicitly mentions a specific person (e.g. "for Arpit", "assigned to John"). Do NOT guess or infer. If no person is clearly mentioned, omit this field entirely.`,
    });

    // Strict server-side matching: only assign if the AI-extracted name closely matches a team member
    const assignedTo = findTeamMember(object.mentioned_person_name, teamMembers);

    const transactionDate = object.date || today;
    const isRecurring = object.is_recurring ?? false;
    const recurringInterval = object.recurring_interval || undefined;

    // Compute recurring_start_date as the next payment date (same day, one interval ahead)
    const recurringStartDate = isRecurring && recurringInterval
      ? computeNextPaymentDate(transactionDate, recurringInterval)
      : undefined;

    return NextResponse.json({
      data: {
        name:
          object.name?.trim() || message.slice(0, 80).trim() || `New ${type}`,
        amount: object.amount || 0,
        date: transactionDate,
        category: object.category || undefined,
        notes: object.notes || undefined,
        is_recurring: isRecurring,
        recurring_interval: recurringInterval,
        recurring_start_date: recurringStartDate,
        payment_source: object.payment_source || undefined,
        assigned_to: assignedTo,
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
