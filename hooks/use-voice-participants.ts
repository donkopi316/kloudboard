"use client";

import { useEffect, useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  VoiceParticipant,
  VoiceParticipantWithUser,
} from "@/lib/types/chat.types";

export function useVoiceParticipants(
  voiceChannelIds: string[],
  teamMembers: Array<{
    id?: string;
    user_id?: string;
    full_name?: string | null;
    name?: string;
    email?: string;
    avatar_url?: string | null;
  }>,
) {
  const [rawParticipants, setRawParticipants] = useState<VoiceParticipant[]>([]);

  const channelIdsKey = voiceChannelIds.sort().join(",");

  useEffect(() => {
    if (voiceChannelIds.length === 0) {
      setRawParticipants([]);
      return;
    }

    const supabase = createClient();

    const fetchParticipants = () => {
      supabase
        .from("voice_participants")
        .select("*")
        .in("channel_id", voiceChannelIds)
        .then(({ data }) => {
          if (data) setRawParticipants(data as VoiceParticipant[]);
        });
    };

    fetchParticipants();

    const channel = supabase
      .channel("voice_participants_changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "voice_participants",
        },
        () => fetchParticipants(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelIdsKey]);

  // Re-resolve user info whenever teamMembers or raw rows change
  const participantsByChannel = useMemo(() => {
    const map = new Map<string, VoiceParticipantWithUser[]>();
    for (const row of rawParticipants) {
      const member = teamMembers.find(
        (m) => (m.user_id || m.id) === row.user_id,
      );
      const enriched: VoiceParticipantWithUser = {
        ...row,
        user_name: member?.full_name || member?.name || undefined,
        user_email: member?.email || undefined,
        user_avatar_url: member?.avatar_url || undefined,
      };
      const list = map.get(row.channel_id) || [];
      list.push(enriched);
      map.set(row.channel_id, list);
    }
    return map;
  }, [rawParticipants, teamMembers]);

  return participantsByChannel;
}
