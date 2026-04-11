"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronUp, ChevronDown, X, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useOnboardingChecklist } from "./use-onboarding-checklist";
import { fireConfetti } from "./confetti";
import type { OnboardingChecklistProps } from "./types";

export function OnboardingChecklistWidget({
  projectId,
  isOwner,
}: OnboardingChecklistProps) {
  const [expanded, setExpanded] = useState(false);
  const {
    items,
    completedCount,
    totalCount,
    progress,
    allComplete,
    dismissed,
    dismiss,
  } = useOnboardingChecklist(isOwner, projectId || undefined);
  const router = useRouter();
  const confettiFiredRef = useRef(false);

  useEffect(() => {
    if (allComplete && !confettiFiredRef.current) {
      confettiFiredRef.current = true;
      fireConfetti();
    }
  }, [allComplete]);

  if (dismissed) return null;

  return (
    <div className="fixed bottom-6 right-20 z-40">
      <AnimatePresence mode="wait">
        {expanded ? (
          <motion.div
            key="expanded"
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="w-72 rounded-xl border border-[#E4E7EB] bg-white shadow-lg overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E4E7EB]">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-900">
                  Getting Started
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setExpanded(false)}
                  className="p-1 rounded hover:bg-gray-100 transition-colors"
                >
                  <ChevronDown className="h-4 w-4 text-gray-400" />
                </button>
                <button
                  onClick={dismiss}
                  className="p-1 rounded hover:bg-gray-100 transition-colors"
                >
                  <X className="h-3.5 w-3.5 text-gray-400" />
                </button>
              </div>
            </div>

            {/* Progress bar */}
            <div className="px-4 pt-3 pb-1">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs text-gray-500">
                  {completedCount} of {totalCount} complete
                </span>
                <span className="text-xs font-medium text-gray-700">
                  {progress}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-gray-900 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                />
              </div>
            </div>

            {/* Checklist items */}
            <div className="px-2 py-2 space-y-0.5">
              {items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.href && !item.completed) {
                      router.push(item.href);
                    }
                  }}
                  disabled={item.completed || !item.href}
                  className={cn(
                    "flex items-center gap-3 w-full px-2 py-2 rounded-lg text-left transition-colors",
                    item.completed
                      ? "opacity-60"
                      : item.href
                        ? "hover:bg-gray-50 cursor-pointer"
                        : "cursor-default",
                  )}
                >
                  <div
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                      item.completed
                        ? "bg-gray-900 border-gray-900"
                        : "border-[#E4E7EB] bg-white",
                    )}
                  >
                    {item.completed && (
                      <Check className="h-3 w-3 text-white" />
                    )}
                  </div>
                  <span
                    className={cn(
                      "text-sm",
                      item.completed
                        ? "text-gray-400 line-through"
                        : "text-gray-700",
                    )}
                  >
                    {item.label}
                  </span>
                </button>
              ))}
            </div>

            {/* Footer */}
            {allComplete && (
              <div className="px-4 py-3 border-t border-[#E4E7EB] bg-gray-50">
                <p className="text-xs text-gray-500 text-center">
                  All done! You're all set.
                </p>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.button
            key="collapsed"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            onClick={() => setExpanded(true)}
            className="flex items-center gap-2.5 rounded-full border border-[#E4E7EB] bg-white px-4 py-2.5 shadow-md hover:shadow-lg transition-shadow"
          >
            <div className="relative h-5 w-5">
              <svg className="h-5 w-5 -rotate-90" viewBox="0 0 20 20">
                <circle
                  cx="10"
                  cy="10"
                  r="8"
                  fill="none"
                  stroke="#E4E7EB"
                  strokeWidth="2.5"
                />
                <circle
                  cx="10"
                  cy="10"
                  r="8"
                  fill="none"
                  stroke="#1f2937"
                  strokeWidth="2.5"
                  strokeDasharray={`${progress * 0.503} 100`}
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <span className="text-sm font-medium text-gray-700">
              Setup: {completedCount}/{totalCount}
            </span>
            <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
