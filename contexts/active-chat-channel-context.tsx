"use client";

import { createContext, useContext, useState, useCallback, ReactNode } from "react";

interface ActiveChatChannelContextValue {
  activeChatChannelId: string | null;
  setActiveChatChannelId: (id: string | null) => void;
}

const ActiveChatChannelContext = createContext<ActiveChatChannelContextValue>({
  activeChatChannelId: null,
  setActiveChatChannelId: () => {},
});

export function ActiveChatChannelProvider({ children }: { children: ReactNode }) {
  const [activeChatChannelId, setActiveChatChannelIdState] = useState<string | null>(null);
  const setActiveChatChannelId = useCallback((id: string | null) => {
    setActiveChatChannelIdState(id);
  }, []);

  return (
    <ActiveChatChannelContext.Provider value={{ activeChatChannelId, setActiveChatChannelId }}>
      {children}
    </ActiveChatChannelContext.Provider>
  );
}

export function useActiveChatChannel() {
  return useContext(ActiveChatChannelContext);
}
