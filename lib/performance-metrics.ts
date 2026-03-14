"use client";

import { onCLS, onINP, onLCP } from "web-vitals";
import type { Metric } from "web-vitals";

type MetricName = "LCP" | "INP" | "CLS";

type MetricHandler = (metric: Metric & { name: MetricName }) => void;

let initialized = false;

export function initPerformanceMetrics(handler?: MetricHandler) {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  const defaultHandler: MetricHandler =
    handler ??
    ((metric) => {
      if (process.env.NODE_ENV !== "production") {
        // eslint-disable-next-line no-console
        console.log("[web-vitals]", metric.name, Math.round(metric.value), metric);
      }
    });

  onLCP((metric) => defaultHandler({ ...metric, name: "LCP" }));
  onINP((metric) => defaultHandler({ ...metric, name: "INP" }));
  onCLS((metric) => defaultHandler({ ...metric, name: "CLS" }));
}

