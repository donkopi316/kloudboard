"use client";

import { Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useVoiceChannel } from "@/contexts/voice-channel-context";
import { useDMCall } from "@/contexts/dm-call-context";
import type {
  ChatChannelWithMembers,
  VoiceParticipantWithUser,
} from "@/lib/types/chat.types";

interface VoiceChannelItemProps {
  channel: ChatChannelWithMembers;
  projectId: string;
  participants: VoiceParticipantWithUser[];
  speakingUserIds: Set<string>;
}

export function VoiceChannelItem({
  channel,
  projectId,
  participants,
  speakingUserIds,
}: VoiceChannelItemProps) {
  const { connectedChannelId, joinChannel } = useVoiceChannel();
  const dmCall = useDMCall();
  const isConnected = connectedChannelId === channel.id;
  const channelName = channel.name || "Voice";

  const handleJoin = async () => {
    // End active DM call before joining voice channel
    if (dmCall.callState === "active" || dmCall.callState === "ringing-outgoing") {
      await dmCall.endCall(projectId);
    }
    joinChannel(projectId, channel.id, channelName);
  };

  return (
    <div className="py-0.5">
      <button
        type="button"
        onClick={handleJoin}
        className={cn(
          "w-full flex items-center gap-2 py-1.5 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
          isConnected ? "bg-green-50" : "hover:bg-gray-50",
        )}
      >
        <Volume2
          size={14}
          className={cn(
            "flex-shrink-0",
            isConnected ? "text-green-600" : "text-gray-400",
          )}
        />
        <span
          className={cn(
            "text-[13px] truncate flex-1",
            isConnected ? "text-green-700 font-medium" : "text-foreground",
          )}
        >
          {channelName}
        </span>
        {participants.length > 0 && (
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {participants.length}
          </span>
        )}
      </button>

      {/* Show connected participants below the channel name */}
      {participants.length > 0 && (
        <div className="ml-6 mt-0.5 mb-1 space-y-0.5">
          {participants.map((p) => {
            const isSpeaking = speakingUserIds.has(p.user_id);
            const initials = (p.user_name || p.user_email || "?")
              .charAt(0)
              .toUpperCase();

            return (
              <div
                key={p.user_id}
                className="flex items-center gap-2 py-0.5 px-1"
              >
                <div
                  className={cn(
                    "rounded-full",
                    isSpeaking && "ring-2 ring-green-400 ring-offset-1",
                  )}
                >
                  <Avatar className="h-5 w-5">
                    {p.user_avatar_url && (
                      <AvatarImage src={p.user_avatar_url} />
                    )}
                    <AvatarFallback className="text-[9px] bg-gray-100 text-gray-500">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                </div>
                <span className="text-[11px] text-muted-foreground truncate">
                  {p.user_name || p.user_email || "Unknown"}
                </span>
                {p.is_muted && (
                  <span className="text-[9px] text-red-400">muted</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
