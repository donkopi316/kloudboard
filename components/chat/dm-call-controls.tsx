"use client";

import { useState, useEffect } from "react";
import {
  Mic,
  MicOff,
  Headphones,
  HeadphoneOff,
  PhoneOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface DmCallControlsProps {
  otherUserName: string;
  otherUserAvatar?: string;
  isMuted: boolean;
  isDeafened: boolean;
  localAudioLevel: number;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onEndCall: () => void;
  startedAt: string | null;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function DmCallControls({
  otherUserName,
  otherUserAvatar,
  isMuted,
  isDeafened,
  localAudioLevel,
  onToggleMute,
  onToggleDeafen,
  onEndCall,
  startedAt,
}: DmCallControlsProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!startedAt) {
      setElapsed(0);
      return;
    }

    const start = new Date(startedAt).getTime();

    const tick = () => {
      setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [startedAt]);

  const activeBars = isMuted
    ? 0
    : Math.min(4, Math.ceil(localAudioLevel * 20));

  return (
    <div className="border-b border-gray-100 bg-gray-50/60 px-4 py-2">
      <div className="flex items-center justify-between gap-3">
        {/* Call info */}
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar className="h-7 w-7 shrink-0">
            <AvatarImage src={otherUserAvatar} />
            <AvatarFallback className="text-[10px] font-medium bg-gray-100 text-gray-600">
              {otherUserName
                .split(" ")
                .map((w) => w[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-gray-700 truncate">
              Call with {otherUserName}
            </p>
          </div>
          <span className="text-[12px] tabular-nums text-gray-400 shrink-0">
            {formatDuration(elapsed)}
          </span>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1">
          {/* Audio level bars */}
          <div className="flex items-end gap-[2px] h-4 mr-1">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={cn(
                  "w-[3px] rounded-full transition-colors duration-75",
                  activeBars > i ? "bg-green-500" : "bg-gray-200"
                )}
                style={{ height: `${6 + i * 3}px` }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className={cn(
              "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
              isMuted
                ? "bg-red-100 text-red-500 hover:bg-red-200"
                : "text-gray-500 hover:bg-gray-200"
            )}
            title={isMuted ? "Unmute" : "Mute"}
          >
            {isMuted ? <MicOff size={14} /> : <Mic size={14} />}
          </button>

          <button
            type="button"
            onClick={onToggleDeafen}
            className={cn(
              "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
              isDeafened
                ? "bg-red-100 text-red-500 hover:bg-red-200"
                : "text-gray-500 hover:bg-gray-200"
            )}
            title={isDeafened ? "Undeafen" : "Deafen"}
          >
            {isDeafened ? <HeadphoneOff size={14} /> : <Headphones size={14} />}
          </button>

          <button
            type="button"
            onClick={onEndCall}
            className="h-7 w-7 rounded-md flex items-center justify-center bg-red-500 text-white hover:bg-red-600 transition-colors"
            title="End call"
          >
            <PhoneOff size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
