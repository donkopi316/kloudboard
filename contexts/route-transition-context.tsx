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

/** Renders at the top of `<main>` while a sidebar route navigation is in flight. */
export function RouteTransitionMainBar() {
  const { pending } = useRouteTransition();
  if (!pending) return null;
  return (
    <div
      className="pointer-events-none absolute left-0 right-0 top-0 z-50 h-0.5 overflow-hidden rounded-t-2xl"
      aria-hidden
    >
      <div className="h-full w-full animate-pulse bg-sky-500 shadow-[0_0_10px_rgba(14,165,233,0.6)]" />
    </div>
  );
}
