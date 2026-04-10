"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { Mic, Square, Play, Pause, Trash2, Send, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useVoiceRecorder } from "@/hooks/use-voice-recorder";

interface VoiceRecorderWidgetProps {
  /** Called when user confirms the recording and wants to send it. */
  onRecordingComplete: (blob: Blob, duration: number) => void;
  /** Called when user cancels / discards the recording UI. */
  onCancel: () => void;
  /** Max recording duration in seconds (default 300 = 5 min). */
  maxDuration?: number;
  /** Show a loading state while the voice note is being uploaded. */
  uploading?: boolean;
  className?: string;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function VoiceRecorderWidget({
  onRecordingComplete,
  onCancel,
  maxDuration = 300,
  uploading = false,
  className,
}: VoiceRecorderWidgetProps) {
  const {
    isRecording,
    duration,
    audioBlob,
    audioUrl,
    error,
    start,
    stop,
    cancel,
    amplitude,
  } = useVoiceRecorder({ maxDuration });

  const [previewPlaying, setPreviewPlaying] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [hasStarted, setHasStarted] = useState(false);

  // Auto-start recording on mount
  useEffect(() => {
    if (!hasStarted) {
      setHasStarted(true);
      start();
    }
  }, [hasStarted, start]);

  // Clean up preview audio on unmount
  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = "";
      }
    };
  }, []);

  const handleStop = useCallback(() => {
    stop();
  }, [stop]);

  const handleDiscard = useCallback(() => {
    cancel();
    onCancel();
  }, [cancel, onCancel]);

  const handleSend = useCallback(() => {
    if (audioBlob) {
      onRecordingComplete(audioBlob, duration);
    }
  }, [audioBlob, duration, onRecordingComplete]);

  const togglePreview = useCallback(() => {
    if (!audioUrl) return;

    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio(audioUrl);
      previewAudioRef.current.onended = () => setPreviewPlaying(false);
    }

    if (previewPlaying) {
      previewAudioRef.current.pause();
      setPreviewPlaying(false);
    } else {
      previewAudioRef.current.play().catch(() => {});
      setPreviewPlaying(true);
    }
  }, [audioUrl, previewPlaying]);

  // Error state
  if (error) {
    return (
      <div className={cn("flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200", className)}>
        <Mic className="h-4 w-4 text-red-400 shrink-0" />
        <p className="text-xs text-red-600 flex-1">{error}</p>
        <button
          type="button"
          onClick={onCancel}
          className="text-red-400 hover:text-red-600 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  // Recording state
  if (isRecording) {
    return (
      <div className={cn("flex items-center gap-3 px-3 py-2 rounded-lg bg-gray-50 border border-gray-200", className)}>
        {/* Pulsing red dot */}
        <div className="relative flex items-center justify-center shrink-0">
          <span
            className="absolute h-5 w-5 rounded-full bg-red-400 animate-ping opacity-40"
            style={{ animationDuration: "1.5s" }}
          />
          <span className="relative h-2.5 w-2.5 rounded-full bg-red-500" />
        </div>

        {/* Live amplitude bars */}
        <div className="flex items-center gap-[2px] flex-1 h-6">
          {Array.from({ length: 24 }).map((_, i) => {
            const base = 0.15;
            const scale = base + amplitude * (0.5 + Math.sin(i * 0.7 + Date.now() / 200) * 0.3);
            return (
              <div
                key={i}
                className="w-[2px] rounded-full bg-red-400 transition-all duration-75"
                style={{ height: `${Math.round(scale * 22)}px` }}
              />
            );
          })}
        </div>

        {/* Timer */}
        <span className="text-xs font-medium text-gray-600 tabular-nums min-w-[36px]">
          {formatTime(duration)}
        </span>

        {/* Stop button */}
        <button
          type="button"
          onClick={handleStop}
          className="h-7 w-7 flex items-center justify-center rounded-full bg-red-500 hover:bg-red-600 text-white transition-colors"
          title="Stop recording"
        >
          <Square className="h-3 w-3" fill="currentColor" />
        </button>

        {/* Cancel */}
        <button
          type="button"
          onClick={handleDiscard}
          className="text-gray-400 hover:text-gray-600 transition-colors"
          title="Cancel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  // Preview state (recording done, ready to send)
  if (audioBlob && audioUrl) {
    return (
      <div className={cn("flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-50 border border-gray-200", className)}>
        {/* Preview play */}
        <button
          type="button"
          onClick={togglePreview}
          className="h-7 w-7 flex items-center justify-center rounded-full bg-gray-200 hover:bg-gray-300 text-gray-700 transition-colors shrink-0"
          title={previewPlaying ? "Pause preview" : "Play preview"}
        >
          {previewPlaying ? (
            <Pause className="h-3 w-3" fill="currentColor" />
          ) : (
            <Play className="h-3 w-3 ml-0.5" fill="currentColor" />
          )}
        </button>

        {/* Duration */}
        <span className="text-xs text-gray-500 tabular-nums flex-1">
          Voice note · {formatTime(duration)}
        </span>

        {/* Discard */}
        <button
          type="button"
          onClick={handleDiscard}
          className="h-7 w-7 flex items-center justify-center rounded-full text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
          title="Discard"
          disabled={uploading}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>

        {/* Send */}
        <button
          type="button"
          onClick={handleSend}
          disabled={uploading}
          className="h-7 px-3 flex items-center gap-1.5 rounded-full bg-gray-900 hover:bg-gray-700 text-white text-xs font-medium transition-colors disabled:opacity-50"
          title="Send voice note"
        >
          {uploading ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Send className="h-3 w-3" />
          )}
          Send
        </button>
      </div>
    );
  }

  // Fallback: not started yet (shouldn't normally show due to auto-start)
  return (
    <div className={cn("flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-50 border border-gray-200", className)}>
      <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
      <span className="text-xs text-gray-500">Starting recorder...</span>
      <button
        type="button"
        onClick={onCancel}
        className="ml-auto text-gray-400 hover:text-gray-600 transition-colors"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
