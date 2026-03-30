"use client";

import { createContext, useContext, useState, useRef, useCallback, ReactNode } from "react";
import type { Editor } from "@tiptap/react";

interface AiSelectedContext {
  text: string;
  from: number;
  to: number;
}

export type AiPanelTab = "chat" | "sop-review";

interface AiPanelContextValue {
  isOpen: boolean;
  open: (tab?: AiPanelTab) => void;
  close: () => void;
  toggle: () => void;
  activeTab: AiPanelTab;
  setActiveTab: (tab: AiPanelTab) => void;
  selectedContext: AiSelectedContext | null;
  setSelectedContext: (ctx: AiSelectedContext | null) => void;
  clearSelectedContext: () => void;
  editorRef: React.MutableRefObject<Editor | null>;
  /** True while a surface (e.g. ReviewViewer) owns the Kloudie UI — hide dashboard panel + floater to avoid duplicate chat. */
  suppressLayoutAiPanel: boolean;
  pushLayoutAiPanelSuppression: () => void;
  popLayoutAiPanelSuppression: () => void;
}

const AiPanelContext = createContext<AiPanelContextValue | null>(null);

export function AiPanelProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AiPanelTab>("chat");
  const [selectedContext, setSelectedContext] = useState<AiSelectedContext | null>(null);
  const [layoutSuppressionCount, setLayoutSuppressionCount] = useState(0);
  const editorRef = useRef<Editor | null>(null);

  const open = useCallback((tab?: AiPanelTab) => {
    if (tab) setActiveTab(tab);
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);
  const clearSelectedContext = useCallback(() => setSelectedContext(null), []);

  const pushLayoutAiPanelSuppression = useCallback(() => {
    setLayoutSuppressionCount((c) => c + 1);
  }, []);
  const popLayoutAiPanelSuppression = useCallback(() => {
    setLayoutSuppressionCount((c) => Math.max(0, c - 1));
  }, []);

  const suppressLayoutAiPanel = layoutSuppressionCount > 0;

  return (
    <AiPanelContext.Provider
      value={{
        isOpen,
        open,
        close,
        toggle,
        activeTab,
        setActiveTab,
        selectedContext,
        setSelectedContext,
        clearSelectedContext,
        editorRef,
        suppressLayoutAiPanel,
        pushLayoutAiPanelSuppression,
        popLayoutAiPanelSuppression,
      }}
    >
      {children}
    </AiPanelContext.Provider>
  );
}

export function useAiPanel() {
  const ctx = useContext(AiPanelContext);
  if (!ctx) throw new Error("useAiPanel must be used within AiPanelProvider");
  return ctx;
}
