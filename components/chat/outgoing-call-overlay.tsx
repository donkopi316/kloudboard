"use client";

import { PhoneOff } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface OutgoingCallOverlayProps {
  recipientName: string;
  recipientAvatar?: string;
  onCancel: () => void;
}

export function OutgoingCallOverlay({
  recipientName,
  recipientAvatar,
  onCancel,
}: OutgoingCallOverlayProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" />

      {/* Card */}
      <div className="relative bg-white rounded-2xl shadow-2xl px-10 py-8 flex flex-col items-center gap-5 animate-in fade-in zoom-in-95 duration-200">
        {/* Avatar with slow pulse */}
        <div className="relative">
          <div className="absolute -inset-2 rounded-full bg-gray-300/30 animate-pulse" />
          <Avatar className="h-16 w-16 relative">
            <AvatarImage src={recipientAvatar} />
            <AvatarFallback className="text-lg font-semibold bg-gray-100 text-gray-600">
              {recipientName
                .split(" ")
                .map((w) => w[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </div>

        {/* Info */}
        <div className="text-center">
          <p className="text-lg font-semibold text-gray-900">{recipientName}</p>
          <p className="text-sm text-gray-500 animate-pulse">Calling...</p>
        </div>

        {/* Cancel button */}
        <button
          type="button"
          onClick={onCancel}
          className="h-12 w-12 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-colors"
          title="Cancel call"
        >
          <PhoneOff className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
