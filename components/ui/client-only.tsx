"use client";

import * as React from "react";

/**
 * Renders children only after mount. Use to avoid hydration mismatches
 * from components that generate different markup on server vs client
 * (e.g. Radix UI Select with aria-controls IDs).
 */
export function ClientOnly({
  children,
  fallback = null,
}: {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  // Render fallback during server-side render to avoid mismatches,
  // and render children immediately on the client.
  if (typeof window === "undefined") {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}
