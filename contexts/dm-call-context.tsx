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
import { createClient } from "@/lib/supabase/client";
import type {
  DMCall,
  InitiateCallResponse,
  AcceptCallResponse,
} from "@/lib/types/chat.types";

type CallState =
  | "idle"
  | "ringing-outgoing"
  | "ringing-incoming"
  | "active"
  | null;

interface DMCallContextValue {
  activeCall: DMCall | null;
  callRole: "caller" | "recipient" | null;
  callState: CallState;
  callerName: string | null;
  recipientName: string | null;
  isMuted: boolean;
  isDeafened: boolean;
  localAudioLevel: number;
  speakingUserIds: Set<string>;
  initiateCall: (
    projectId: string,
    channelId: string,
    recipientName: string,
  ) => Promise<void>;
  acceptCall: (projectId: string) => Promise<void>;
  declineCall: (projectId: string) => Promise<void>;
  cancelCall: (projectId: string) => Promise<void>;
  endCall: (projectId: string) => Promise<void>;
  toggleMute: () => void;
  toggleDeafen: () => void;
}

const DMCallContext = createContext<DMCallContextValue>({
  activeCall: null,
  callRole: null,
  callState: null,
  callerName: null,
  recipientName: null,
  isMuted: false,
  isDeafened: false,
  localAudioLevel: 0,
  speakingUserIds: new Set(),
  initiateCall: async () => {},
  acceptCall: async () => {},
  declineCall: async () => {},
  cancelCall: async () => {},
  endCall: async () => {},
  toggleMute: () => {},
  toggleDeafen: () => {},
});

export function DMCallProvider({
  children,
  projectId,
  userId,
}: {
  children: ReactNode;
  projectId: string | null;
  userId: string | null;
}) {
  const [activeCall, setActiveCall] = useState<DMCall | null>(null);
  const [callRole, setCallRole] = useState<"caller" | "recipient" | null>(null);
  const [callState, setCallState] = useState<CallState>(null);
  const [callerName, setCallerName] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const [speakingUserIds, setSpeakingUserIds] = useState<Set<string>>(
    new Set(),
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const roomRef = useRef<any>(null);
  const audioLevelIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);
  const ringingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep refs in sync for use in callbacks
  const projectIdRef = useRef(projectId);
  projectIdRef.current = projectId;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;
  const callStateRef = useRef(callState);
  callStateRef.current = callState;

  // ── Ringtone helpers ──────────────────────────────────────────────

  const startRingtone = useCallback(() => {
    if (!ringtoneRef.current) {
      ringtoneRef.current = new Audio("/callringtone.mp3");
      ringtoneRef.current.loop = true;
      ringtoneRef.current.volume = 0.1;
    }
    ringtoneRef.current.currentTime = 0;
    ringtoneRef.current.play().catch(() => {});
  }, []);

  const stopRingtone = useCallback(() => {
    if (ringtoneRef.current) {
      ringtoneRef.current.pause();
      ringtoneRef.current.currentTime = 0;
    }
  }, []);

  // ── Cleanup ───────────────────────────────────────────────────────

  const cleanup = useCallback(() => {
    stopRingtone();

    if (ringingTimeoutRef.current) {
      clearTimeout(ringingTimeoutRef.current);
      ringingTimeoutRef.current = null;
    }

    if (audioLevelIntervalRef.current) {
      clearInterval(audioLevelIntervalRef.current);
      audioLevelIntervalRef.current = null;
    }

    const room = roomRef.current;
    if (room) {
      room.disconnect();
      roomRef.current = null;
    }
    document.querySelectorAll("[id^='lk-dm-audio-']").forEach((el) => el.remove());

    setActiveCall(null);
    setCallRole(null);
    setCallState(null);
    setCallerName(null);
    setRecipientName(null);
    setIsMuted(false);
    setIsDeafened(false);
    setSpeakingUserIds(new Set());
    setLocalAudioLevel(0);
  }, [stopRingtone]);

  // ── LiveKit connection helper ─────────────────────────────────────

  const connectToLiveKit = useCallback(
    async (token: string, livekitUrl: string) => {
      const { Room, RoomEvent } = await import("livekit-client");

      const room = new Room({
        audioCaptureDefaults: {
          autoGainControl: true,
          noiseSuppression: false,
          echoCancellation: true,
        },
        adaptiveStream: true,
      });

      room.on(
        RoomEvent.ActiveSpeakersChanged,
        (speakers: Array<{ identity: string }>) => {
          setSpeakingUserIds(new Set(speakers.map((s) => s.identity)));
        },
      );

      room.on(RoomEvent.Disconnected, () => {
        cleanup();
      });

      // Attach remote audio tracks for playback
      room.on(
        RoomEvent.TrackSubscribed,
        (track: any, _publication: any, _participant: any) => {
          if (track.kind === "audio") {
            const el = track.attach();
            el.id = `lk-dm-audio-${track.sid}`;
            document.body.appendChild(el);
          }
        },
      );

      room.on(
        RoomEvent.TrackUnsubscribed,
        (track: any) => {
          track.detach().forEach((el: HTMLMediaElement) => el.remove());
        },
      );

      await room.connect(livekitUrl, token);
      await room.localParticipant.setMicrophoneEnabled(true);

      roomRef.current = room;

      // Poll local audio level
      audioLevelIntervalRef.current = setInterval(() => {
        const lp = room.localParticipant;
        if (lp) {
          setLocalAudioLevel(lp.audioLevel ?? 0);
        }
      }, 100);
    },
    [cleanup],
  );

  // ── Call actions ──────────────────────────────────────────────────

  const initiateCall = useCallback(
    async (pid: string, channelId: string, recipientDisplayName: string) => {
      if (activeCallRef.current) return;

      setCallState("ringing-outgoing");
      setCallRole("caller");
      setRecipientName(recipientDisplayName);

      try {
        const res = await apiFetch(
          `/api/projects/${pid}/chat/channels/${channelId}/voice/call`,
          { method: "POST" },
        );

        if (!res.ok) throw new Error("Failed to initiate call");

        const data: InitiateCallResponse = await res.json();
        if (!data.success || !data.token || !data.livekit_url) {
          throw new Error(data.error || "Missing token");
        }

        // Set active call with the returned call_id
        setActiveCall({
          id: data.call_id || "",
          channel_id: channelId,
          caller_id: userIdRef.current || "",
          recipient_id: "",
          status: "ringing",
          started_at: null,
          ended_at: null,
          created_at: new Date().toISOString(),
        });

        startRingtone();
        await connectToLiveKit(data.token, data.livekit_url);

        // Auto-cancel after 30 seconds if still ringing
        ringingTimeoutRef.current = setTimeout(() => {
          if (callStateRef.current === "ringing-outgoing") {
            void cancelCallInternal(pid);
          }
        }, 30000);
      } catch (err) {
        console.error("Failed to initiate DM call:", err);
        cleanup();
      }
    },
    [cleanup, connectToLiveKit, startRingtone],
  );

  const acceptCall = useCallback(
    async (pid: string) => {
      const call = activeCallRef.current;
      if (!call) return;

      try {
        const res = await apiFetch(
          `/api/projects/${pid}/chat/channels/${call.channel_id}/voice/accept`,
          { method: "POST" },
        );

        if (!res.ok) throw new Error("Failed to accept call");

        const data: AcceptCallResponse = await res.json();
        if (!data.success || !data.token || !data.livekit_url) {
          throw new Error(data.error || "Missing token");
        }

        stopRingtone();
        if (ringingTimeoutRef.current) {
          clearTimeout(ringingTimeoutRef.current);
          ringingTimeoutRef.current = null;
        }

        setCallState("active");
        setActiveCall((prev) =>
          prev ? { ...prev, status: "active" } : prev,
        );

        await connectToLiveKit(data.token, data.livekit_url);
      } catch (err) {
        console.error("Failed to accept DM call:", err);
        cleanup();
      }
    },
    [cleanup, connectToLiveKit, stopRingtone],
  );

  const declineCall = useCallback(
    async (pid: string) => {
      const call = activeCallRef.current;
      if (!call) return;

      try {
        await apiFetch(
          `/api/projects/${pid}/chat/channels/${call.channel_id}/voice/decline`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "decline" }),
          },
        );
      } catch {
        // Best-effort
      }
      cleanup();
    },
    [cleanup],
  );

  const cancelCallInternal = useCallback(
    async (pid: string) => {
      const call = activeCallRef.current;
      if (!call) return;

      try {
        await apiFetch(
          `/api/projects/${pid}/chat/channels/${call.channel_id}/voice/decline`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "cancel" }),
          },
        );
      } catch {
        // Best-effort
      }
      cleanup();
    },
    [cleanup],
  );

  const cancelCall = useCallback(
    async (pid: string) => {
      await cancelCallInternal(pid);
    },
    [cancelCallInternal],
  );

  const endCall = useCallback(
    async (pid: string) => {
      const call = activeCallRef.current;
      if (!call) return;

      try {
        await apiFetch(
          `/api/projects/${pid}/chat/channels/${call.channel_id}/voice/decline`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "end" }),
          },
        );
      } catch {
        // Best-effort
      }
      cleanup();
    },
    [cleanup],
  );

  // ── Mute / Deafen ────────────────────────────────────────────────

  const toggleMute = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;

    const newMuted = !isMuted;
    room.localParticipant.setMicrophoneEnabled(!newMuted);
    setIsMuted(newMuted);
  }, [isMuted]);

  const toggleDeafen = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;

    const newDeafened = !isDeafened;
    setIsDeafened(newDeafened);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    room.remoteParticipants.forEach((participant: any) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      participant.audioTrackPublications.forEach((pub: any) => {
        pub.setEnabled(!newDeafened);
      });
    });

    if (newDeafened && !isMuted) {
      room.localParticipant.setMicrophoneEnabled(false);
      setIsMuted(true);
    }
  }, [isDeafened, isMuted]);

  // ── Realtime subscription ─────────────────────────────────────────

  useEffect(() => {
    if (!userId) return;

    const supabase = createClient();

    const channel = supabase
      .channel("dm-calls-realtime")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "dm_calls",
        },
        (payload) => {
          const call = payload.new as DMCall;

          // Only handle calls where I'm the recipient and it's ringing
          if (call.recipient_id !== userId) return;
          if (call.status !== "ringing") return;

          // Don't override an existing active call
          if (activeCallRef.current) return;

          setActiveCall(call);
          setCallRole("recipient");
          setCallState("ringing-incoming");
          setCallerName(null); // Will be resolved by the UI from member data
          startRingtone();

          // Auto-timeout: if not answered in 30s, treat as missed
          ringingTimeoutRef.current = setTimeout(() => {
            if (callStateRef.current === "ringing-incoming") {
              cleanup();
            }
          }, 30000);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "dm_calls",
        },
        (payload) => {
          const call = payload.new as DMCall;
          const currentCall = activeCallRef.current;
          if (!currentCall || currentCall.id !== call.id) return;

          if (call.status === "active") {
            stopRingtone();
            if (ringingTimeoutRef.current) {
              clearTimeout(ringingTimeoutRef.current);
              ringingTimeoutRef.current = null;
            }
            setCallState("active");
            setActiveCall(call);
          } else if (
            call.status === "declined" ||
            call.status === "missed" ||
            call.status === "ended"
          ) {
            cleanup();
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "dm_calls",
        },
        (payload) => {
          const call = payload.old as DMCall;
          const currentCall = activeCallRef.current;
          if (!currentCall || currentCall.id !== call.id) return;
          cleanup();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, cleanup, startRingtone, stopRingtone]);

  // ── Disconnect on tab close / navigation ──────────────────────────

  useEffect(() => {
    const handleBeforeUnload = () => {
      const room = roomRef.current;
      if (room) room.disconnect();

      // Best-effort backend notification via keepalive fetch
      const call = activeCallRef.current;
      const pid = projectIdRef.current;
      if (call && pid) {
        const action = callStateRef.current === "active" ? "end" : "cancel";
        const token = localStorage.getItem("accessToken");
        if (token) {
          fetch(`/api/projects/${pid}/chat/channels/${call.channel_id}/voice/decline`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ action }),
            keepalive: true,
          }).catch(() => {});
        }
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      const room = roomRef.current;
      if (room) {
        room.disconnect();
        roomRef.current = null;
      }
    };
  }, []);

  return (
    <DMCallContext.Provider
      value={{
        activeCall,
        callRole,
        callState,
        callerName,
        recipientName,
        isMuted,
        isDeafened,
        localAudioLevel,
        speakingUserIds,
        initiateCall,
        acceptCall,
        declineCall,
        cancelCall,
        endCall,
        toggleMute,
        toggleDeafen,
      }}
    >
      {children}
    </DMCallContext.Provider>
  );
}

export function useDMCall() {
  return useContext(DMCallContext);
}
