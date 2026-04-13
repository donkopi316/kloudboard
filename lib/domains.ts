/** Canonical base URLs for each domain — no trailing slash. */
export const MARKETING_DOMAIN =
  process.env.NEXT_PUBLIC_MARKETING_URL || "https://kloudboard.com";
export const APP_DOMAIN =
  process.env.NEXT_PUBLIC_APP_URL || "https://app.kloudboard.com";

/** Normalize host for comparisons (CloudFront / DNS may send mixed case or a trailing dot). */
export function normalizeHostname(host: string): string {
  return host
    .trim()
    .replace(/:\d+$/, "")
    .replace(/\.$/, "")
    .toLowerCase();
}

/**
 * Public hostname for domain routing when the app sits behind CloudFront / Amplify.
 * The origin often sees an internal Host; X-Forwarded-Host carries the viewer host.
 */
export function hostnameFromRequestHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-host");
  if (forwarded) {
    const candidates = forwarded.split(",").map((h) => normalizeHostname(h));
    const appLike = candidates.find((h) => h === "app.kloudboard.com");
    if (appLike) return appLike;
    const marketingLike = candidates.find(
      (h) => h === "kloudboard.com" || h === "www.kloudboard.com",
    );
    if (marketingLike) return marketingLike;
    const first = candidates.find(Boolean);
    if (first) return first;
  }
  // RFC 7239 Forwarded: host=example.com
  const fwd = headers.get("forwarded");
  if (fwd) {
    const parts = fwd.split(",");
    for (const part of parts) {
      const m = /(?:^|;)\s*host=([^;]+)/i.exec(part);
      if (m) {
        const raw = m[1].trim().replace(/^"|"$/g, "");
        const h = normalizeHostname(raw);
        if (h) return h;
      }
    }
  }
  const host = headers.get("host") ?? "";
  return normalizeHostname(host);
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
 * In dev, bare `localhost` (no subdomain) is treated as the marketing host.
 */
export function isMarketingHost(host: string): boolean {
  const h = normalizeHostname(host);
  return h === "kloudboard.com" || h === "www.kloudboard.com" || h === "localhost";
}

/**
 * Check if the hostname is the app domain (app.kloudboard.com).
 * In dev, `app.localhost` is treated as the app host.
 */
export function isAppHost(host: string): boolean {
  const h = normalizeHostname(host);
  return h === "app.kloudboard.com" || h === "app.localhost";
}

/** True when the request URL's hostname is the app domain (fallback if proxy headers are wrong). */
export function isAppHostnameFromUrl(hostname: string): boolean {
  return normalizeHostname(hostname) === "app.kloudboard.com";
}
