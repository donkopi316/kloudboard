import type { SupabaseClient } from "@supabase/supabase-js";
import type { RevenueShareRule, ApplyRevenueShareResult } from "@/lib/types/revenue-share.types";

export async function fetchRevenueShareRules(
  supabase: SupabaseClient,
  projectId: string
): Promise<RevenueShareRule[]> {
  const { data, error } = await supabase
    .from("revenue_share_rules")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createRevenueShareRule(
  supabase: SupabaseClient,
  rule: Omit<RevenueShareRule, "id" | "created_at" | "updated_at">
): Promise<RevenueShareRule> {
  const { data, error } = await supabase
    .from("revenue_share_rules")
    .insert(rule)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateRevenueShareRule(
  supabase: SupabaseClient,
  ruleId: string,
  updates: Partial<Pick<RevenueShareRule, "name" | "percentage" | "category_ids" | "assigned_to" | "is_enabled">>
): Promise<RevenueShareRule> {
  const { data, error } = await supabase
    .from("revenue_share_rules")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", ruleId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteRevenueShareRule(
  supabase: SupabaseClient,
  ruleId: string
): Promise<void> {
  const { error } = await supabase
    .from("revenue_share_rules")
    .delete()
    .eq("id", ruleId);

  if (error) throw error;
}

export async function applyRevenueShareRules(
  supabase: SupabaseClient,
  projectId: string,
  userId: string,
  income: {
    id: string;
    name: string;
    amount: number;
    date: string;
    category_id: string | null;
  }
): Promise<ApplyRevenueShareResult> {
  const result: ApplyRevenueShareResult = { created: 0, errors: [] };

  let rules: RevenueShareRule[];
  try {
    rules = await fetchRevenueShareRules(supabase, projectId);
  } catch {
    result.errors.push("Failed to fetch revenue share rules");
    return result;
  }

  const enabledRules = rules.filter((r) => r.is_enabled);
  if (enabledRules.length === 0) return result;

  for (const rule of enabledRules) {
    try {
      // Check category filter
      if (
        rule.category_ids.length > 0 &&
        (!income.category_id || !rule.category_ids.includes(income.category_id))
      ) {
        continue;
      }

      const amount = Math.round((income.amount * rule.percentage) / 100 * 100) / 100;
      const categoryId =
        (rule.category_ids.length > 0 ? rule.category_ids[0] : null) ?? income.category_id ?? null;

      const expenseData: Record<string, unknown> = {
        user_id: userId,
        project_id: projectId,
        name: `${rule.name} — ${income.name}`,
        amount,
        date: income.date,
        notes: `Auto-generated: ${rule.percentage}% revenue share from "${income.name}"`,
        is_recurring: false,
        revenue_share_rule_id: rule.id,
        source_income_id: income.id,
        category_id: categoryId,
      };

      if (rule.assigned_to) {
        // In the current schema, `expenses.assigned_to` is an array column
        // (e.g. ["<uuid>"]). Keep using a single‑element array so the type
        // matches existing rows and inserts succeed.
        expenseData.assigned_to = [rule.assigned_to];
      }

      const { error } = await supabase.from("expenses").insert(expenseData);

      if (error) {
        result.errors.push(`Rule "${rule.name}": ${error.message}`);
      } else {
        result.created++;
      }
    } catch (err) {
      result.errors.push(`Rule "${rule.name}": ${err instanceof Error ? err.message : "Unknown error"}`);
    }
  }

  return result;
}

/** Income row minimal shape needed for applyRevenueShareRules */
export interface IncomeForRevenueShare {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id: string | null;
}

/**
 * Apply revenue share rules to existing income that does not yet have generated expenses.
 * Use this to backfill expenses for income that was added before rules existed or before the feature was used.
 */
export async function applyRevenueShareRulesToExistingIncome(
  supabase: SupabaseClient,
  projectId: string,
  userId: string
): Promise<{ applied: number; created: number; errors: string[] }> {
  const result = { applied: 0, created: 0, errors: [] as string[] };

  const { data: incomeRows, error: incomeError } = await supabase
    .from("income")
    .select("id, name, amount, date, category_id")
    .eq("project_id", projectId)
    .order("date", { ascending: false });

  if (incomeError) {
    result.errors.push(`Failed to load income: ${incomeError.message}`);
    return result;
  }
  if (!incomeRows?.length) return result;

  const { data: existingExpenses, error: expError } = await supabase
    .from("expenses")
    .select("source_income_id")
    .eq("project_id", projectId)
    .not("source_income_id", "is", null);

  if (expError) {
    result.errors.push(`Failed to load existing expenses: ${expError.message}`);
    return result;
  }

  const incomeIdsWithExpenses = new Set(
    (existingExpenses || []).map((e: { source_income_id: string }) => e.source_income_id).filter(Boolean)
  );

  for (const row of incomeRows as IncomeForRevenueShare[]) {
    if (incomeIdsWithExpenses.has(row.id)) continue;

    const shareResult = await applyRevenueShareRules(supabase, projectId, userId, {
      id: row.id,
      name: row.name,
      amount: Number(row.amount),
      date: row.date,
      category_id: row.category_id ?? null,
    });

    if (shareResult.created > 0) {
      result.applied++;
      result.created += shareResult.created;
    }
    result.errors.push(...shareResult.errors);
  }

  return result;
}
