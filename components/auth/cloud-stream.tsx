"use client";

import { CloudDecoration } from "@/components/ui/cloud-decoration";

const clouds = [
    // Top lane — two staggered clouds for continuous flow (same duration, offset delays)
    { top: "4%",  dur: "55s", delay: "-5s",   size: "small" as const, variant: "fluffy"  as const, opacity: 1 },
    { top: "4%",  dur: "55s", delay: "-32.5s", size: "small" as const, variant: "simple" as const, opacity: 1 },
    // Bottom lane — fully visible (top: 72% + small ~24% height stays within panel)
    { top: "72%", dur: "50s", delay: "-10s",  size: "small" as const, variant: "wispy"  as const, opacity: 1 },
    { top: "72%", dur: "50s", delay: "-35s",  size: "small" as const, variant: "fluffy" as const, opacity: 1 },
];

export function CloudStream() {
    return (
        <>
            {clouds.map((c, i) => (
                <CloudDecoration
                    key={i}
                    size={c.size}
                    position={{ top: c.top, left: "100%" }}
                    opacity={c.opacity}
                    className="text-white animate-cloud-flow"
                    style={{ animationDuration: c.dur, animationDelay: c.delay }}
                    variant={c.variant}
                    animate={false}
                />
            ))}
        </>
    );
}
