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
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return <>{fallback}</>;
  return <>{children}</>;
}
