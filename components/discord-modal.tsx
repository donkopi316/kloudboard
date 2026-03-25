"use client";

import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ArrowRight } from "lucide-react";

const DISCORD_URL = "https://discord.gg/XZh4aYH4D7";

interface DiscordModalProps {
  open: boolean;
  onClose: () => void;
}

export function DiscordModal({ open, onClose }: DiscordModalProps) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="p-0 gap-0 max-w-[420px] overflow-hidden bg-[#1c1c1e] border border-[#2c2c2e] shadow-2xl rounded-2xl [&>button]:hidden">
        <DialogTitle className="sr-only">Join our Discord</DialogTitle>
        <DialogDescription className="sr-only">
          Connect with other creators on Discord
        </DialogDescription>

        {/* Hero section — gradient bg with badge, title, and icon */}
        <div className="relative overflow-hidden">
          {/* Gradient background */}
          <div className="absolute inset-0 bg-gradient-to-br from-[#2563EB]/50 via-[#3B82F6]/30 to-[#60A5FA]/15" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1c1c1e] via-[#1c1c1e]/60 to-transparent" />


          <div className="relative px-7 pt-8 pb-6">
            {/* Title + icon row */}
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-[26px] font-bold text-white leading-tight">
                  Join our Discord
                </h2>
                <p className="text-[15px] text-white/40 mt-1">
                  and connect with founders
                </p>
              </div>

              {/* Discord icon in dark glass card */}
              <div className="h-[72px] w-[72px] rounded-2xl bg-black/40 backdrop-blur-sm border border-white/[0.08] flex items-center justify-center shrink-0 ml-4 shadow-xl">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="white">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Description */}
        <div className="px-7 pt-4 pb-5">
          <p className="text-[13px] text-white/40 leading-relaxed">
            Talk directly with the kloudboard team, give feedback, report bugs, and help shape the product.
          </p>
        </div>

        {/* CTA */}
        <div className="px-7 pb-5">
          <a
            href={DISCORD_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold bg-white text-[#1c1c1e] hover:bg-white/90 transition-colors"
          >
            Join Discord
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>

      </DialogContent>
    </Dialog>
  );
}

