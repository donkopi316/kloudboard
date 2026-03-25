"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Plus, Loader2, ArrowUp, ArrowDown, Sparkles, PenTool, Video, BarChart3, FileText, Lightbulb, CalendarCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { AgentStatusBar, type AgentStatus } from "./agent-status-bar";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const COMING_SOON_RESPONSE = "I'm not live yet, I'll come soon!";

const capabilities = [
  {
    icon: PenTool,
    title: "Write Copy",
    description: "Scripts, captions, briefs, emails, and marketing copy",
    prompt: "Write a script for ",
  },
  {
    icon: Lightbulb,
    title: "Brainstorm Ideas",
    description: "Content angles, video concepts, and campaign themes",
    prompt: "Give me content ideas for ",
  },
  {
    icon: Video,
    title: "Review Content",
    description: "Get feedback on videos, thumbnails, and creative assets",
    prompt: "Review this video and ",
  },
  {
    icon: BarChart3,
    title: "Analyze Performance",
    description: "Break down metrics, spot trends, and find what works",
    prompt: "Analyze the performance of ",
  },
  {
    icon: CalendarCheck,
    title: "Plan & Organize",
    description: "Content calendars, production timelines, and task breakdowns",
    prompt: "Help me plan a content schedule for ",
  },
  {
    icon: FileText,
    title: "Repurpose Content",
    description: "Turn one piece into many — clips, threads, newsletters",
    prompt: "Repurpose this into ",
  },
];

interface ComposerProps {
  centered?: boolean;
  input: string;
  isStreaming: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
}

function Composer({ centered, input, isStreaming, textareaRef, onInputChange, onKeyDown, onSend }: ComposerProps) {
  return (
    <div className={cn("w-full", centered ? "max-w-[680px]" : "max-w-3xl mx-auto")}>
      <div
        className={cn(
          "relative rounded-2xl border transition-all duration-200 overflow-hidden",
          centered
            ? "border-gray-200/80 bg-gray-50/50 shadow-lg shadow-gray-200/50 focus-within:shadow-xl focus-within:shadow-gray-200/50 focus-within:border-gray-300 focus-within:bg-white"
            : "border-[#E4E7EB] bg-white shadow-sm focus-within:border-gray-300 focus-within:shadow-md"
        )}
      >
        {/* Textarea */}
        <div className={cn("px-4", centered ? "pt-4 pb-2" : "pt-3 pb-2")}>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={onInputChange}
            onKeyDown={onKeyDown}
            placeholder="Ask Kloudie anything..."
            rows={centered ? 2 : 1}
            className={cn(
              "w-full bg-transparent text-gray-900 placeholder:text-gray-400 resize-none focus:outline-none leading-[1.6]",
              centered ? "text-[15px] min-h-[52px] max-h-[200px]" : "text-[15px] max-h-[200px]"
            )}
            disabled={isStreaming}
          />
        </div>

        {/* Bottom toolbar */}
        <div className="flex items-center justify-between px-3 pb-2.5">
          <div className="flex items-center gap-0.5">
            <button
              className="h-8 w-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-200/50 transition-colors"
              title="Attach file"
            >
              <Plus className="h-[18px] w-[18px]" />
            </button>
            <button
              className="h-8 w-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-200/50 transition-colors"
              title="Agent tools"
            >
              <Sparkles className="h-4 w-4" />
            </button>
          </div>
          <button
            onClick={onSend}
            disabled={!input.trim() || isStreaming}
            className={cn(
              "h-8 w-8 rounded-full flex items-center justify-center transition-all duration-150",
              input.trim() && !isStreaming
                ? "bg-gray-900 text-white hover:bg-gray-800 active:scale-95"
                : "bg-gray-200 text-gray-400 cursor-not-allowed"
            )}
          >
            {isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export function PlaygroundChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>("idle");
  const [showScrollDown, setShowScrollDown] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const handleScroll = () => {
      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollDown(distFromBottom > 100);
    };
    el.addEventListener("scroll", handleScroll);
    return () => el.removeEventListener("scroll", handleScroll);
  }, []);

  const simulateResponse = useCallback(async (assistantId: string) => {
    setIsStreaming(true);
    setAgentStatus("thinking");
    await new Promise((r) => setTimeout(r, 1000));

    const response = COMING_SOON_RESPONSE;

    setMessages((prev) =>
      prev.map((m) => (m.id === assistantId ? { ...m, content: response } : m))
    );

    setAgentStatus("idle");
    setIsStreaming(false);
  }, []);

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const assistantId = `assistant-${Date.now()}`;
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    simulateResponse(assistantId);
  }, [input, isStreaming, simulateResponse]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const textarea = e.target;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
  };

  const hasMessages = messages.length > 0;

  // ─── Empty state: Kloudie agent workspace ───
  if (!hasMessages) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
        <div className="flex-1 flex flex-col items-center justify-center px-6 overflow-y-auto">
          <div
            className="w-full max-w-[640px] flex flex-col items-center"
            style={{ paddingBottom: 40 }}
          >
            {/* Avatar + Heading */}
            <img src="/kloudie.jpeg" alt="Kloudie" className="h-12 w-12 rounded-2xl mb-4" />
            <h1 className="text-[22px] font-semibold text-gray-900 tracking-[-0.02em]">What can I help you create?</h1>
            <p className="text-[13px] text-gray-400 mt-1 mb-8">
              Your creative assistant — write, plan, review, and repurpose content
            </p>

            {/* Composer first — the main focal point */}
            <Composer centered input={input} isStreaming={isStreaming} textareaRef={textareaRef} onInputChange={handleInputChange} onKeyDown={handleKeyDown} onSend={handleSend} />

            {/* Capability cards — 3x2 grid below composer */}
            <div className="w-full grid grid-cols-3 gap-2.5 mt-6">
              {capabilities.map((cap) => (
                <button
                  key={cap.title}
                  onClick={() => {
                    setInput(cap.prompt);
                    setTimeout(() => textareaRef.current?.focus(), 50);
                  }}
                  className="flex flex-col items-center gap-2 px-3 py-3.5 rounded-xl border border-[#E4E7EB] bg-white text-center hover:border-gray-300 hover:bg-gray-50/50 transition-all group"
                >
                  <cap.icon className="h-4 w-4 text-gray-400 group-hover:text-gray-600 transition-colors" />
                  <div>
                    <p className="text-[12px] font-medium text-gray-700 group-hover:text-gray-900 transition-colors">{cap.title}</p>
                    <p className="text-[11px] text-gray-300 mt-0.5 leading-relaxed hidden sm:block">{cap.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom disclaimer */}
        <div className="shrink-0 pb-4 text-center">
          <p className="text-[11px] text-gray-300">
            Kloudie can make mistakes. Verify important information.
          </p>
        </div>
      </div>
    );
  }

  // ─── Active chat: messages + bottom-docked composer ───
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
      {/* Messages */}
      <div ref={scrollAreaRef} className="flex-1 overflow-y-auto relative">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
          {messages.map((msg) => (
            <div key={msg.id} className={cn("mb-6", msg.role === "user" && "mb-4")}>
              {msg.role === "user" ? (
                <div className="flex justify-end">
                  <div className="max-w-[85%] bg-gray-100 rounded-2xl px-4 py-3">
                    <p className="text-[14px] text-gray-900 whitespace-pre-wrap leading-relaxed">
                      {msg.content}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex gap-3">
                  <div className="shrink-0 mt-0.5">
                    <img
                      src="/kloudie.jpeg"
                      alt="Kloudie"
                      className="h-7 w-7 rounded-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1 pt-0.5">
                    {msg.content ? (
                      <div className="text-[14px] text-gray-800 whitespace-pre-wrap leading-[1.7]">
                        {msg.content}
                      </div>
                    ) : (
                      <AgentStatusBar status={agentStatus} />
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {showScrollDown && (
          <button
            onClick={scrollToBottom}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 h-8 w-8 rounded-full border border-[#E4E7EB] bg-white shadow-md flex items-center justify-center text-gray-500 hover:bg-gray-50 transition-all"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Bottom-docked composer */}
      <div className="shrink-0 pb-4 pt-2 px-4 sm:px-6">
        {isStreaming && (
          <div className="max-w-3xl mx-auto mb-2">
            <AgentStatusBar status={agentStatus} />
          </div>
        )}
        <Composer input={input} isStreaming={isStreaming} textareaRef={textareaRef} onInputChange={handleInputChange} onKeyDown={handleKeyDown} onSend={handleSend} />
        <p className="text-center text-[11px] text-gray-300 mt-2.5">
          Kloudie can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}
