"use client";

import { Sparkles, ScanSearch } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface ReviewAIBarProps {
  aiChatOpen: boolean;
  onToggleAiChat: () => void;
}

/* ------------------------------------------------------------------ */
/*  ReviewAIBar — the floating pill with 2 icon buttons                */
/* ------------------------------------------------------------------ */

export function ReviewAIBar({ aiChatOpen, onToggleAiChat }: ReviewAIBarProps) {
  const { toast } = useToast();

  return (
    <TooltipProvider delayDuration={300}>
      <div className="absolute right-4 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center bg-white rounded-full shadow-[0_1px_3px_1px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.04)] p-1.5">
        {/* Sparkles — toggles AI chat drawer */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              className={cn(
                "h-9 w-9 flex items-center justify-center rounded-full transition-colors",
                aiChatOpen ? "bg-blue-50 text-blue-600" : "hover:bg-blue-50 text-[#444746]"
              )}
              onClick={onToggleAiChat}
            >
              <Sparkles className="h-5 w-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="left" className="text-xs">AI Features</TooltipContent>
        </Tooltip>

        {/* Coming soon */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              className="h-9 w-9 flex items-center justify-center rounded-full hover:bg-blue-50 transition-colors text-[#444746]"
              onClick={() => toast({ title: "Coming soon", description: "Automated SOP-based review" })}
            >
              <ScanSearch className="h-5 w-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="left" className="text-xs">AI Auto-Review</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
