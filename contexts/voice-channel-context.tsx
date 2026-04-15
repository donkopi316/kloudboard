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

// livekit-client is imported dynamically at runtime to avoid Turbopack
// trying to resolve WebRTC APIs during SSR/compilation.
type LiveKitRoom = import("livekit-client").Room;

type ConnectionState = "disconnected" | "connecting" | "connected";

interface VoiceChannelContextValue {
  /** The voice channel the user is currently connected to (null if not in a call) */
  connectedChannelId: string | null;
  /** Name of the connected voice channel */
  connectedChannelName: string | null;
  connectionState: ConnectionState;
  isMuted: boolean;
  isDeafened: boolean;
  /** Set of user IDs currently speaking (updated via LiveKit audio levels) */
  speakingUserIds: Set<string>;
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

  const roomRef = useRef<LiveKitRoom | null>(null);
  const projectIdRef = useRef(projectId);
  projectIdRef.current = projectId;
  const connectedChannelIdRef = useRef<string | null>(null);
  connectedChannelIdRef.current = connectedChannelId;

  const cleanup = useCallback(() => {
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

        // Dynamic import — livekit-client needs browser APIs
        const { Room, RoomEvent } = await import("livekit-client");

        const room = new Room({
          audioCaptureDefaults: { autoGainControl: true, noiseSuppression: true },
          adaptiveStream: true,
        });

        // Speaker detection
        room.on(
          RoomEvent.ActiveSpeakersChanged,
          (speakers: import("livekit-client").Participant[]) => {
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

    const newMuted = !room.localParticipant.isMicrophoneEnabled;
    // isMicrophoneEnabled is the inverse of muted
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
  }, []);

  const toggleDeafen = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;

    const newDeafened = !isDeafened;
    setIsDeafened(newDeafened);

    // Mute all remote audio tracks
    room.remoteParticipants.forEach((participant) => {
      participant.audioTrackPublications.forEach((pub) => {
        pub.setEnabled(!newDeafened);
      });
    });

    // If deafening, also mute self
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

  // Clean up on unmount or page unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      const room = roomRef.current;
      if (room) room.disconnect();
      // Fire-and-forget leave
      const pid = projectIdRef.current;
      const cid = connectedChannelIdRef.current;
      if (pid && cid) {
        navigator.sendBeacon(
          `/api/projects/${pid}/chat/channels/${cid}/voice/leave`,
        );
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      cleanup();
    };
  }, [cleanup]);

  return (
    <VoiceChannelContext.Provider
      value={{
        connectedChannelId,
        connectedChannelName,
        connectionState,
        isMuted,
        isDeafened,
        speakingUserIds,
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
