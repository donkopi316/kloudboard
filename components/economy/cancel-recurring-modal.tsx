"use client";

import { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Ban, Check, X, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

interface CancelRecurringModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (effectiveDate: string) => Promise<void>;
  itemName: string;
  amount: number;
  type: "income" | "expense";
  recurringInterval?: string;
  startDate?: string;
}

function formatLocalYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function generateOccurrences(
  startDate: string,
  interval: string,
  maxCount = 24
): string[] {
  const dates: string[] = [];
  let current = new Date(startDate + "T00:00:00");

  for (let i = 0; i < maxCount; i++) {
    dates.push(formatLocalYmd(current));
    const next = new Date(current);
    if (interval === "weekly") {
      next.setDate(next.getDate() + 7);
    } else if (interval === "yearly") {
      next.setFullYear(next.getFullYear() + 1);
    } else if (interval.startsWith("custom_")) {
      const days = parseInt(interval.replace("custom_", ""), 10);
      next.setDate(next.getDate() + (days > 0 ? days : 30));
    } else {
      next.setMonth(next.getMonth() + 1);
    }
    current = next;
  }

  return dates;
}

function formatOccurrenceDate(date: string): string {
  return new Date(date + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatIntervalLabel(interval: string): string {
  if (interval === "weekly") return "Weekly";
  if (interval === "monthly") return "Monthly";
  if (interval === "yearly") return "Yearly";
  if (interval.startsWith("custom_")) {
    const days = interval.replace("custom_", "");
    return `Every ${days} days`;
  }
  return interval;
}

export function CancelRecurringModal({
  isOpen,
  onClose,
  onConfirm,
  itemName,
  amount,
  type,
  recurringInterval,
  startDate,
}: CancelRecurringModalProps) {
  const [loading, setLoading] = useState(false);
  // selectedIndex = "cancel after occurrence at this index" (i.e., occurrences 0..selectedIndex are kept)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [mode, setMode] = useState<"timeline" | "custom">("timeline");
  const [customDate, setCustomDate] = useState("");

  const today = new Date().toISOString().split("T")[0];

  const occurrences = useMemo(() => {
    if (!startDate || !recurringInterval) return [];
    return generateOccurrences(startDate, recurringInterval);
  }, [startDate, recurringInterval]);

  // Split into past and future
  const timeline = useMemo(() => {
    return occurrences.map((date, i) => ({
      date,
      index: i,
      isPast: date <= today,
      number: i + 1,
    }));
  }, [occurrences, today]);

  // Find the index of the last past occurrence (default selection)
  const lastPastIndex = useMemo(() => {
    for (let i = timeline.length - 1; i >= 0; i--) {
      if (timeline[i].isPast) return i;
    }
    return -1;
  }, [timeline]);

  // Reset state when modal opens
  const effectiveSelectedIndex = selectedIndex ?? lastPastIndex;

  const keptCount = effectiveSelectedIndex + 1;
  const cancelledCount = occurrences.length - keptCount;

  // The effective cancellation date: the day after the last kept occurrence
  // (any occurrence with date > effectiveDate won't recur)
  const effectiveDate = useMemo(() => {
    if (mode === "custom") return customDate;
    if (effectiveSelectedIndex >= 0 && effectiveSelectedIndex < occurrences.length) {
      return occurrences[effectiveSelectedIndex];
    }
    return today;
  }, [mode, customDate, effectiveSelectedIndex, occurrences, today]);

  // For custom date mode, calculate how many are kept
  const customKeptCount = useMemo(() => {
    if (mode !== "custom" || !customDate) return 0;
    return occurrences.filter((d) => d <= customDate).length;
  }, [mode, customDate, occurrences]);

  const handleConfirm = async () => {
    if (!effectiveDate) return;
    setLoading(true);
    try {
      await onConfirm(effectiveDate);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const summaryKept = mode === "custom" ? customKeptCount : keptCount;
  const summaryTotal = occurrences.length;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setSelectedIndex(null);
          setMode("timeline");
          setCustomDate("");
        }
      }}
    >
      <DialogContent className="p-0 gap-0 max-w-[420px] overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Cancel Recurring</DialogTitle>
        <DialogDescription className="sr-only">
          Choose when to cancel this recurring {type}.
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
            <Ban className="h-4 w-4 text-red-500" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-gray-900">Cancel recurring</h2>
            <p className="text-sm text-gray-500 truncate">
              {itemName} &middot; {formatCurrency(amount)}/{recurringInterval ? formatIntervalLabel(recurringInterval).toLowerCase() : "month"}
            </p>
          </div>
        </div>

        {/* Mode toggle */}
        <div className="px-5 pt-4 pb-2">
          <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5 w-fit">
            <button
              type="button"
              onClick={() => setMode("timeline")}
              className={cn(
                "px-3 py-1 rounded-md text-[11px] font-medium transition-colors",
                mode === "timeline"
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-400 hover:text-gray-600"
              )}
            >
              Timeline
            </button>
            <button
              type="button"
              onClick={() => setMode("custom")}
              className={cn(
                "px-3 py-1 rounded-md text-[11px] font-medium transition-colors",
                mode === "custom"
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-400 hover:text-gray-600"
              )}
            >
              Custom date
            </button>
          </div>
        </div>

        {mode === "timeline" ? (
          /* Timeline view */
          <div className="px-5 py-2">
            <p className="text-[11px] text-gray-400 mb-2">
              Click on a payment to cancel after it
            </p>
            <div className="max-h-[320px] overflow-y-auto -mx-1 px-1">
              {timeline.map((occ) => {
                const isSelected = occ.index === effectiveSelectedIndex;
                const isKept = occ.index <= effectiveSelectedIndex;
                const isCutoffLine = occ.index === effectiveSelectedIndex && occ.index < occurrences.length - 1;

                return (
                  <div key={occ.date}>
                    <button
                      type="button"
                      onClick={() => setSelectedIndex(occ.index)}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-left",
                        isSelected
                          ? "bg-gray-900 text-white"
                          : isKept
                            ? "hover:bg-gray-50"
                            : "hover:bg-red-50/50 opacity-50"
                      )}
                    >
                      {/* Status icon */}
                      <div
                        className={cn(
                          "h-5 w-5 rounded-full flex items-center justify-center shrink-0",
                          isSelected
                            ? "bg-white"
                            : isKept
                              ? "bg-gray-100"
                              : "bg-red-50"
                        )}
                      >
                        {isKept ? (
                          <Check
                            className={cn(
                              "h-3 w-3",
                              isSelected ? "text-gray-900" : "text-gray-400"
                            )}
                          />
                        ) : (
                          <X className="h-3 w-3 text-red-400" />
                        )}
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0">
                        <span
                          className={cn(
                            "text-[12px] font-medium",
                            isSelected
                              ? "text-white"
                              : isKept
                                ? "text-gray-900"
                                : "text-gray-400 line-through"
                          )}
                        >
                          Payment #{occ.number}
                        </span>
                      </div>

                      {/* Date */}
                      <span
                        className={cn(
                          "text-[11px] tabular-nums shrink-0",
                          isSelected
                            ? "text-white/70"
                            : isKept
                              ? "text-gray-400"
                              : "text-gray-300"
                        )}
                      >
                        {formatOccurrenceDate(occ.date)}
                      </span>

                      {/* Amount */}
                      <span
                        className={cn(
                          "text-[12px] font-semibold tabular-nums shrink-0",
                          isSelected
                            ? "text-white"
                            : isKept
                              ? "text-gray-700"
                              : "text-gray-300 line-through"
                        )}
                      >
                        {formatCurrency(amount)}
                      </span>

                      {/* Past badge */}
                      {occ.isPast && (
                        <span
                          className={cn(
                            "text-[9px] font-medium px-1.5 py-0.5 rounded-full shrink-0",
                            isSelected
                              ? "bg-white/20 text-white/80"
                              : "bg-gray-100 text-gray-400"
                          )}
                        >
                          Paid
                        </span>
                      )}
                    </button>

                    {/* Cutoff line */}
                    {isCutoffLine && (
                      <div className="flex items-center gap-2 py-1.5 px-3">
                        <div className="flex-1 border-t border-dashed border-red-300" />
                        <span className="text-[10px] font-medium text-red-500 shrink-0">
                          Cancels here
                        </span>
                        <div className="flex-1 border-t border-dashed border-red-300" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Custom date view */
          <div className="px-5 py-4 space-y-3">
            <p className="text-[11px] text-gray-400">
              Pick a date. Any payment after this date will not recur.
            </p>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-gray-400 shrink-0" />
              <Input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="h-9 flex-1"
              />
            </div>
            {customDate && (
              <p className="text-xs text-gray-500">
                {customKeptCount} of {summaryTotal} payments will be kept
              </p>
            )}
          </div>
        )}

        {/* Summary + Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50">
          {mode === "timeline" && effectiveSelectedIndex >= 0 && (
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] text-gray-500">
                {summaryKept} payment{summaryKept !== 1 ? "s" : ""} kept &middot;{" "}
                {summaryTotal - summaryKept} cancelled
              </span>
              <span className="text-[12px] font-semibold text-gray-900">
                Total: {formatCurrency(amount * summaryKept)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={loading}>
              Keep active
            </Button>
            <Button
              size="sm"
              disabled={loading || !effectiveDate}
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={handleConfirm}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Cancel recurring
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
