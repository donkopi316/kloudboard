"use client";

import {
  Mic,
  MicOff,
  Headphones,
  HeadphoneOff,
  PhoneOff,
  Signal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useVoiceChannel } from "@/contexts/voice-channel-context";

export function VoiceControlBar() {
  const {
    connectedChannelId,
    connectedChannelName,
    connectionState,
    isMuted,
    isDeafened,
    localAudioLevel,
    leaveChannel,
    toggleMute,
    toggleDeafen,
  } = useVoiceChannel();

  if (!connectedChannelId) return null;

  // Map 0-1 audio level to bar count (0-4) — amplified for sensitivity
  const activeBars = isMuted ? 0 : Math.min(4, Math.ceil(localAudioLevel * 20));

  return (
    <div className="border-t border-gray-100 bg-gray-50/60 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        {/* Channel info */}
        <div className="flex items-center gap-2 min-w-0">
          <Signal
            size={14}
            className={cn(
              connectionState === "connected"
                ? "text-green-500"
                : "text-yellow-500",
            )}
          />
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-gray-700 truncate">
              {connectedChannelName || "Voice Channel"}
            </p>
            <p className="text-[10px] text-gray-400">
              {connectionState === "connecting"
                ? "Connecting..."
                : "Voice Connected"}
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1">
          {/* Mic level indicator */}
          <div className="flex items-end gap-[2px] h-4 mr-1">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={cn(
                  "w-[3px] rounded-full transition-colors duration-75",
                  activeBars > i ? "bg-green-500" : "bg-gray-200",
                )}
                style={{ height: `${6 + i * 3}px` }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={toggleMute}
            className={cn(
              "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
              isMuted
                ? "bg-red-100 text-red-500 hover:bg-red-200"
                : "text-gray-500 hover:bg-gray-200",
            )}
            title={isMuted ? "Unmute" : "Mute"}
          >
            {isMuted ? <MicOff size={14} /> : <Mic size={14} />}
          </button>

          <button
            type="button"
            onClick={toggleDeafen}
            className={cn(
              "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
              isDeafened
                ? "bg-red-100 text-red-500 hover:bg-red-200"
                : "text-gray-500 hover:bg-gray-200",
            )}
            title={isDeafened ? "Undeafen" : "Deafen"}
          >
            {isDeafened ? (
              <HeadphoneOff size={14} />
            ) : (
              <Headphones size={14} />
            )}
          </button>

          <button
            type="button"
            onClick={leaveChannel}
            className="h-7 w-7 rounded-md flex items-center justify-center bg-red-500 text-white hover:bg-red-600 transition-colors"
            title="Disconnect"
          >
            <PhoneOff size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
