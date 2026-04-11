"use client";

import { useState, useRef, useEffect } from "react";
import { Send, Command, ArrowRight, Check, ImagePlus, X } from "lucide-react";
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
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const feedbackTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const feedbackIsAnimating = useRef(false);

  const attachImage = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5MB.");
      return;
    }
    setScreenshot(file);
    setError(null);
    const url = URL.createObjectURL(file);
    setScreenshotPreview(url);
  };

  const handleScreenshotSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) attachImage(file);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) attachImage(file);
        return;
      }
    }
  };

  const removeScreenshot = () => {
    setScreenshot(null);
    if (screenshotPreview) {
      URL.revokeObjectURL(screenshotPreview);
      setScreenshotPreview(null);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async () => {
    if (!feedback.trim()) return;

    setIsSubmitting(true);
    setError(null);

    try {
      // Convert screenshot to base64 if present
      let screenshotBase64: string | undefined;
      let screenshotMimeType: string | undefined;
      if (screenshot) {
        screenshotMimeType = screenshot.type || "image/png";
        const buffer = await screenshot.arrayBuffer();
        screenshotBase64 = btoa(
          new Uint8Array(buffer).reduce((s, b) => s + String.fromCharCode(b), "")
        );
      }

      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: feedback.trim(),
          pageUrl: window.location.href,
          screenshotBase64,
          screenshotMimeType,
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

      // Notify feedback page to refresh
      window.dispatchEvent(new CustomEvent("feedbackSubmitted"));

      setTimeout(() => {
        setIsOpen(false);
        setFeedback("");
        setIsSubmitted(false);
        removeScreenshot();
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
          title="Feedback"
          className={cn(
            "flex items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer overflow-hidden",
            isCollapsed ? "h-10 w-10 justify-center" : "ml-auto h-10 px-3",
            dark
              ? "text-gray-400 hover:text-gray-200 hover:bg-white/[0.08] active:bg-white/[0.12]"
              : "text-gray-500 hover:bg-[#eeeeee] active:bg-[#e8e8e8]"
          )}
        >
          <svg width={isCollapsed ? "18" : "14"} height={isCollapsed ? "18" : "14"} viewBox="0 0 24 24" fill="currentColor" className={cn("shrink-0", isCollapsed ? "opacity-70" : "opacity-60")}>
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          {!isCollapsed && (
            <span className="truncate text-[13px] pointer-events-none">
              Give feedback
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          "p-4 popover-slide-content",
          dark
            ? "w-[248px] border-white/[0.08] shadow-2xl shadow-black/50"
            : "w-80"
        )}
        align="end"
        side="top"
        sideOffset={8}
        collisionPadding={12}
        style={dark ? { backgroundColor: "#1E2028" } : undefined}
      >
        {isSubmitted ? (
          <div className="py-6 text-center space-y-2">
            <div className={cn(
              "mx-auto h-10 w-10 rounded-full flex items-center justify-center",
              dark ? "bg-green-500/20" : "bg-green-50"
            )}>
              <Check className="h-5 w-5 text-green-500" />
            </div>
            <p className={cn("text-sm font-medium", dark ? "text-gray-100" : "text-gray-900")}>
              Feedback sent!
            </p>
            <p className={cn("text-xs", dark ? "text-gray-400" : "text-muted-foreground")}>
              Thanks for helping us improve kloudboard.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <Textarea
              placeholder="Ideas to improve this page..."
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              className={cn(
                "min-h-[100px] resize-none rounded-[10px]",
                dark
                  ? "bg-white/[0.05] border-white/[0.08] text-gray-100 placeholder:text-gray-500 focus-visible:ring-1 focus-visible:ring-indigo-500/40 focus-visible:border-indigo-500/30"
                  : "bg-white border-[#D0D0D0] text-gray-900 focus-visible:ring-1 focus-visible:ring-[#D0D0D0] focus-visible:border-[#D0D0D0]"
              )}
              autoFocus
            />

            {/* Screenshot attachment */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleScreenshotSelect}
            />
            {screenshotPreview ? (
              <div className="relative group">
                <img
                  src={screenshotPreview}
                  alt="Screenshot preview"
                  className="w-full h-20 object-cover rounded-lg border border-zinc-200"
                />
                <button
                  type="button"
                  onClick={removeScreenshot}
                  className="absolute top-1 right-1 h-5 w-5 rounded-full bg-gray-900/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "flex items-center gap-1.5 text-xs font-medium transition-colors",
                  dark ? "text-gray-400 hover:text-gray-200" : "text-gray-400 hover:text-gray-600"
                )}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Attach screenshot
              </button>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex flex-col gap-2.5">
              <Button
                onClick={handleSubmit}
                disabled={!feedback.trim() || isSubmitting}
                size="sm"
                className={cn(
                  "w-full rounded-lg shadow-sm transition-colors",
                  feedback.trim()
                    ? "bg-indigo-500 text-white hover:bg-indigo-600"
                    : "bg-white/10 text-gray-500 cursor-not-allowed"
                )}
              >
                <span>Send feedback</span>
                <kbd className="pointer-events-none inline-flex h-4 select-none items-center gap-0.5 rounded px-1 font-mono text-[10px] font-medium bg-white/15 text-indigo-200">
                  <Command className="h-2 w-2" />↵
                </kbd>
              </Button>
              <Link
                href="/roadmap"
                target="_blank"
                onClick={() => handleOpenChange(false)}
                className={cn(
                  "text-xs font-medium transition-colors inline-flex items-center justify-center gap-1",
                  dark ? "text-gray-300 hover:text-white" : "text-gray-500 hover:text-gray-700"
                )}
              >
                View roadmap
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
