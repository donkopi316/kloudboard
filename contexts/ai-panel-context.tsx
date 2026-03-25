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
}

const AiPanelContext = createContext<AiPanelContextValue | null>(null);

export function AiPanelProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AiPanelTab>("chat");
  const [selectedContext, setSelectedContext] = useState<AiSelectedContext | null>(null);
  const editorRef = useRef<Editor | null>(null);

  const open = useCallback((tab?: AiPanelTab) => {
    if (tab) setActiveTab(tab);
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);
  const clearSelectedContext = useCallback(() => setSelectedContext(null), []);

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
