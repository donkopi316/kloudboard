"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
  type ReactNode,
} from "react";
import { apiFetch } from "@/lib/api-client";
import type { JoinVoiceChannelResponse } from "@/lib/types/chat.types";

type ConnectionState = "disconnected" | "connecting" | "connected";

const SESSION_KEY = "kloudboard_voice_session";

interface VoiceSession {
  projectId: string;
  channelId: string;
  channelName: string;
}

function saveSession(session: VoiceSession | null) {
  try {
    if (session) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {}
}

function loadSession(): VoiceSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

interface VoiceChannelContextValue {
  connectedChannelId: string | null;
  connectedChannelName: string | null;
  connectionState: ConnectionState;
  isMuted: boolean;
  isDeafened: boolean;
  speakingUserIds: Set<string>;
  /** 0-1 local mic audio level (updated ~10x/sec when connected) */
  localAudioLevel: number;
  joinChannel: (
    projectId: string,
    channelId: string,
    channelName: string,
  ) => Promise<void>;
  leaveChannel: () => Promise<void>;
  toggleMute: () => void;
  toggleDeafen: () => void;
}

const VoiceChannelContext = createContext<VoiceChannelContextValue>({
  connectedChannelId: null,
  connectedChannelName: null,
  connectionState: "disconnected",
  isMuted: false,
  isDeafened: false,
  speakingUserIds: new Set(),
  localAudioLevel: 0,
  joinChannel: async () => {},
  leaveChannel: async () => {},
  toggleMute: () => {},
  toggleDeafen: () => {},
});

export function VoiceChannelProvider({
  children,
  projectId,
}: {
  children: ReactNode;
  projectId: string | null;
}) {
  const [connectedChannelId, setConnectedChannelId] = useState<string | null>(
    null,
  );
  const [connectedChannelName, setConnectedChannelName] = useState<
    string | null
  >(null);
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("disconnected");
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [speakingUserIds, setSpeakingUserIds] = useState<Set<string>>(
    new Set(),
  );
  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const audioLevelIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const roomRef = useRef<any>(null);
  const projectIdRef = useRef(projectId);
  projectIdRef.current = projectId;
  const connectedChannelIdRef = useRef<string | null>(null);
  connectedChannelIdRef.current = connectedChannelId;
  const hasAutoRejoined = useRef(false);

  const cleanup = useCallback(() => {
    if (audioLevelIntervalRef.current) {
      clearInterval(audioLevelIntervalRef.current);
      audioLevelIntervalRef.current = null;
    }
    const room = roomRef.current;
    if (room) {
      room.disconnect();
      roomRef.current = null;
    }
    setConnectedChannelId(null);
    setConnectedChannelName(null);
    setConnectionState("disconnected");
    setIsMuted(false);
    setIsDeafened(false);
    setSpeakingUserIds(new Set());
    setLocalAudioLevel(0);
    saveSession(null);
  }, []);

  const leaveChannel = useCallback(async () => {
    const pid = projectIdRef.current;
    const cid = connectedChannelIdRef.current;

    cleanup();

    if (pid && cid) {
      try {
        await apiFetch(
          `/api/projects/${pid}/chat/channels/${cid}/voice/leave`,
          { method: "POST" },
        );
      } catch {
        // Best-effort — webhook will clean up if this fails
      }
    }
  }, [cleanup]);

  const joinChannel = useCallback(
    async (pid: string, channelId: string, channelName: string) => {
      // If already in this channel, ignore
      if (connectedChannelIdRef.current === channelId) return;

      // If in a different channel, leave first
      if (connectedChannelIdRef.current) {
        await leaveChannel();
      }

      setConnectionState("connecting");
      setConnectedChannelId(channelId);
      setConnectedChannelName(channelName);

      try {
        const res = await apiFetch(
          `/api/projects/${pid}/chat/channels/${channelId}/voice/join`,
          { method: "POST" },
        );

        if (!res.ok) {
          throw new Error("Failed to join voice channel");
        }

        const data: JoinVoiceChannelResponse = await res.json();
        if (!data.success || !data.token || !data.livekit_url) {
          throw new Error(data.error || "Missing token");
        }

        const { Room, RoomEvent } = await import("livekit-client");

        const room = new Room({
          audioCaptureDefaults: { autoGainControl: true, noiseSuppression: true },
          adaptiveStream: true,
        });

        room.on(
          RoomEvent.ActiveSpeakersChanged,
          (speakers: Array<{ identity: string }>) => {
            setSpeakingUserIds(
              new Set(speakers.map((s) => s.identity)),
            );
          },
        );

        room.on(RoomEvent.Disconnected, () => {
          cleanup();
        });

        await room.connect(data.livekit_url, data.token);
        await room.localParticipant.setMicrophoneEnabled(true);

        roomRef.current = room;
        setConnectionState("connected");
        saveSession({ projectId: pid, channelId, channelName });

        // Poll local audio level for mic activity indicator
        audioLevelIntervalRef.current = setInterval(() => {
          const lp = room.localParticipant;
          if (lp) {
            setLocalAudioLevel(lp.audioLevel ?? 0);
          }
        }, 100);
      } catch (err) {
        console.error("Failed to join voice channel:", err);
        cleanup();
      }
    },
    [leaveChannel, cleanup],
  );

  const toggleMute = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;

    const newMuted = !isMuted;
    room.localParticipant.setMicrophoneEnabled(!newMuted);
    setIsMuted(newMuted);

    const pid = projectIdRef.current;
    const cid = connectedChannelIdRef.current;
    if (pid && cid) {
      apiFetch(
        `/api/projects/${pid}/chat/channels/${cid}/voice/state`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_muted: newMuted }),
        },
      ).catch(() => {});
    }
  }, [isMuted]);

  const toggleDeafen = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;

    const newDeafened = !isDeafened;
    setIsDeafened(newDeafened);

    room.remoteParticipants.forEach((participant: any) => {
      participant.audioTrackPublications.forEach((pub: any) => {
        pub.setEnabled(!newDeafened);
      });
    });

    if (newDeafened && !isMuted) {
      room.localParticipant.setMicrophoneEnabled(false);
      setIsMuted(true);
    }

    const pid = projectIdRef.current;
    const cid = connectedChannelIdRef.current;
    if (pid && cid) {
      apiFetch(
        `/api/projects/${pid}/chat/channels/${cid}/voice/state`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            is_deafened: newDeafened,
            is_muted: newDeafened ? true : isMuted,
          }),
        },
      ).catch(() => {});
    }
  }, [isDeafened, isMuted]);

  // Auto-rejoin on refresh
  useEffect(() => {
    if (hasAutoRejoined.current) return;
    hasAutoRejoined.current = true;

    const session = loadSession();
    if (session && session.projectId && session.channelId) {
      joinChannel(session.projectId, session.channelId, session.channelName);
    }
  }, [joinChannel]);

  // Clean up on page unload (but don't clear session — we want to rejoin)
  useEffect(() => {
    const handleBeforeUnload = () => {
      const room = roomRef.current;
      if (room) room.disconnect();
      // Don't call the leave endpoint or clear session — we'll rejoin after refresh
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      // Component unmount (not page refresh) — full cleanup
      const room = roomRef.current;
      if (room) {
        room.disconnect();
        roomRef.current = null;
      }
    };
  }, []);

  return (
    <VoiceChannelContext.Provider
      value={{
        connectedChannelId,
        connectedChannelName,
        connectionState,
        isMuted,
        isDeafened,
        speakingUserIds,
        localAudioLevel,
        joinChannel,
        leaveChannel,
        toggleMute,
        toggleDeafen,
      }}
    >
      {children}
    </VoiceChannelContext.Provider>
  );
}

export function useVoiceChannel() {
  return useContext(VoiceChannelContext);
}
