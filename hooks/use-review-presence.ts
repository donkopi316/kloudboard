"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { apiFetch } from "@/lib/api-client";

export interface ReviewViewer {
  user_id: string;
  full_name: string;
  avatar_url?: string;
  last_seen: string;
}

const HEARTBEAT_INTERVAL = 20_000; // 20 seconds
const POLL_INTERVAL = 15_000; // 15 seconds

/**
 * Hook for real-time review presence — tracks who's currently viewing a file review.
 * Sends heartbeat to register presence and polls for other viewers.
 * Gracefully degrades if the backend endpoint is not yet implemented.
 */
export function useReviewPresence(
  fileId: string | undefined,
  projectId: string | undefined,
  options?: { shareToken?: string; enabled?: boolean }
) {
  const [viewers, setViewers] = useState<ReviewViewer[]>([]);
  const [supported, setSupported] = useState(true);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const pollRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  // Backend presence is under:
  // /api/projects/:projectId/drive/files/:fileId/reviews/presence
  const basePath = projectId && fileId
    ? `/api/projects/${projectId}/drive/files/${fileId}/reviews/presence`
    : null;

  const sendHeartbeat = useCallback(async () => {
    if (!basePath || !supported) return;
    try {
      const query = options?.shareToken ? `?token=${options.shareToken}` : "";
      await apiFetch(`${basePath}${query}`, { method: "POST" });
    } catch {
      // If 404, endpoint not implemented — stop trying
      setSupported(false);
    }
  }, [basePath, supported, options?.shareToken]);

  const fetchViewers = useCallback(async () => {
    if (!basePath || !supported) return;
    try {
      const query = options?.shareToken ? `?token=${options.shareToken}` : "";
      const res = await apiFetch(`${basePath}${query}`, { method: "GET" });
      if (res.status === 404) {
        setSupported(false);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { viewers?: ReviewViewer[] };
      if (Array.isArray(data?.viewers)) {
        setViewers(data.viewers);
      }
    } catch {
      // Silently fail — endpoint may not exist yet
      setSupported(false);
    }
  }, [basePath, supported, options?.shareToken]);

  useEffect(() => {
    if (!basePath || options?.enabled === false) return;

    // Initial heartbeat + fetch
    sendHeartbeat();
    fetchViewers();

    heartbeatRef.current = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);
    pollRef.current = setInterval(fetchViewers, POLL_INTERVAL);

    return () => {
      if (heartbeatRef.current !== undefined) clearInterval(heartbeatRef.current);
      if (pollRef.current !== undefined) clearInterval(pollRef.current);
      // Best-effort leave signal
      if (basePath && supported) {
        const query = options?.shareToken ? `?token=${options.shareToken}` : "";
        navigator.sendBeacon?.(`${basePath}/leave${query}`);
      }
    };
  }, [basePath, options?.enabled, options?.shareToken, sendHeartbeat, fetchViewers, supported]);

  return { viewers, supported };
}
