"use client";

import { useState, useRef, useEffect } from "react";
import { Send, Command, ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface FeedbackWidgetProps {
  sidebarMode?: "expandable" | "expanded" | "collapsed";
  dark?: boolean;
}

export function FeedbackWidget({
  sidebarMode = "expanded",
  dark = false,
}: FeedbackWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const feedbackTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const feedbackIsAnimating = useRef(false);

  const handleSubmit = async () => {
    if (!feedback.trim()) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: feedback.trim(),
          pageUrl: window.location.href,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        console.error("[FeedbackWidget] Feedback API error:", {
          status: response.status,
          statusText: response.statusText,
          errorText,
        });
        throw new Error(
          `Failed to submit feedback (${response.status} ${response.statusText})`
        );
      }

      setIsSubmitted(true);

      setTimeout(() => {
        setIsOpen(false);
        setFeedback("");
        setIsSubmitted(false);
      }, 2000);
    } catch (err) {
      console.error("Error submitting feedback:", err);
      setError(
        err instanceof Error ? err.message : "Failed to submit feedback"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (feedbackTimeoutRef.current) {
        clearTimeout(feedbackTimeoutRef.current);
      }
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  };

  const isCollapsed = sidebarMode !== "expanded";

  const handleOpenChange = (open: boolean) => {
    // Prevent multiple rapid closing calls
    if (!open && feedbackIsAnimating.current) {
      return;
    }

    // Clear any existing timeout
    if (feedbackTimeoutRef.current) {
      clearTimeout(feedbackTimeoutRef.current);
      feedbackTimeoutRef.current = null;
    }

    if (open) {
      // Cancel any closing animation
      feedbackIsAnimating.current = false;
      setIsClosing(false);
      // Only update state if it's not already open to prevent re-renders
      if (!isOpen) {
        setIsOpen(true);
      }
    } else {
      // Prevent closing if already closed
      if (!isOpen) {
        return;
      }
      // Start closing animation
      feedbackIsAnimating.current = true;
      setIsClosing(true);
      // Wait for animation to complete before closing
      feedbackTimeoutRef.current = setTimeout(() => {
        setIsOpen(false);
        setIsClosing(false);
        feedbackIsAnimating.current = false;
        feedbackTimeoutRef.current = null;
      }, 300);
    }
  };

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={isCollapsed ? "Feedback" : undefined}
          className={cn(
            "w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-[13px] font-medium transition-colors cursor-pointer overflow-hidden",
            dark
              ? "text-gray-300 hover:text-white hover:bg-white/[0.08] active:bg-white/[0.12]"
              : "text-gray-500 hover:bg-[#eeeeee] active:bg-[#e8e8e8]"
          )}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="shrink-0 opacity-50">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          <span
            className={`truncate text-[13px] transition-all duration-200 pointer-events-none ${sidebarMode === "expanded"
                ? "opacity-100 w-auto"
                : "opacity-0 w-0 group-hover/sidebar:w-auto group-hover/sidebar:opacity-100"
              }`}
          >
            Give us Feedback
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-80 p-4 popover-slide-content"
        align="start"
        side="top"
        sideOffset={8}
      >
        {isSubmitted ? (
          <div className="py-8 text-center">
            <div className="text-green-500 text-4xl mb-2">✓</div>
            <p className="text-sm text-muted-foreground">
              Thank you for your feedback!
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <Textarea
              placeholder="Ideas to improve this page..."
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              onKeyDown={handleKeyDown}
              className="min-h-[100px] resize-none bg-white border-[#D0D0D0] rounded-[10px] text-gray-900 focus-visible:ring-1 focus-visible:ring-[#D0D0D0] focus-visible:border-[#D0D0D0]"
              autoFocus
            />

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex items-center justify-between">
              <Link
                href="/feedback"
                onClick={() => handleOpenChange(false)}
                className="text-xs text-gray-400 hover:text-gray-600 transition-colors inline-flex items-center gap-1"
              >
                View all feedback
                <ArrowRight className="h-3 w-3" />
              </Link>
              <Button
                onClick={handleSubmit}
                disabled={!feedback.trim() || isSubmitting}
                size="sm"
                className={`gap-2 rounded-md shadow-sm transition-colors ${feedback.trim()
                    ? "bg-[#155dfc] text-white border border-[#155dfc] hover:bg-[#0f4fd8] hover:border-[#0f4fd8]"
                    : "bg-[#90b0f4] text-white border border-[#90b0f4] hover:bg-[#7a9ee3] hover:border-[#7a9ee3]"
                  }`}
              >
                Send
                <kbd className={`pointer-events-none inline-flex h-4 select-none items-center gap-1 rounded px-1 font-mono text-[10px] font-medium opacity-100 ${feedback.trim()
                    ? "bg-white/20 text-white"
                    : "bg-white/20 text-white"
                  }`}>
                  <Command className="h-2 w-2" />↵
                </kbd>
              </Button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
