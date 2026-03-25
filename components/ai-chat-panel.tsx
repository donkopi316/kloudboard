"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { X, Send, Replace, ArrowDownToLine, Loader2, RotateCcw, ArrowUpRight, Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAiPanel } from "@/contexts/ai-panel-context";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

/** Pulsing dot animation for the "thinking" state */
function ThinkingIndicator() {
  return (
    <div className="flex items-center gap-1.5 py-2 px-1">
      <div className="flex items-center gap-[3px]">
        <span className="h-[5px] w-[5px] rounded-full bg-blue-400 animate-[ai-pulse_1.4s_ease-in-out_infinite]" />
        <span className="h-[5px] w-[5px] rounded-full bg-blue-400 animate-[ai-pulse_1.4s_ease-in-out_0.2s_infinite]" />
        <span className="h-[5px] w-[5px] rounded-full bg-blue-400 animate-[ai-pulse_1.4s_ease-in-out_0.4s_infinite]" />
      </div>
    </div>
  );
}

// Keywords that suggest a big task needing the full workspace
const WORKSPACE_KEYWORDS = [
  "build", "create an app", "create a", "make an app", "make a website", "deploy",
  "set up automation", "create automation", "automate", "workflow",
  "build me", "scaffold", "generate a", "write a full", "refactor",
  "set up a server", "configure", "install", "migrate",
];

function isBigTask(input: string): boolean {
  const lower = input.toLowerCase();
  return WORKSPACE_KEYWORDS.some((kw) => lower.includes(kw));
}

export function GlobalAiChatPanel({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { isOpen, close, selectedContext, clearSelectedContext, editorRef } = useAiPanel();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const editor = editorRef.current;
  const hasEditor = !!editor;

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (isOpen) {
      const timeout = setTimeout(() => textareaRef.current?.focus(), 200);
      return () => clearTimeout(timeout);
    }
  }, [isOpen]);

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput("");
    setIsStreaming(true);

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    const assistantId = `assistant-${Date.now()}`;
    setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: "" }]);

    await new Promise((r) => setTimeout(r, 600));

    const responseText = `__KLOUDIE_NOT_LIVE__I'm not live yet, but in the meanwhile you can check out the Kloudie page for more!`;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === assistantId
          ? { ...m, content: responseText }
          : m
      )
    );
    setIsStreaming(false);
  };

  const handleReplaceSelection = (content: string) => {
    if (!selectedContext || !editor) {
      toast({ title: "No selection to replace" });
      return;
    }

    const { from, to } = selectedContext;
    try {
      const currentText = editor.state.doc.textBetween(from, to, " ");
      if (currentText !== selectedContext.text) {
        toast({
          title: "Selection changed",
          description: "The original text has been modified. Please select the text again.",
          variant: "destructive",
        });
        return;
      }
    } catch {
      toast({
        title: "Selection invalid",
        description: "The original position is no longer valid.",
        variant: "destructive",
      });
      return;
    }

    editor
      .chain()
      .focus()
      .setTextSelection({ from: selectedContext.from, to: selectedContext.to })
      .insertContent(content)
      .run();

    toast({ title: "Text replaced" });
    clearSelectedContext();
  };

  const handleInsertBelow = (content: string) => {
    if (!editor) return;

    const { to } = editor.state.selection;
    const $pos = editor.state.doc.resolve(to);
    const endOfBlock = $pos.after($pos.depth);

    editor
      .chain()
      .focus()
      .insertContentAt(endOfBlock, {
        type: "paragraph",
        content: [{ type: "text", text: content }],
      })
      .run();

    toast({ title: "Text inserted" });
  };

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
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
  };

  const handleNewChat = () => {
    setMessages([]);
    clearSelectedContext();
  };

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Header */}
      {!hideHeader && (
        <>
          <div className="flex items-center justify-between px-4 h-[52px] shrink-0">
            <div className="flex items-center gap-2.5">
              <img src="/kloudie.jpeg" alt="Kloudie" className="h-[22px] w-[22px] rounded" />
              <div>
                <span className="text-[13px] font-semibold text-gray-900 tracking-[-0.01em]">Kloudie</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  onClick={handleNewChat}
                  className="h-7 w-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100/80 transition-all"
                  title="New conversation"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                onClick={close}
                className="h-7 w-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100/80 transition-all"
                title="Close (⌘J)"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Separator + workspace link (hidden on /kloudie) */}
          {pathname !== "/kloudie" && (
            <div className="px-4 pb-2">
              <Link
                href="/kloudie"
                className="flex items-center gap-1.5 text-[11px] font-medium text-gray-400 hover:text-gray-600 transition-colors"
              >
                Need full agent tools? Open workspace
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          )}
          <div className="mx-4 h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
        </>
      )}

      {/* Selected context block */}
      {selectedContext && selectedContext.text && (
        <div className="mx-3 mt-3 shrink-0">
          <div className="bg-blue-50/80 border border-blue-200/40 rounded-xl px-3.5 py-2.5 backdrop-blur-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <div className="h-4 w-0.5 rounded-full bg-blue-400 shrink-0 mt-0.5" />
                <p className="text-xs text-blue-700/90 line-clamp-3 leading-relaxed">
                  {selectedContext.text}
                </p>
              </div>
              <button
                onClick={clearSelectedContext}
                className="h-5 w-5 flex items-center justify-center rounded-md hover:bg-blue-100 transition-colors shrink-0"
              >
                <X className="h-3 w-3 text-blue-400" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full pb-8">
            <p className="text-[13px] text-gray-900 text-center px-6 leading-relaxed font-semibold">
              {selectedContext?.text
                ? "Ready to work with your selection"
                : "What can I help you with?"}
            </p>
            <p className="text-[12px] text-gray-400 mt-1 text-center px-6 leading-relaxed">
              {selectedContext?.text
                ? "Tell me what to do with this text"
                : "I can review your work, answer questions, write copy, or help you think through ideas."}
            </p>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-gray-300">
              <kbd className="inline-flex items-center gap-0.5 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-400">⌘J</kbd>
              <span>to toggle</span>
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id}>
            {msg.role === "user" ? (
              <div className="flex justify-end">
                <div className="bg-gradient-to-br from-gray-900 to-gray-800 text-white rounded-[18px] rounded-br-[4px] px-3.5 py-2.5 max-w-[85%] shadow-sm">
                  <p className="text-[13px] whitespace-pre-wrap leading-[1.55]">{msg.content}</p>
                </div>
              </div>
            ) : (
              <div className="flex justify-start gap-2">
                <img src="/kloudie.jpeg" alt="Kloudie" className="h-6 w-6 rounded-lg shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="rounded-[18px] rounded-tl-[4px] px-3.5 py-2.5 bg-gray-50/80 border border-gray-100">
                    {msg.content ? (
                      msg.content.startsWith("__KLOUDIE_NOT_LIVE__") || msg.content.startsWith("__WORKSPACE_REDIRECT__") ? (
                        <div>
                          <p className="text-[13px] text-gray-700 whitespace-pre-wrap leading-[1.6]">
                            {msg.content.replace("__KLOUDIE_NOT_LIVE__", "").replace("__WORKSPACE_REDIRECT__", "")}
                          </p>
                          <button
                            onClick={() => {
                              close();
                              router.push("/kloudie");
                            }}
                            className="mt-2.5 flex items-center gap-2 w-full px-3 py-2 rounded-lg bg-gray-900 text-white text-[12px] font-medium hover:bg-gray-800 transition-colors"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            Go to Kloudie
                            <ArrowUpRight className="h-3 w-3 ml-auto opacity-60" />
                          </button>
                        </div>
                      ) : (
                        <p className="text-[13px] text-gray-700 whitespace-pre-wrap leading-[1.6]">
                          {msg.content}
                        </p>
                      )
                    ) : (
                      <ThinkingIndicator />
                    )}
                  </div>

                  {/* Action buttons — refined pill style */}
                  {msg.content && !msg.content.startsWith("__KLOUDIE_NOT_LIVE__") && !msg.content.startsWith("__WORKSPACE_REDIRECT__") && !isStreaming && hasEditor && (
                    <div className="flex items-center gap-1 mt-2 ml-0.5">
                      {selectedContext && selectedContext.text && (
                        <button
                          onClick={() => handleReplaceSelection(msg.content)}
                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-all"
                        >
                          <Replace className="h-3 w-3" />
                          Replace
                        </button>
                      )}
                      <button
                        onClick={() => handleInsertBelow(msg.content)}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-all"
                      >
                        <ArrowDownToLine className="h-3 w-3" />
                        Insert
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="px-3 pb-3 pt-1 shrink-0">
        <div className={cn(
          "flex items-center gap-2 rounded-xl border px-3.5 min-h-[44px] transition-all duration-150",
          "bg-white border-gray-200",
          "focus-within:border-blue-400 focus-within:shadow-[0_0_0_1px_rgba(59,130,246,0.15)]"
        )}>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={selectedContext?.text ? "What should I do with this text?" : "Ask Kloudie anything..."}
            rows={1}
            className="flex-1 bg-transparent text-sm text-gray-800 placeholder:text-gray-400 resize-none focus:outline-none max-h-[120px] leading-[1.5] py-[10px]"
            disabled={isStreaming}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isStreaming}
            className={cn(
              "h-7 w-7 flex items-center justify-center rounded-lg transition-all duration-150 shrink-0",
              input.trim() && !isStreaming
                ? "bg-blue-500 text-white hover:bg-blue-600 active:scale-95"
                : "text-gray-300"
            )}
          >
            {isStreaming ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
