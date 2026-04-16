"use client";

import { createContext, useContext } from "react";

export interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
  availability?: Record<string, { enabled: boolean; start: string; end: string }>;
}

export interface PresenceContextType {
  isOnline: (userId: string) => boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

export const PresenceContext = createContext<PresenceContextType>({
  isOnline: () => false,
  getUserPresence: () => undefined,
});

export const usePresenceContext = () => useContext(PresenceContext);
