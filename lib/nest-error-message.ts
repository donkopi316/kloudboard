/**
 * Normalize NestJS exception bodies where `message` may be a string or string[].
 */
export function getNestErrorMessage(
  json: Record<string, unknown> | null | undefined,
  fallback: string,
): string {
  if (!json) return fallback;
  const m = json.message ?? json.error;
  if (Array.isArray(m)) {
    const parts = m.filter((x): x is string => typeof x === "string");
    return parts.length > 0 ? parts.join(" ") : fallback;
  }
  if (typeof m === "string" && m.trim()) return m;
  return fallback;
}
