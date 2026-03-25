"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { SuggestionMode, Categories, EmojiStyle } from "emoji-picker-react";
import { Editor } from "@tiptap/react";
import { Sparkles, MessageSquarePlus, SmilePlus } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { selectionPreviewKey } from "@/lib/tiptap/selection-preview";

const EmojiPickerBase = dynamic(
  () => import("emoji-picker-react"),
  { ssr: false, loading: () => <div className="w-[320px] h-[400px] flex items-center justify-center text-sm text-gray-400">Loading...</div> }
);

const EMOJI_PICKER_CATEGORIES = [
  { category: Categories.SUGGESTED, name: "Frequently Used" },
  { category: Categories.SMILEYS_PEOPLE, name: "Smileys & People" },
  { category: Categories.ANIMALS_NATURE, name: "Animals & Nature" },
  { category: Categories.FOOD_DRINK, name: "Food & Drink" },
  { category: Categories.TRAVEL_PLACES, name: "Travel & Places" },
  { category: Categories.ACTIVITIES, name: "Activities" },
  { category: Categories.OBJECTS, name: "Objects" },
  { category: Categories.SYMBOLS, name: "Symbols" },
  { category: Categories.FLAGS, name: "Flags" },
];

const EMOJI_PICKER_STYLE = {
  "--epr-emoji-size": "26px",
  "--epr-emoji-padding": "4px",
  "--epr-category-navigation-button-size": "28px",
  "--epr-header-padding": "10px 12px",
  "--epr-category-label-height": "34px",
  "--epr-search-input-height": "38px",
} as React.CSSProperties;

function EditorEmojiPicker({ onEmojiClick }: { onEmojiClick: (emoji: string) => void }) {
  const wrapperRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    let cleanup: (() => void) | undefined;

    const setup = () => {
      const nav = wrapper.querySelector(".epr-category-nav");
      if (!nav || nav.querySelector(".epr-search-tab-btn")) return;

      const btn = document.createElement("button");
      btn.className = "epr-search-tab-btn";
      btn.type = "button";
      btn.setAttribute("aria-label", "Search emoji");
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;

      btn.addEventListener("click", () => {
        const isOpen = wrapper.classList.toggle("emoji-search-open");
        btn.classList.toggle("active", isOpen);
        if (isOpen) {
          nav.querySelectorAll(".epr-cat-btn").forEach((b) => b.classList.remove("epr-active"));
          setTimeout(() => {
            const input = wrapper.querySelector<HTMLInputElement>(".epr-search-container input");
            if (input) input.focus();
          }, 60);
        }
      });

      nav.insertBefore(btn, nav.firstChild);

      wrapper.classList.add("emoji-search-open");
      btn.classList.add("active");
      nav.querySelectorAll(".epr-cat-btn").forEach((b) => b.classList.remove("epr-active"));

      const catBtns = nav.querySelectorAll(".epr-cat-btn");
      const closeSearch = () => {
        wrapper.classList.remove("emoji-search-open");
        btn.classList.remove("active");
      };
      catBtns.forEach((b) => b.addEventListener("click", closeSearch));

      cleanup = () => {
        catBtns.forEach((b) => b.removeEventListener("click", closeSearch));
      };
    };

    const timer = setTimeout(setup, 80);
    return () => {
      clearTimeout(timer);
      cleanup?.();
    };
  }, []);

  return (
    <div ref={wrapperRef}>
      <EmojiPickerBase
        onEmojiClick={(emojiData) => onEmojiClick(emojiData.emoji)}
        width={380}
        height={420}
        searchPlaceHolder="Search all emoji"
        previewConfig={{ showPreview: false }}
        emojiStyle={EmojiStyle.NATIVE}
        skinTonesDisabled={true}
        suggestedEmojisMode={SuggestionMode.RECENT}
        autoFocusSearch={false}
        categories={EMOJI_PICKER_CATEGORIES}
        style={EMOJI_PICKER_STYLE}
      />
    </div>
  );
}

interface EditorSideActionsProps {
  editor: Editor;
}

export function EditorSideActions({ editor }: EditorSideActionsProps) {
  const [top, setTop] = useState<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const rafRef = useRef<number>(0);
  const savedSelectionRef = useRef<{ from: number; to: number } | null>(null);
  const { toast } = useToast();

  const updatePosition = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (!editor || editor.isDestroyed) return;

      try {
        const { from, to } = editor.state.selection;
        // If text is selected, position at the end (bottom) of the selection
        const posForCoords = from === to ? from : to;
        const coords = editor.view.coordsAtPos(posForCoords);
        const editorRect = editor.view.dom.getBoundingClientRect();
        const scrollContainer = editor.view.dom.closest(".overflow-auto");
        const scrollTop = scrollContainer?.scrollTop || 0;

        const relativeTop = coords.top - editorRect.top + scrollTop;
        setTop(relativeTop);
        setVisible(true);
      } catch {
        // coordsAtPos can throw if the editor is in a transient state
      }
    });
  }, [editor]);

  useEffect(() => {
    if (!editor) return;

    editor.on("selectionUpdate", updatePosition);
    editor.on("update", updatePosition);
    editor.on("focus", updatePosition);

    const handleBlur = () => {
      if (!emojiOpen) setVisible(false);
    };
    editor.on("blur", handleBlur);

    const scrollContainer = editor.view.dom.closest(".overflow-auto");
    if (scrollContainer) {
      scrollContainer.addEventListener("scroll", updatePosition, { passive: true });
    }

    return () => {
      editor.off("selectionUpdate", updatePosition);
      editor.off("update", updatePosition);
      editor.off("focus", updatePosition);
      editor.off("blur", handleBlur);
      cancelAnimationFrame(rafRef.current);
      if (scrollContainer) {
        scrollContainer.removeEventListener("scroll", updatePosition);
      }
    };
  }, [editor, updatePosition, emojiOpen]);

  const handleAI = () => {
    const { from, to } = editor.state.selection;
    const text = from !== to ? editor.state.doc.textBetween(from, to, " ") : "";
    editor.view.dom.dispatchEvent(
      new CustomEvent("trigger-ai-panel", { detail: { text, from, to } })
    );
  };

  const handleComment = () => {
    const { from, to } = editor.state.selection;
    if (from === to) {
      toast({ title: "Select text to add a comment" });
      return;
    }
    editor.view.dom.dispatchEvent(new CustomEvent("trigger-comment-input"));
  };

  const handleEmoji = (emoji: string) => {
    // Clear preview highlight
    editor.view.dispatch(
      editor.state.tr.setMeta(selectionPreviewKey, null)
    );

    const sel = savedSelectionRef.current;

    if (sel && sel.from !== sel.to) {
      // Text was selected → apply emoji reaction mark
      const reactionId = `reaction-${Date.now()}-${Math.random().toString(36).substring(7)}`;
      editor
        .chain()
        .focus()
        .setTextSelection({ from: sel.from, to: sel.to })
        .setEmojiReaction(reactionId, emoji)
        .run();
    } else {
      // No selection → insert emoji as text
      editor.chain().focus().insertContent(emoji).run();
    }

    savedSelectionRef.current = null;
    setEmojiOpen(false);
  };

  if (top === null || !visible) return null;

  return (
    <TooltipProvider delayDuration={300}>
      <div
        className="absolute right-0 flex flex-col items-center bg-white rounded-full shadow-[0_1px_3px_1px_rgba(0,0,0,0.08),0_1px_2px_rgba(0,0,0,0.04)] p-1.5 transition-opacity duration-150"
        style={{ top: `${top - 4}px`, transform: "translateX(calc(100% + 16px))" }}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              className="h-9 w-9 flex items-center justify-center rounded-full hover:bg-blue-50 transition-colors text-[#444746]"
              onMouseDown={(e) => {
                e.preventDefault();
                handleAI();
              }}
            >
              <Sparkles className="h-5 w-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="left" className="text-xs">
            Help me write
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              className="h-9 w-9 flex items-center justify-center rounded-full hover:bg-blue-50 transition-colors text-[#444746]"
              onMouseDown={(e) => {
                e.preventDefault();
                handleComment();
              }}
            >
              <MessageSquarePlus className="h-5 w-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="left" className="text-xs">
            Add comment
          </TooltipContent>
        </Tooltip>

        <Popover
          open={emojiOpen}
          onOpenChange={(open) => {
            if (open) {
              const { from, to } = editor.state.selection;
              savedSelectionRef.current = { from, to };
              // Show yellow preview highlight on the selected text
              if (from !== to) {
                editor.view.dispatch(
                  editor.state.tr.setMeta(selectionPreviewKey, { from, to })
                );
              }
            } else {
              // Clear preview highlight when picker closes
              editor.view.dispatch(
                editor.state.tr.setMeta(selectionPreviewKey, null)
              );
            }
            setEmojiOpen(open);
          }}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <button
                  className="h-9 w-9 flex items-center justify-center rounded-full hover:bg-blue-50 transition-colors text-[#444746]"
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <SmilePlus className="h-5 w-5" />
                </button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent side="left" className="text-xs">
              Add emoji
            </TooltipContent>
          </Tooltip>
          <PopoverContent side="left" className="w-full p-0 border-0" align="start" sideOffset={8}>
            <EditorEmojiPicker onEmojiClick={handleEmoji} />
          </PopoverContent>
        </Popover>
      </div>
    </TooltipProvider>
  );
}
