"use client";

import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ArrowRight } from "lucide-react";

const AFFILIATE_URL = "https://kloudboard.firstpromoter.com";

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShareModal({ open, onClose }: ShareModalProps) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="p-0 gap-0 max-w-[420px] overflow-hidden bg-[#1c1c1e] rounded-2xl [&>button]:hidden">
        <DialogTitle className="sr-only">Share kloudboard</DialogTitle>
        <DialogDescription className="sr-only">
          Earn commission by sharing kloudboard
        </DialogDescription>

        {/* Header */}
        <div className="px-7 pt-8 pb-6">
          <h2 className="text-[26px] font-bold text-white leading-tight">
            Earn with kloudboard
          </h2>
          <p className="text-[15px] text-white/40 mt-1">
            40% lifetime commission on every referral
          </p>
        </div>

        {/* How it works */}
        <div className="px-7 pt-2 pb-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="h-6 w-6 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-[11px] font-bold text-white/60">1</span>
            </div>
            <span className="text-[13px] text-white/50">Get your unique referral link from our affiliate dashboard</span>
          </div>
          <div className="flex items-start gap-3">
            <div className="h-6 w-6 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-[11px] font-bold text-white/60">2</span>
            </div>
            <span className="text-[13px] text-white/50">Earn <strong className="text-white/80">40% lifetime recurring</strong> on every subscription</span>
          </div>
        </div>

        {/* CTA */}
        <div className="px-7 pb-7 pt-2">
          <a
            href={AFFILIATE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold bg-white text-[#1c1c1e] hover:bg-white/90 transition-colors"
          >
            Get your referral link
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
