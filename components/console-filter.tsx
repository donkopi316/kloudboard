"use client";

import { useEffect } from "react";

/**
 * Suppress known third-party console noise we cannot fix at the source:
 * - Google FedCM / GSI AbortError and "No available adapters"
 * - Aborted request messages from SSO flows
 * - Twitter API 400 from their login page script
 * - PWA beforeinstallprompt banner message
 */
function shouldSuppressError(args: unknown[]): boolean {
  const str = args.map((a) => (typeof a === "string" ? a : String(a))).join(" ");
  const lower = str.toLowerCase();
  if (lower.includes("fedcm") || lower.includes("gsi_logger")) return true;
  if (lower.includes("aborterror") || lower.includes("aborted without reason")) return true;
  if (lower.includes("no available adapters")) return true;
  if (lower.includes("the request has been aborted")) return true;
  if (lower.includes("banner not shown") && lower.includes("beforeinstallprompt")) return true;
  if (lower.includes("[intervention]") && lower.includes("slow network")) return true;
  if (lower.includes("user declined or dismissed prompt") || lower.includes("api exponential cool down")) return true;
  if (lower.includes("error retrieving a token") || (lower.includes("networkerror") && lower.includes("token"))) return true;
  if (lower.includes("failed to refresh") || lower.includes("error fetching stats for")) return true;
  if (lower.includes("error fetching permissions") || lower.includes("permissions rpc failed")) return true;
  return false;
}

function shouldSuppressWarn(args: unknown[]): boolean {
  const str = args.map((a) => (typeof a === "string" ? a : String(a))).join(" ");
  const lower = str.toLowerCase();
  if (lower.includes("fedcm") || lower.includes("gsi_logger")) return true;
  if (lower.includes("no available adapters")) return true;
  if (lower.includes("[intervention]") && lower.includes("slow network")) return true;
  if (lower.includes("user declined or dismissed prompt") || lower.includes("api exponential cool down")) return true;
  return false;
}

export function ConsoleFilter() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const origError = console.error;
    const origWarn = console.warn;

    console.error = (...args: unknown[]) => {
      if (shouldSuppressError(args)) return;
      origError.apply(console, args);
    };

    console.warn = (...args: unknown[]) => {
      if (shouldSuppressWarn(args)) return;
      origWarn.apply(console, args);
    };

    // Suppress unhandled FedCM/AbortError/NetworkError from third-party auth
    const handleRejection = (event: PromiseRejectionEvent) => {
      const reason = event?.reason;
      const msg = reason?.message ?? "";
      if (reason?.name === "AbortError" || reason?.name === "NetworkError") {
        event.preventDefault();
        event.stopImmediatePropagation?.();
      }
      if (msg.includes("aborted") || msg.includes("retrieving a token")) {
        event.preventDefault();
        event.stopImmediatePropagation?.();
      }
    };
    window.addEventListener("unhandledrejection", handleRejection, true);

    return () => {
      console.error = origError;
      console.warn = origWarn;
      window.removeEventListener("unhandledrejection", handleRejection, true);
    };
  }, []);

  return null;
}
