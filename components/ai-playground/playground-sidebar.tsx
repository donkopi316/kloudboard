"use client";

import { useState } from "react";
import { Plus, Search, MoreHorizontal, MessageSquare, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface Conversation {
  id: string;
  title: string;
}

interface PlaygroundSidebarProps {
  className?: string;
  conversations?: Conversation[];
  onNewChat?: () => void;
}

export function PlaygroundSidebar({ className, conversations = [], onNewChat }: PlaygroundSidebarProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const hasConversations = conversations.length > 0;

  return (
    <div className={cn("h-full flex flex-col bg-[#f9f9f9]", className)}>
      {/* Top actions */}
      <div className="p-3 pb-0">
        <button
          onClick={() => {
            setActiveId(null);
            onNewChat?.();
          }}
          className="w-full flex items-center justify-center gap-2 h-9 rounded-lg text-sm font-medium text-gray-700 bg-white border border-[#E4E7EB] hover:bg-gray-50 shadow-sm transition-colors"
        >
          <Plus className="h-4 w-4" />
          New session
        </button>
      </div>

      {/* Search — only show when there are conversations */}
      {hasConversations && (
        <div className="px-3 pt-3 pb-1">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sessions..."
              className="w-full h-8 pl-8 pr-3 rounded-lg border-none bg-gray-200/50 text-xs text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-gray-300 focus:bg-white transition-all"
            />
          </div>
        </div>
      )}

      {/* Conversation list or empty state */}
      <div className="flex-1 overflow-y-auto px-2 pt-2 pb-3">
        {hasConversations ? (
          <div className="space-y-px">
            {conversations
              .filter((c) =>
                !searchQuery || c.title.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => setActiveId(conv.id)}
                  onMouseEnter={() => setHoveredId(conv.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={cn(
                    "w-full flex items-center gap-2 px-2.5 h-9 rounded-lg text-left transition-colors group relative",
                    activeId === conv.id
                      ? "bg-gray-200/70 text-gray-900"
                      : "text-gray-600 hover:bg-gray-200/40"
                  )}
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-40" />
                  <span className="flex-1 text-[13px] truncate">{conv.title}</span>
                  {hoveredId === conv.id && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                      }}
                      className="shrink-0 h-6 w-6 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-200/80 transition-colors"
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                  )}
                </button>
              ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full px-4 -mt-6">
            <div className="h-10 w-10 rounded-xl bg-gray-100 flex items-center justify-center mb-3">
              <Sparkles className="h-5 w-5 text-gray-300" />
            </div>
            <p className="text-[13px] font-medium text-gray-400 text-center">No sessions yet</p>
            <p className="text-[12px] text-gray-300 text-center mt-1 leading-relaxed">
              Start a session to build, automate, or code with Kloudie
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
