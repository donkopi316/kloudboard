"use client";

import { createContext, useContext, useState, useRef, useCallback, ReactNode } from "react";
import type { Editor } from "@tiptap/react";

interface AiSelectedContext {
  text: string;
  from: number;
  to: number;
}

interface AiPanelContextValue {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
  selectedContext: AiSelectedContext | null;
  setSelectedContext: (ctx: AiSelectedContext | null) => void;
  clearSelectedContext: () => void;
  editorRef: React.MutableRefObject<Editor | null>;
}

const AiPanelContext = createContext<AiPanelContextValue | null>(null);

export function AiPanelProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedContext, setSelectedContext] = useState<AiSelectedContext | null>(null);
  const editorRef = useRef<Editor | null>(null);

  const open = useCallback(() => setIsOpen(true), []);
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
