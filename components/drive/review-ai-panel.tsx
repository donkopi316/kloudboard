"use client";

import { X, RotateCcw, ScanSearch, MessageSquare } from "lucide-react";
import { useAiPanel, type AiPanelTab } from "@/contexts/ai-panel-context";
import { GlobalAiChatPanel } from "@/components/ai-chat-panel";
import { cn } from "@/lib/utils";

interface ReviewAiPanelProps {
  isVideo: boolean;
}

export function ReviewAiPanel({ isVideo }: ReviewAiPanelProps) {
  const { close, activeTab, setActiveTab } = useAiPanel();

  const tabs: { id: AiPanelTab; label: string; icon: React.ReactNode }[] = [
    { id: "chat", label: "Chat", icon: <MessageSquare className="h-3.5 w-3.5" /> },
    ...(isVideo
      ? [{ id: "sop-review" as const, label: "SOP Review", icon: <ScanSearch className="h-3.5 w-3.5" /> }]
      : []),
  ];

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between px-4 h-[52px] shrink-0">
        <div className="flex items-center gap-2.5">
          <img src="/kloudie.jpeg" alt="Kloudie" className="h-[22px] w-[22px] rounded" />
          <span className="text-[13px] font-semibold text-gray-900 tracking-[-0.01em]">Kloudie</span>
        </div>
        <button
          onClick={close}
          className="h-7 w-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100/80 transition-all"
          title="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tab bar — only show when there are multiple tabs */}
      {tabs.length > 1 && (
        <div className="px-4 flex items-center gap-1 border-b border-gray-100">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium transition-colors relative",
                activeTab === tab.id
                  ? "text-gray-900"
                  : "text-gray-400 hover:text-gray-600"
              )}
            >
              {tab.icon}
              {tab.label}
              {activeTab === tab.id && (
                <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-gray-900 rounded-full" />
              )}
            </button>
          ))}
        </div>
      )}

      {/* Tab content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === "chat" && (
          <GlobalAiChatPanel hideHeader />
        )}
        {activeTab === "sop-review" && (
          <div className="flex flex-col items-center justify-center h-full px-6 pb-8">
            <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center mb-4">
              <ScanSearch className="h-6 w-6 text-gray-400" />
            </div>
            <h3 className="text-sm font-semibold text-gray-900 mb-1">SOP Auto-Review</h3>
            <p className="text-[12px] text-gray-400 text-center leading-relaxed max-w-[220px]">
              Automatically review videos against your standard operating procedures.
            </p>
            <span className="mt-3 text-[11px] font-medium text-gray-300 uppercase tracking-wide">Coming soon</span>
          </div>
        )}
      </div>
    </div>
  );
}
