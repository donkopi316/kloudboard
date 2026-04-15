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
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { useSidebar } from "@/contexts/sidebar-context";
import { cn } from "@/lib/utils";

interface FeedbackWidgetProps {
  sidebarMode?: "expandable" | "expanded" | "collapsed";
}

export function FeedbackWidget({
  sidebarMode = "expanded",
}: FeedbackWidgetProps) {
  const { setMobileOpen } = useSidebar();
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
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

  const triggerButton = (
    <button
      type="button"
      title="Feedback"
      className={cn(
        "flex items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer overflow-hidden text-gray-400 hover:text-gray-200 hover:bg-white/[0.08] active:bg-white/[0.12]",
        isCollapsed ? "h-10 w-10 justify-center" : "ml-auto h-10 px-3"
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
  );

  const feedbackBody = isSubmitted ? (
    <div className="py-5 text-center space-y-1.5">
      <div className="mx-auto h-9 w-9 rounded-full bg-green-500/15 flex items-center justify-center">
        <Check className="h-4 w-4 text-green-400" />
      </div>
      <p className="text-[13px] font-medium text-gray-100">Feedback sent!</p>
      <p className="text-[11px] text-gray-500">Thanks for helping us improve.</p>
    </div>
  ) : (
    <div className="space-y-3">
      <Textarea
        placeholder="Ideas to improve this page..."
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        className="min-h-[88px] resize-none rounded-lg bg-white/[0.04] border-white/[0.06] text-[13px] text-gray-200 placeholder:text-gray-600 focus-visible:ring-1 focus-visible:ring-white/[0.12] focus-visible:border-white/[0.1]"
        autoFocus
      />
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
            className="w-full h-20 object-cover rounded-lg border border-white/[0.06]"
          />
          <button
            type="button"
            onClick={removeScreenshot}
            className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/60 text-white flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 hover:text-gray-300 transition-colors"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          Attach screenshot
        </button>
      )}
      {error && <p className="text-[12px] text-red-400">{error}</p>}
      <div className="flex flex-col gap-2">
        <Button
          onClick={handleSubmit}
          disabled={!feedback.trim() || isSubmitting}
          size="sm"
          className={cn(
            "w-full h-9 md:h-8 rounded-lg text-[12px] font-medium transition-colors",
            feedback.trim()
              ? "bg-white/[0.1] text-gray-200 hover:bg-white/[0.15]"
              : "bg-white/[0.04] text-gray-600 cursor-not-allowed"
          )}
        >
          <span>Send feedback</span>
          <kbd className="pointer-events-none ml-1.5 hidden md:inline-flex h-4 select-none items-center gap-0.5 rounded px-1 font-mono text-[10px] font-medium bg-white/[0.08] text-gray-500">
            <Command className="h-2 w-2" />↵
          </kbd>
        </Button>
        <Link
          href="/roadmap"
          target="_blank"
          onClick={() => handleOpenChange(false)}
          className="text-[11px] font-medium text-gray-500 hover:text-gray-300 transition-colors inline-flex items-center justify-center gap-1"
        >
          View roadmap
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );

  if (isMobile) {
    const openMobile = () => {
      handleOpenChange(true);
    };
    const mobileTrigger = (
      <button
        type="button"
        title="Feedback"
        onClick={openMobile}
        className={cn(
          "flex items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer overflow-hidden text-gray-400 hover:text-gray-200 hover:bg-white/[0.08] active:bg-white/[0.12]",
          isCollapsed ? "h-10 w-10 justify-center" : "ml-auto h-10 px-3"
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
    );
    return (
      <>
        {mobileTrigger}
        <Sheet open={isOpen} onOpenChange={handleOpenChange}>
          <SheetContent
            side="bottom"
            className="p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] rounded-t-2xl border-white/[0.06]"
            style={{ backgroundColor: "hsl(var(--sidebar))" }}
          >
            <VisuallyHidden>
              <SheetTitle>Give feedback</SheetTitle>
            </VisuallyHidden>
            <div className="mx-auto h-1 w-10 rounded-full bg-white/[0.1] mb-3" />
            <p className="text-[13px] font-medium text-gray-200 mb-3">Give feedback</p>
            {feedbackBody}
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent
        className="w-[260px] p-3 popover-slide-content rounded-xl"
        align="end"
        side="right"
        sideOffset={12}
        collisionPadding={16}
        style={{ backgroundColor: "hsl(var(--sidebar))", border: "1px solid rgba(255,255,255,0.06)", boxShadow: "0 8px 32px rgba(0,0,0,0.5)" }}
      >
        {feedbackBody}
      </PopoverContent>
    </Popover>
  );
}
