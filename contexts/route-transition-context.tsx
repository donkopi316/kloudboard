"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

type RouteTransitionContextValue = {
  pending: boolean;
  beginRouteTransition: () => void;
};

const RouteTransitionContext = createContext<RouteTransitionContextValue | null>(
  null,
);

export function RouteTransitionProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setPending(false);
  }, [pathname]);

  const beginRouteTransition = useCallback(() => {
    setPending(true);
  }, []);

  const value = useMemo(
    () => ({ pending, beginRouteTransition }),
    [pending, beginRouteTransition],
  );

  return (
    <RouteTransitionContext.Provider value={value}>
      {children}
    </RouteTransitionContext.Provider>
  );
}

export function useRouteTransition(): RouteTransitionContextValue {
  const ctx = useContext(RouteTransitionContext);
  if (!ctx) {
    return { pending: false, beginRouteTransition: () => {} };
  }
  return ctx;
}

/** NProgress-style sliding bar at the top of `<main>` during route transitions. */
export function RouteTransitionMainBar() {
  const { pending } = useRouteTransition();
  if (!pending) return null;
  return (
    <div
      className="pointer-events-none absolute left-0 right-0 top-0 z-50 h-[3px] overflow-hidden rounded-t-2xl"
      aria-hidden
    >
      <div className="h-full animate-route-progress bg-sky-500 shadow-[0_0_12px_rgba(14,165,233,0.7)]" />
    </div>
  );
}
