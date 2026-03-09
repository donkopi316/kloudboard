"use client";

import Image from "next/image";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * AI teaser card for the Board Dashboard grid.
 * Uses Kloudboard brand blue with the logo mascot.
 */
export function AITeaserCard({
  title,
  description,
  className,
}: {
  title: string;
  description: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative w-full rounded-xl overflow-hidden min-h-[88px] cursor-default",
        "bg-gradient-to-br from-primary to-[hsl(221,83%,45%)]",
        className
      )}
    >
      {/* Logo watermark */}
      <div className="absolute -right-3 -bottom-3 opacity-[0.08]">
        <Image src="/logo.png" alt="" width={80} height={80} className="select-none pointer-events-none" />
      </div>

      <div className="relative px-4 py-3.5">
        <div className="flex items-center gap-2 mb-1.5">
          <Image src="/logo.png" alt="kloudboard" width={18} height={18} className="shrink-0 select-none" />
          <h3 className="text-sm font-semibold text-white">{title}</h3>
        </div>
        <p className="text-[12px] text-white/70 leading-relaxed line-clamp-2">
          {description}
        </p>
        <div className="flex items-center gap-1.5 mt-3">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/15 text-white/90 backdrop-blur-sm">
            <Sparkles className="h-2.5 w-2.5" />
            Coming soon
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Small inline pill for the topbar actions area.
 * Sits next to buttons like "+ New Item".
 */
export function AITeaserPill({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full",
        "bg-[hsl(221,83%,53%)]/10 border border-[hsl(221,83%,53%)]/20",
        "cursor-default select-none",
        className
      )}
    >
      <Sparkles className="h-3 w-3 text-[hsl(221,83%,53%)]" />
      <span className="text-[11px] font-medium text-[hsl(221,83%,53%)]">AI coming soon</span>
    </div>
  );
}
