"use client";

import { Phone, PhoneOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface IncomingCallModalProps {
  callerName: string;
  callerAvatar?: string;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCallModal({
  callerName,
  callerAvatar,
  onAccept,
  onDecline,
}: IncomingCallModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" />

      {/* Card */}
      <div className="relative bg-white rounded-2xl shadow-2xl px-10 py-8 flex flex-col items-center gap-5 animate-in fade-in zoom-in-95 duration-200">
        {/* Avatar with pulsing ring */}
        <div className="relative">
          <div className="absolute inset-0 rounded-full bg-green-400/30 animate-ping" />
          <div className="absolute -inset-1 rounded-full bg-green-400/20 animate-pulse" />
          <Avatar className="h-16 w-16 relative">
            <AvatarImage src={callerAvatar} />
            <AvatarFallback className="text-lg font-semibold bg-gray-100 text-gray-600">
              {callerName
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
          <p className="text-lg font-semibold text-gray-900">{callerName}</p>
          <p className="text-sm text-gray-500">Incoming call...</p>
        </div>

        {/* Buttons */}
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={onDecline}
            className="h-12 w-12 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-colors"
            title="Decline"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="h-12 w-12 rounded-full bg-green-500 hover:bg-green-600 text-white flex items-center justify-center transition-colors"
            title="Accept"
          >
            <Phone className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
