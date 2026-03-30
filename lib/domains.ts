/** Canonical base URLs for each domain — no trailing slash. */
export const MARKETING_DOMAIN =
  process.env.NEXT_PUBLIC_MARKETING_URL || "https://kloudboard.com";
export const APP_DOMAIN =
  process.env.NEXT_PUBLIC_APP_URL || "https://app.kloudboard.com";

/**
 * Public hostname for domain routing when the app sits behind CloudFront / Amplify.
 * The origin often sees an internal Host; X-Forwarded-Host carries the viewer host.
 */
export function hostnameFromRequestHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-host");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.replace(/:\d+$/, "");
  }
  const host = headers.get("host") ?? "";
  return host.replace(/:\d+$/, "");
}

/** Routes that belong on the marketing domain (kloudboard.com). */
export const MARKETING_ROUTES = [
  "/pricing",
  "/roadmap",
  "/blog",
  "/contact",
  "/careers",
  "/terms",
  "/privacy",
  "/refund",
  "/beta",
  "/affiliate",
];

/**
 * Check if the hostname is the marketing domain (kloudboard.com but NOT app.kloudboard.com).
 * Returns false for localhost / dev environments.
 */
export function isMarketingHost(host: string): boolean {
  const h = host.replace(/:\d+$/, ""); // strip port
  return h === "kloudboard.com" || h === "www.kloudboard.com";
}

/**
 * Check if the hostname is the app domain (app.kloudboard.com).
 * Returns false for localhost / dev environments.
 */
export function isAppHost(host: string): boolean {
  const h = host.replace(/:\d+$/, ""); // strip port
  return h === "app.kloudboard.com";
}
