"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Play, Pause, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface VoicePlayerProps {
  src: string;
  duration?: number;
  transcription?: string | null;
  className?: string;
  /** Compact mode for chat bubbles vs full mode for review comments */
  compact?: boolean;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Generate pseudo-random waveform bars from a seed (deterministic). */
function generateWaveformBars(count: number, seed: string): number[] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    hash = (hash * 16807 + 7) % 2147483647;
    bars.push(0.15 + (Math.abs(hash) % 100) / 100 * 0.85);
  }
  return bars;
}

export function VoicePlayer({
  src,
  duration: initialDuration,
  transcription,
  className,
  compact = false,
}: VoicePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(initialDuration ?? 0);
  const [showTranscription, setShowTranscription] = useState(false);
  const barCount = compact ? 32 : 48;
  const waveformBars = React.useMemo(
    () => generateWaveformBars(barCount, src),
    [barCount, src],
  );

  useEffect(() => {
    const audio = new Audio(src);
    audioRef.current = audio;

    const updateDuration = () => {
      if (audio.duration && isFinite(audio.duration)) {
        setTotalDuration(audio.duration);
      }
    };

    audio.addEventListener("loadedmetadata", updateDuration);
    audio.addEventListener("durationchange", updateDuration);

    audio.addEventListener("timeupdate", () => {
      setCurrentTime(audio.currentTime);
      // webm files may not report duration until playback — update if we get it
      updateDuration();
    });

    audio.addEventListener("ended", () => {
      setIsPlaying(false);
      setCurrentTime(0);
      // On ended, duration is guaranteed to be known
      updateDuration();
    });

    return () => {
      audio.pause();
      audio.src = "";
    };
  }, [src]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().catch(() => {});
      setIsPlaying(true);
    }
  }, [isPlaying]);

  const handleWaveformClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const audio = audioRef.current;
      if (!audio || !totalDuration) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      audio.currentTime = ratio * totalDuration;
      setCurrentTime(audio.currentTime);
    },
    [totalDuration],
  );

  const progress = totalDuration > 0 ? currentTime / totalDuration : 0;

  return (
    <div className={cn("flex flex-col", className)}>
      <div
        className={cn(
          "flex items-center gap-2.5 rounded-xl bg-gray-100 border border-gray-200",
          compact ? "px-3 py-2" : "px-3.5 py-2.5",
        )}
      >
        {/* Play/pause */}
        <button
          type="button"
          onClick={togglePlay}
          className={cn(
            "flex items-center justify-center rounded-full bg-gray-900 text-white shrink-0 transition-colors hover:bg-gray-700",
            compact ? "h-7 w-7" : "h-8 w-8",
          )}
        >
          {isPlaying ? (
            <Pause className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} fill="currentColor" />
          ) : (
            <Play className={cn(compact ? "h-3 w-3" : "h-3.5 w-3.5", "ml-0.5")} fill="currentColor" />
          )}
        </button>

        {/* Waveform */}
        <div
          className="flex-1 flex items-center gap-[2px] cursor-pointer h-7"
          onClick={handleWaveformClick}
          role="slider"
          aria-label="Audio progress"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          tabIndex={0}
        >
          {waveformBars.map((height, i) => {
            const barProgress = i / waveformBars.length;
            const isActive = barProgress < progress;
            return (
              <div
                key={i}
                className={cn(
                  "rounded-full transition-colors duration-100",
                  compact ? "w-[2px]" : "w-[2.5px]",
                  isActive ? "bg-gray-900" : "bg-gray-300",
                )}
                style={{
                  height: `${Math.round(height * (compact ? 20 : 26))}px`,
                }}
              />
            );
          })}
        </div>

        {/* Duration */}
        <span className="text-[11px] font-medium text-gray-500 tabular-nums shrink-0 min-w-[36px] text-right">
          {isPlaying || currentTime > 0
            ? formatTime(currentTime)
            : formatTime(totalDuration)}
        </span>
      </div>

      {/* Transcription toggle */}
      {transcription && (
        <div className="mt-1">
          <button
            type="button"
            onClick={() => setShowTranscription((v) => !v)}
            className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-gray-600 transition-colors"
          >
            {showTranscription ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
            {showTranscription ? "Hide transcript" : "Show transcript"}
          </button>
          {showTranscription && (
            <p className="mt-1 text-xs text-gray-600 leading-relaxed pl-1">
              {transcription}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
