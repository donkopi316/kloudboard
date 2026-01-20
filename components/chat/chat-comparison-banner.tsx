"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { X, Rocket, ArrowRight, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";

export function ChatComparisonBanner() {
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('rocketchat-banner-dismissed') === 'true';
    }
    return false;
  });
  const router = useRouter();

  const handleDismiss = () => {
    setDismissed(true);
    localStorage.setItem('rocketchat-banner-dismissed', 'true');
  };

  const handleTryRocketChat = () => {
    router.push('/dashboard/rocketchat');
  };

  if (dismissed) return null;

  return (
    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-200 p-4">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="flex-shrink-0 h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
            <Rocket className="h-5 w-5 text-blue-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-sm text-gray-900">
                Try our new RocketChat interface!
              </h3>
              <Sparkles className="h-4 w-4 text-yellow-500" />
            </div>
            <p className="text-sm text-gray-600 truncate">
              Modern design, message threading, rich formatting, and more
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button
            size="sm"
            onClick={handleTryRocketChat}
            className="gap-2"
          >
            Try RocketChat
            <ArrowRight className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleDismiss}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
