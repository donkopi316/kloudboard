"use client";

import { useState, useRef, useEffect } from "react";
import { MessageSquare, X, Send, Command } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getAccessToken } from "@/lib/utils/token";
import { createClient } from "@/lib/supabase/client";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface FeedbackWidgetProps {
  sidebarMode?: "expandable" | "expanded" | "collapsed";
}

export function FeedbackWidget({
  sidebarMode = "expanded",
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
      const rawBase =
        process.env.NEXT_PUBLIC_BACKEND_URL ||
        process.env.NEXT_PUBLIC_BASE_URL ||
        "http://localhost:5000/api"
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");

      let token = getAccessToken();
      if (!token) {
        try {
          const supabase = createClient();
          const { data: { session } } = await supabase.auth.getSession();
          token = session?.access_token ?? null;
        } catch {
          console.error("Error getting session token");
        }
      }

      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const url = `${base}/api/feedback`;
      console.log("[FeedbackWidget] Submitting feedback:", {
        url,
        hasToken: !!token,
      });

      const response = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers,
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
          className="w-full flex items-center h-11 rounded-lg text-[13px] font-medium transition-colors cursor-pointer overflow-hidden text-gray-500 hover:bg-[#eeeeee] active:bg-[#e8e8e8]"
        >
          <div className="w-11 h-11 flex items-center justify-center shrink-0 pointer-events-none">
            <MessageSquare size={13} strokeWidth={1.75} className="text-current" />
          </div>
          <span
            className={`truncate text-[13px] transition-all duration-200 pointer-events-none ${sidebarMode === "expanded"
                ? "opacity-100 w-auto"
                : "opacity-0 w-0 group-hover/sidebar:w-auto group-hover/sidebar:opacity-100"
              }`}
          >
            Feedback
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
              <p className="text-xs text-[#bac2cb]">
                Need help?{" "}
                <a href="/contact" className="text-[#6b95f1] underline hover:text-[#5a85e0]">
                  Contact us
                </a>
              </p>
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
