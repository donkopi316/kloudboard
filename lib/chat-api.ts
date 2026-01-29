/**
 * Base URL for backend APIs (e.g. port 5000 in dev). Use for chat, drive, and any server API.
 */
export function getBackendBase(): string {
  if (typeof window !== "undefined" && window.location.port === "3000") {
    return "http://localhost:5000";
  }
  const base = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
  return base.replace(/\/$/, "").replace(/\/api$/, "");
}

/** @deprecated Use getBackendBase. Kept for backward compatibility with chat callers. */
export function getChatBackendBase(): string {
  return getBackendBase();
}
