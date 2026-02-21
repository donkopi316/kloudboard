import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Canonical current user id for shared state (e.g. tasks). Use everywhere so chat and Tasks page see the same list. */
export function getCurrentUserId(user: { id?: string; user?: { id?: string } } | null | undefined): string {
  if (!user) return "mock-user-1";
  return (user as { id?: string; user?: { id?: string } }).id ?? (user as { user?: { id?: string } }).user?.id ?? "mock-user-1";
}
