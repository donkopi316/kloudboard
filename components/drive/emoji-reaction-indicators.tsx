"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Editor } from "@tiptap/react";

interface ReactionItem {
  reactionId: string;
  emoji: string;
}

interface ReactionRow {
  top: number;
  reactions: ReactionItem[];
}

interface EmojiReactionIndicatorsProps {
  editor: Editor;
}

export function EmojiReactionIndicators({ editor }: EmojiReactionIndicatorsProps) {
  const [rows, setRows] = useState<ReactionRow[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const scanReactions = useCallback(() => {
    if (!editor || editor.isDestroyed) return;

    const editorDom = editor.view.dom;
    const elements = editorDom.querySelectorAll<HTMLElement>("[data-reaction-id]");
    const reactionMap = new Map<string, { emoji: string; top: number }>();

    elements.forEach((el) => {
      const reactionId = el.getAttribute("data-reaction-id");
      const emoji = el.getAttribute("data-reaction-emoji");
      if (!reactionId || !emoji) return;

      if (!reactionMap.has(reactionId)) {
        const rect = el.getBoundingClientRect();
        const editorRect = editorDom.getBoundingClientRect();
        const scrollContainer = editorDom.closest(".overflow-auto");
        const scrollTop = scrollContainer?.scrollTop || 0;
        const relativeTop = rect.top - editorRect.top + scrollTop;

        reactionMap.set(reactionId, { emoji, top: relativeTop });
      }
    });

    // Group reactions by similar top position (within 8px = same line)
    const rowMap = new Map<number, ReactionItem[]>();
    reactionMap.forEach((value, reactionId) => {
      let matchedTop: number | null = null;
      for (const existingTop of Array.from(rowMap.keys())) {
        if (Math.abs(existingTop - value.top) < 8) {
          matchedTop = existingTop;
          break;
        }
      }

      const targetTop = matchedTop ?? value.top;
      if (!rowMap.has(targetTop)) {
        rowMap.set(targetTop, []);
      }
      rowMap.get(targetTop)!.push({ reactionId, emoji: value.emoji });
    });

    const result: ReactionRow[] = [];
    rowMap.forEach((reactions, top) => {
      result.push({ top, reactions });
    });
    result.sort((a, b) => a.top - b.top);

    setRows(result);
  }, [editor]);

  useEffect(() => {
    if (!editor) return;

    scanReactions();

    editor.on("update", scanReactions);
    editor.on("selectionUpdate", scanReactions);

    const scrollContainer = editor.view.dom.closest(".overflow-auto");
    if (scrollContainer) {
      scrollContainer.addEventListener("scroll", scanReactions, { passive: true });
    }

    return () => {
      editor.off("update", scanReactions);
      editor.off("selectionUpdate", scanReactions);
      if (scrollContainer) {
        scrollContainer.removeEventListener("scroll", scanReactions);
      }
    };
  }, [editor, scanReactions]);

  const handleRemove = (reactionId: string) => {
    editor.chain().focus().unsetEmojiReaction(reactionId).run();
    setTimeout(scanReactions, 50);
  };

  if (rows.length === 0) return null;

  return (
    <div ref={containerRef}>
      {rows.map((row) => (
        <div
          key={row.reactions.map((r) => r.reactionId).join("-")}
          className="absolute right-0 z-40 flex items-center gap-1.5 print:hidden"
          style={{
            top: `${row.top}px`,
            transform: "translateX(calc(100% + 76px))",
          }}
        >
          {row.reactions.map((reaction) => (
            <button
              key={reaction.reactionId}
              className="flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-sm cursor-pointer transition-colors"
              onClick={() => handleRemove(reaction.reactionId)}
              title="Click to remove"
            >
              <span className="text-lg leading-none">{reaction.emoji}</span>
              <span className="text-xs font-medium text-blue-600 leading-none">1</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
