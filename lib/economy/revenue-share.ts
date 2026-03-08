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
      };

      if (rule.assigned_to) {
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
