"use client";

import { useState, useRef, useEffect } from "react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  FolderOpen,
  Sparkles,
  Users,
  ChevronRight,
  ChevronDown,
  Gauge,
  Check,
  PartyPopper,
  Mail,
} from "lucide-react";
import { useRouter } from "next/navigation";

export interface StorageAddon {
  tier: string;
  label: string;
  pricePerMonth: string;
}

export interface WorkspaceUsage {
  plan: "free" | "pro" | "enterprise";
  seats: { used: number; limit: number };
  storage: { usedBytes: number; limitBytes: number };
  aiTokens: { used: number; limit: number };
  activeStorageAddon: StorageAddon | null;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 GB";
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1024) return `${(gb / 1024).toFixed(1)} TB`;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = gb * 1024;
  return `${mb.toFixed(1)} MB`;
}

function formatTokens(count: number): string {
  return count.toLocaleString();
}

function getWarningLevel(percent: number): "ok" | "warning" | "critical" {
  if (percent >= 90) return "critical";
  if (percent >= 75) return "warning";
  return "ok";
}

const barColor = {
  ok: "[&>div]:bg-blue-500",
  warning: "[&>div]:bg-amber-500",
  critical: "[&>div]:bg-red-500",
};

const textColor = {
  ok: "text-gray-600",
  warning: "text-amber-600",
  critical: "text-red-600",
};

const STORAGE_TIERS = [
  { tier: "none", label: "None", price: "Free" },
  { tier: "1tb", label: "1 TB", price: "$10/mo" },
  { tier: "2tb", label: "2 TB", price: "$20/mo" },
  { tier: "3tb", label: "3 TB", price: "$30/mo" },
  { tier: "4tb", label: "4 TB", price: "$40/mo" },
  { tier: "5tb", label: "5 TB", price: "$50/mo" },
  { tier: "10tb", label: "10 TB", price: "$100/mo" },
];

const TOKEN_PACKS = [
  { value: "10k", label: "10,000", price: "$10" },
  { value: "25k", label: "25,000", price: "$25" },
  { value: "50k", label: "50,000", price: "$50" },
  { value: "100k", label: "100,000", price: "$100" },
  { value: "250k", label: "250,000", price: "$250" },
  { value: "500k", label: "500,000", price: "$500" },
  { value: "1m", label: "1,000,000", price: "$1,000" },
];

/* ── Compact inline select ── */
function InlineSelect({
  options,
  selectedValue,
  onSelect,
}: {
  options: { value: string; label: string; detail: string; isCurrent?: boolean }[];
  selectedValue: string;
  onSelect: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === selectedValue) ?? options[0];

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-gray-200 hover:border-gray-300 bg-white text-gray-700 transition-colors"
      >
        {selected.label}
        <ChevronDown className={cn("h-2.5 w-2.5 text-gray-400 transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute z-50 mt-1 right-0 bg-white border border-gray-200 rounded-lg shadow-lg overflow-y-auto max-h-[240px] py-0.5 min-w-[180px]">
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { onSelect(opt.value); setOpen(false); }}
              className={cn(
                "w-full flex items-center justify-between px-2.5 py-1.5 text-left transition-colors",
                opt.value === selectedValue ? "bg-gray-50" : "hover:bg-gray-50",
              )}
            >
              <div className="flex items-center gap-1.5">
                {opt.value === selectedValue ? (
                  <Check className="h-2.5 w-2.5 text-blue-600 shrink-0" />
                ) : (
                  <div className="h-2.5 w-2.5 shrink-0" />
                )}
                <span className={cn("text-[12px]", opt.value === selectedValue ? "font-semibold text-gray-900" : "text-gray-700")}>
                  {opt.label}
                </span>
                {opt.isCurrent && (
                  <span className="text-[8px] font-semibold text-blue-600 bg-blue-50 px-1 py-px rounded">
                    Current
                  </span>
                )}
              </div>
              <span className={cn("text-[11px]", opt.value === selectedValue ? "font-semibold text-gray-900" : "text-gray-400")}>
                {opt.detail}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Open Beta modal ── */
function BetaModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="p-0 gap-0 max-w-sm overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Open Beta</DialogTitle>
        <DialogDescription className="sr-only">Add-ons are free during open beta</DialogDescription>
        <div className="px-6 pt-8 pb-6 flex flex-col items-center text-center">
          <div className="h-12 w-12 rounded-full bg-blue-50 flex items-center justify-center mb-4">
            <PartyPopper className="h-6 w-6 text-blue-600" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Everything is free during Beta!
          </h2>
          <a href="mailto:support@kloudboard.com" className="text-[13px] text-gray-400 hover:text-gray-600 transition-colors">
            support@kloudboard.com
          </a>
        </div>
        <div className="px-6 py-3 border-t border-gray-100 bg-gray-50">
          <Button
            size="sm"
            className="w-full bg-gray-900 text-white hover:bg-gray-800"
            onClick={onClose}
          >
            Got it
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── Add-ons section ── */
function AddOnsSection({ activeStorageAddon, onClosePopover }: { activeStorageAddon: StorageAddon | null; onClosePopover: () => void }) {
  const currentTier = activeStorageAddon?.tier ?? "none";
  const [storageTier, setStorageTier] = useState(currentTier);
  const [tokenPack, setTokenPack] = useState("10k");
  const [showBetaModal, setShowBetaModal] = useState(false);
  const storageChanged = storageTier !== currentTier;
  const selectedToken = TOKEN_PACKS.find((t) => t.value === tokenPack) ?? TOKEN_PACKS[0];
  const selectedStorage = STORAGE_TIERS.find((t) => t.tier === storageTier);

  return (
    <>
      <BetaModal open={showBetaModal} onClose={() => setShowBetaModal(false)} />
      <div className="border-t border-gray-100">
        {/* Storage add-on row */}
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-6 w-6 rounded-md bg-gray-100 flex items-center justify-center shrink-0">
              <FolderOpen className="h-3 w-3 text-gray-500" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[12px] font-semibold text-gray-800">Storage</span>
                {activeStorageAddon ? (
                  <span className="text-[9px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-px rounded-full">
                    {activeStorageAddon.label}
                  </span>
                ) : null}
              </div>
              <p className="text-[10px] text-gray-400">$10 per TB / month</p>
            </div>
          </div>
          <InlineSelect
            options={STORAGE_TIERS.map((t) => ({
              value: t.tier,
              label: t.label,
              detail: t.price,
              isCurrent: t.tier === currentTier && t.tier !== "none",
            }))}
            selectedValue={storageTier}
            onSelect={setStorageTier}
          />
        </div>
        {storageChanged && (
          <div className="px-4 pb-3 -mt-1">
            <Button
              size="sm"
              className="w-full h-8 text-[12px] bg-gray-900 text-white hover:bg-gray-800"
              onClick={() => { onClosePopover(); setShowBetaModal(true); }}
            >
              {storageTier === "none" ? "Remove add-on" : activeStorageAddon ? `Change to ${selectedStorage?.label}` : `Add ${selectedStorage?.label}`}
              <span className="ml-1 text-gray-400 font-normal">{storageTier !== "none" ? `· ${selectedStorage?.price}` : ""}</span>
            </Button>
          </div>
        )}

        {/* AI Tokens row */}
        <div className="border-t border-gray-100 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-6 w-6 rounded-md bg-gray-100 flex items-center justify-center shrink-0">
              <Sparkles className="h-3 w-3 text-gray-500" />
            </div>
            <div className="min-w-0">
              <span className="text-[12px] font-semibold text-gray-800">AI Tokens</span>
              <p className="text-[10px] text-gray-400">One-time credit packs</p>
            </div>
          </div>
          <InlineSelect
            options={TOKEN_PACKS.map((t) => ({
              value: t.value,
              label: t.label,
              detail: t.price,
            }))}
            selectedValue={tokenPack}
            onSelect={setTokenPack}
          />
        </div>
        <div className="px-4 pb-3 -mt-1">
          <Button
            size="sm"
            className="w-full h-8 text-[12px] bg-gray-900 text-white hover:bg-gray-800"
            onClick={() => { onClosePopover(); setShowBetaModal(true); }}
          >
            Buy {selectedToken.label} tokens
            <span className="ml-1 text-gray-400 font-normal">· {selectedToken.price}</span>
          </Button>
        </div>
      </div>
    </>
  );
}

interface WorkspaceUsagePopoverProps {
  usage: WorkspaceUsage;
}

export function WorkspaceUsagePopover({ usage }: WorkspaceUsagePopoverProps) {
  const router = useRouter();
  const [popoverOpen, setPopoverOpen] = useState(false);

  const seatPercent = usage.seats.limit > 0 && usage.seats.limit !== Infinity ? (usage.seats.used / usage.seats.limit) * 100 : 0;
  const storagePercent = usage.storage.limitBytes > 0 ? (usage.storage.usedBytes / usage.storage.limitBytes) * 100 : 0;
  const tokenPercent = usage.aiTokens.limit > 0 ? (usage.aiTokens.used / usage.aiTokens.limit) * 100 : 0;

  const seatLevel = getWarningLevel(seatPercent);
  const storageLevel = getWarningLevel(storagePercent);
  const tokenLevel = getWarningLevel(tokenPercent);

  const worstLevel = [seatLevel, storageLevel, tokenLevel].includes("critical")
    ? "critical"
    : [seatLevel, storageLevel, tokenLevel].includes("warning")
      ? "warning"
      : "ok";

  const isFree = usage.plan === "free";

  return (
    <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
      <PopoverTrigger asChild>
        <button
          className={cn(
            "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors hover:bg-gray-100",
            worstLevel === "critical" && "text-red-600",
            worstLevel === "warning" && "text-amber-600",
            worstLevel === "ok" && "text-gray-500",
          )}
        >
          <Gauge className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Usage</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[360px] p-0 shadow-xl rounded-xl border-gray-200" align="end">
        {/* Header */}
        <div className="px-4 pt-4 pb-3 flex items-center justify-between">
          <h3 className="text-[13px] font-semibold text-gray-900">Workspace Usage</h3>
          <span className={cn(
            "text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-md",
            isFree ? "bg-gray-100 text-gray-500" : "bg-blue-50 text-blue-600",
          )}>
            {usage.plan === "free" ? "Free" : usage.plan === "pro" ? "Pro" : "Enterprise"}
          </span>
        </div>

        {/* Compact usage meters */}
        <div className="px-4 pb-3 space-y-3">
          {/* Seats */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <Users className="h-3 w-3 text-gray-400" />
                <span className="text-[11px] font-medium text-gray-700">Seats</span>
              </div>
              <span className={cn("text-[11px] font-semibold tabular-nums", usage.seats.limit === Infinity ? "text-gray-900" : textColor[seatLevel])}>
                {usage.seats.used}{usage.seats.limit === Infinity ? " · Unlimited" : ` / ${usage.seats.limit}`}
              </span>
            </div>
            {usage.seats.limit !== Infinity ? (
              <Progress value={Math.min(100, seatPercent)} className={cn("h-1 bg-gray-100", barColor[seatLevel])} />
            ) : (
              <div className="h-1 bg-gradient-to-r from-blue-500/20 to-transparent rounded-full" />
            )}
          </div>

          {/* Storage */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-3 w-3 text-gray-400" />
                <span className="text-[11px] font-medium text-gray-700">Storage</span>
                {usage.activeStorageAddon && (
                  <span className="text-[8px] font-semibold text-emerald-600 bg-emerald-50 px-1 py-px rounded">
                    +{usage.activeStorageAddon.label}
                  </span>
                )}
              </div>
              <span className={cn("text-[11px] font-semibold tabular-nums", textColor[storageLevel])}>
                {formatBytes(usage.storage.usedBytes)} / {formatBytes(usage.storage.limitBytes)}
              </span>
            </div>
            <Progress value={Math.min(100, storagePercent)} className={cn("h-1 bg-gray-100", barColor[storageLevel])} />
          </div>

          {/* AI Tokens */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3 w-3 text-gray-400" />
                <span className="text-[11px] font-medium text-gray-700">AI Tokens</span>
                <span className="text-[8px] font-medium text-gray-400 bg-gray-100 px-1 py-px rounded">Soon</span>
              </div>
              <span className={cn("text-[11px] font-semibold tabular-nums", textColor[tokenLevel])}>
                {formatTokens(usage.aiTokens.used)} / {formatTokens(usage.aiTokens.limit)}
              </span>
            </div>
            <Progress value={Math.min(100, tokenPercent)} className={cn("h-1 bg-gray-100", barColor[tokenLevel])} />
          </div>
        </div>

        {/* CTA / Add-ons */}
        {isFree ? (
          <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/50">
            <p className="text-[11px] text-gray-500 mb-2">
              Unlock unlimited seats, more storage, and AI tokens.
            </p>
            <Button
              size="sm"
              className="w-full h-8 text-[12px] bg-gray-900 text-white hover:bg-gray-800"
              onClick={() => router.push("/pricing")}
            >
              Upgrade to Pro
              <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        ) : (
          <AddOnsSection activeStorageAddon={usage.activeStorageAddon} onClosePopover={() => setPopoverOpen(false)} />
        )}
      </PopoverContent>
    </Popover>
  );
}
