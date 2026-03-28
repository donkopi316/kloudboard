/**
 * Expands a single recurring entry into multiple virtual occurrences.
 * Non-recurring entries are returned as-is (array of one).
 *
 * Each virtual occurrence copies all fields from the parent but overrides `date`.
 * The `_virtual` flag marks generated rows; `_parentId` links back to the original.
 *
 * Calendar dates (YYYY-MM-DD) are expanded using the user's local calendar — not
 * `toISOString()` — so monthly series line up with Jan/Feb/Mar in charts.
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

/** YYYY-MM-DD portion if the string starts with a valid calendar date. */
function normalizeYmd(raw: string | undefined): string | null {
  if (!raw) return null;
  const ymd = raw.split("T")[0];
  return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : null;
}

/**
 * First day of the series: earliest calendar day between `date` and `recurring_start_date`.
 * Handles legacy rows where `recurring_start_date` was "next payment" one interval ahead of `date`.
 */
function seriesStartYmd(item: RecurringExpandable): string | null {
  const d = normalizeYmd(item.date);
  const r = normalizeYmd(item.recurring_start_date);
  if (d && r) return d <= r ? d : r;
  return d || r;
}

function parseLocalYmd(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const mon = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  if (Number.isNaN(y) || Number.isNaN(mon) || Number.isNaN(day)) return null;
  return new Date(y, mon, day);
}

function formatLocalYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Month key (YYYY-MM) for charts and filters. For plain YYYY-MM-DD strings, uses the
 * written calendar month (no UTC shift from `new Date("YYYY-MM-DD")`).
 */
export function calendarMonthKey(dateString: string): string {
  const ymd = dateString.split("T")[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd.slice(0, 7);
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Calendar day key (YYYY-MM-DD) for chart buckets; avoids UTC shift for plain date strings. */
export function calendarDayKey(dateString: string): string {
  const ymd = dateString.split("T")[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Localized month name (e.g. "January") for the calendar month of a `YYYY-MM-DD` string. */
export function calendarMonthLongLabel(dateString: string, locale: string = "en-US"): string {
  const key = calendarMonthKey(dateString);
  const parts = key.split("-");
  if (parts.length !== 2) {
    return new Date(dateString).toLocaleDateString(locale, { month: "long" });
  }
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(y) || Number.isNaN(m)) {
    return new Date(dateString).toLocaleDateString(locale, { month: "long" });
  }
  return new Date(y, m - 1, 1).toLocaleDateString(locale, { month: "long" });
}

export function calendarYearFromDateString(dateString: string): number {
  const ymd = dateString.split("T")[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return parseInt(ymd.slice(0, 4), 10);
  return new Date(dateString).getFullYear();
}

export function calendarMonthNumberFromDateString(dateString: string): string {
  const ymd = dateString.split("T")[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd.slice(5, 7);
  return String(new Date(dateString).getMonth() + 1).padStart(2, "0");
}

/**
 * Short UI label (e.g. "Jan 27") for stored `YYYY-MM-DD` values.
 * Avoids `new Date("YYYY-MM-DD")` which is parsed as UTC and often shows the previous calendar day in the Americas.
 */
export function formatCalendarDateShort(
  dateString: string,
  locale: string = "en-US"
): string {
  const ymd = dateString.split("T")[0];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) {
    return new Date(dateString).toLocaleDateString(locale, { month: "short", day: "numeric" });
  }
  const y = parseInt(m[1], 10);
  const mon = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  if (Number.isNaN(y) || Number.isNaN(mon) || Number.isNaN(day)) {
    return new Date(dateString).toLocaleDateString(locale, { month: "short", day: "numeric" });
  }
  return new Date(y, mon, day).toLocaleDateString(locale, { month: "short", day: "numeric" });
}

/** Same as {@link formatCalendarDateShort} but includes the year (e.g. for toasts). */
export function formatCalendarDateFull(dateString: string, locale: string = "en-US"): string {
  const ymd = dateString.split("T")[0];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) {
    return new Date(dateString).toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  const y = parseInt(m[1], 10);
  const mon = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  if (Number.isNaN(y) || Number.isNaN(mon) || Number.isNaN(day)) {
    return new Date(dateString).toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  return new Date(y, mon, day).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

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
    if (!item.is_recurring || !item.recurring_interval) {
      result.push({ ...item });
      continue;
    }

    const startYmd = seriesStartYmd(item);
    if (!startYmd) {
      result.push({ ...item });
      continue;
    }

    let current = parseLocalYmd(startYmd);
    if (!current) {
      result.push({ ...item });
      continue;
    }

    const interval = item.recurring_interval;
    const cancelDate = item.recurring_cancelled_at
      ? new Date(item.recurring_cancelled_at + "T23:59:59")
      : null;

    let occurrenceNumber = 0;
    const MAX_OCCURRENCES = 120; // safety cap

    while (current <= endDate && occurrenceNumber < MAX_OCCURRENCES) {
      if (cancelDate && current > cancelDate) break;

      const dateStr = formatLocalYmd(current);
      occurrenceNumber++;

      if (occurrenceNumber === 1) {
        result.push({
          ...item,
          date: dateStr,
          _occurrenceNumber: occurrenceNumber,
        });
      } else {
        result.push({
          ...item,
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
