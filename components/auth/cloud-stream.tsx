"use client";

import { CloudDecoration } from "@/components/ui/cloud-decoration";

const clouds = [
    // Top region
    { top: "4%",  dur: "60s", delay: "-5s",  size: "medium" as const, variant: "simple"  as const, opacity: 0.55 },
    { top: "8%",  dur: "70s", delay: "-35s", size: "small"  as const, variant: "wispy"   as const, opacity: 0.4  },
    { top: "14%", dur: "55s", delay: "-50s", size: "small"  as const, variant: "fluffy"  as const, opacity: 0.35 },
    // Bottom region
    { top: "68%", dur: "65s", delay: "-10s", size: "small"  as const, variant: "fluffy"  as const, opacity: 0.5  },
    { top: "74%", dur: "50s", delay: "-30s", size: "medium" as const, variant: "simple"  as const, opacity: 0.45 },
    { top: "80%", dur: "58s", delay: "-45s", size: "small"  as const, variant: "wispy"   as const, opacity: 0.35 },
    { top: "85%", dur: "72s", delay: "-20s", size: "small"  as const, variant: "fluffy"  as const, opacity: 0.3  },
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
