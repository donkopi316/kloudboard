"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Check, Copy, ExternalLink, MousePointerClick, UserPlus, DollarSign, Gift, Loader2 } from "lucide-react";
import { type AffiliatePromoter } from "@/hooks/use-affiliate";

const AFFILIATE_PORTAL_URL = "https://kloudboard.firstpromoter.com/login";

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  isPromoter: boolean;
  promoter: AffiliatePromoter | null;
  isEnrolling: boolean;
  onEnroll: () => Promise<boolean>;
  userEmail?: string;
}

function formatCurrency(amount: number, currency = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount / 100);
}

function PromoterView({ promoter, userEmail }: { promoter: AffiliatePromoter; userEmail?: string }) {
  const [copied, setCopied] = useState(false);

  const referralLink = promoter.referral_link || "";

  const handleCopy = async () => {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const stats = [
    { label: "Clicks", value: promoter.clicks, icon: MousePointerClick },
    { label: "Signups", value: promoter.signups, icon: UserPlus },
    { label: "Earned", value: formatCurrency(promoter.commissions_total, promoter.currency), icon: DollarSign },
  ];

  return (
    <>
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
        <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
          <Gift className="h-4 w-4 text-gray-500" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold text-gray-900">Affiliate Program</h2>
          <p className="text-xs text-gray-500">40% lifetime commission on every referral</p>
        </div>
      </div>

      <div className="px-5 pt-4 pb-4 space-y-4">
        {/* Referral link */}
        <div>
          <label className="text-xs font-medium text-gray-500 mb-1.5 block">Your referral link</label>
          <div className="flex items-stretch gap-2">
            <div className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-gray-200 bg-gray-50 flex items-center">
              {referralLink ? (
                <span className="text-[13px] text-gray-700 truncate select-all">{referralLink}</span>
              ) : (
                <span className="text-[13px] text-gray-400 italic">Loading...</span>
              )}
            </div>
            <button
              onClick={handleCopy}
              disabled={!referralLink}
              className="h-9 px-3 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-40"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-green-600" />
                  <span className="text-xs font-medium text-green-600">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-gray-500" />
                  <span className="text-xs font-medium text-gray-600">Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2.5">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-gray-200 bg-gray-50/50 px-3 py-2.5"
            >
              <div className="flex items-center gap-1.5 mb-1">
                <stat.icon className="h-3 w-3 text-gray-400" />
                <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wide">{stat.label}</span>
              </div>
              <p className="text-base font-semibold text-gray-900 tabular-nums">{stat.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-between">
        {userEmail ? (
          <p className="text-[11px] text-gray-400 truncate mr-3">
            {userEmail}
          </p>
        ) : (
          <div />
        )}
        <a
          href={AFFILIATE_PORTAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 transition-colors shrink-0"
        >
          Full dashboard
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </>
  );
}

function EnrollView({ isEnrolling, onEnroll, onClose }: { isEnrolling: boolean; onEnroll: () => Promise<boolean>; onClose: () => void }) {
  const [error, setError] = useState(false);

  const handleEnroll = async () => {
    setError(false);
    const success = await onEnroll();
    if (!success) {
      setError(true);
    }
  };

  return (
    <>
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
        <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
          <Gift className="h-4 w-4 text-gray-500" />
        </div>
        <div className="flex-1">
          <h2 className="text-base font-semibold text-gray-900">Earn with kloudboard</h2>
          <p className="text-xs text-gray-500">Join our affiliate program</p>
        </div>
      </div>

      {/* Content */}
      <div className="px-5 py-4">
        <div className="space-y-3">
          {[
            { step: "1", text: "Get your unique referral link instantly" },
            { step: "2", text: "Share with creators and teams who need a workspace" },
            { step: "3", text: "Earn 40% lifetime recurring on every subscription" },
          ].map(({ step, text }) => (
            <div key={step} className="flex items-start gap-3">
              <div className="h-5 w-5 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                <span className="text-[10px] font-bold text-gray-400">{step}</span>
              </div>
              <span className="text-[13px] text-gray-500 leading-snug">{text}</span>
            </div>
          ))}
        </div>

        {error && (
          <p className="text-xs text-red-500 mt-3">Something went wrong. Please try again.</p>
        )}
      </div>

      {/* Footer */}
      <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button
          size="sm"
          className="bg-gray-900 text-white hover:bg-gray-800"
          disabled={isEnrolling}
          onClick={handleEnroll}
        >
          {isEnrolling && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Join Affiliate Program
        </Button>
      </div>
    </>
  );
}

export function ShareModal({ open, onClose, isPromoter, promoter, isEnrolling, onEnroll, userEmail }: ShareModalProps) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl [&>button]:hidden">
        <DialogTitle className="sr-only">
          {isPromoter ? "Affiliate Program" : "Earn with kloudboard"}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {isPromoter ? "View your referral stats and link" : "Join the kloudboard affiliate program"}
        </DialogDescription>

        {isPromoter && promoter ? (
          <PromoterView promoter={promoter} userEmail={userEmail} />
        ) : (
          <EnrollView isEnrolling={isEnrolling} onEnroll={onEnroll} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}
