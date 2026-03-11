/**
 * Expands a single recurring entry into multiple virtual occurrences.
 * Non-recurring entries are returned as-is (array of one).
 *
 * Each virtual occurrence copies all fields from the parent but overrides `date`.
 * The `_virtual` flag marks generated rows; `_parentId` links back to the original.
 */

export interface RecurringExpandable {
  id: string;
  date: string;
  amount: number;
  is_recurring: boolean;
  recurring_interval?: string;
  recurring_start_date?: string;
  recurring_cancelled_at?: string;
}

export type WithVirtualMeta<T> = T & {
  /** true for generated occurrences (not the original DB row) */
  _virtual?: boolean;
  /** id of the parent recurring entry */
  _parentId?: string;
  /** occurrence number (1-based) */
  _occurrenceNumber?: number;
};

function addInterval(current: Date, interval: string): Date {
  const next = new Date(current);
  if (interval === "weekly") {
    next.setDate(next.getDate() + 7);
  } else if (interval === "yearly") {
    next.setFullYear(next.getFullYear() + 1);
  } else if (interval.startsWith("custom_")) {
    const days = parseInt(interval.replace("custom_", ""), 10);
    next.setDate(next.getDate() + (days > 0 ? days : 30));
  } else {
    // monthly (default)
    next.setMonth(next.getMonth() + 1);
  }
  return next;
}

/**
 * Expand recurring items into individual occurrences.
 *
 * @param items - The raw DB entries
 * @param horizon - Generate occurrences up to this date (default: end of current month)
 * @returns Expanded array with virtual entries mixed in
 */
export function expandRecurring<T extends RecurringExpandable>(
  items: T[],
  horizon?: string
): WithVirtualMeta<T>[] {
  const now = new Date();
  const defaultHorizon = new Date(now.getFullYear(), now.getMonth() + 1, 0); // end of current month
  const endDate = horizon ? new Date(horizon + "T23:59:59") : defaultHorizon;

  const result: WithVirtualMeta<T>[] = [];

  for (const item of items) {
    if (!item.is_recurring || !item.recurring_interval || !item.recurring_start_date) {
      // Non-recurring: pass through as-is
      result.push({ ...item });
      continue;
    }

    const interval = item.recurring_interval;
    const cancelDate = item.recurring_cancelled_at
      ? new Date(item.recurring_cancelled_at + "T23:59:59")
      : null;

    let current = new Date(item.recurring_start_date + "T00:00:00");
    let occurrenceNumber = 0;
    const MAX_OCCURRENCES = 120; // safety cap

    while (current <= endDate && occurrenceNumber < MAX_OCCURRENCES) {
      const dateStr = current.toISOString().split("T")[0];

      // Stop if past cancellation date
      if (cancelDate && current > cancelDate) break;

      occurrenceNumber++;

      if (occurrenceNumber === 1) {
        // First occurrence = the original row
        result.push({
          ...item,
          date: dateStr,
          _occurrenceNumber: occurrenceNumber,
        });
      } else {
        // Virtual occurrence
        result.push({
          ...item,
          // Use a deterministic virtual id so React keys are stable
          id: `${item.id}__v${occurrenceNumber}`,
          date: dateStr,
          _virtual: true,
          _parentId: item.id,
          _occurrenceNumber: occurrenceNumber,
        });
      }

      current = addInterval(current, interval);
    }
  }

  return result;
}
