"use client";

import { useEffect, useState, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  VoiceParticipant,
  VoiceParticipantWithUser,
} from "@/lib/types/chat.types";

/**
 * Subscribes to voice_participants for all voice channels in the project.
 * Returns a map of channelId → participants (with user info resolved from the
 * teamMembers array).
 */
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
  const [participantsByChannel, setParticipantsByChannel] = useState<
    Map<string, VoiceParticipantWithUser[]>
  >(new Map());

  const teamMembersRef = useRef(teamMembers);
  teamMembersRef.current = teamMembers;

  const channelIdsKey = voiceChannelIds.sort().join(",");

  useEffect(() => {
    if (voiceChannelIds.length === 0) return;

    const supabase = createClient();

    const resolveUser = (
      userId: string,
    ): Omit<VoiceParticipantWithUser, keyof VoiceParticipant> => {
      const member = teamMembersRef.current.find(
        (m) => (m.user_id || m.id) === userId,
      );
      return {
        user_name: member?.full_name || member?.name || undefined,
        user_email: member?.email || undefined,
        user_avatar_url: member?.avatar_url || undefined,
      };
    };

    const rebuildMap = (rows: VoiceParticipant[]) => {
      const map = new Map<string, VoiceParticipantWithUser[]>();
      for (const row of rows) {
        const enriched: VoiceParticipantWithUser = {
          ...row,
          ...resolveUser(row.user_id),
        };
        const list = map.get(row.channel_id) || [];
        list.push(enriched);
        map.set(row.channel_id, list);
      }
      setParticipantsByChannel(map);
    };

    // Initial fetch
    supabase
      .from("voice_participants")
      .select("*")
      .in("channel_id", voiceChannelIds)
      .then(({ data }) => {
        if (data) rebuildMap(data as VoiceParticipant[]);
      });

    // Realtime subscription
    const channel = supabase
      .channel("voice_participants_changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "voice_participants",
        },
        () => {
          // Refetch on any change (INSERT, UPDATE, DELETE)
          supabase
            .from("voice_participants")
            .select("*")
            .in("channel_id", voiceChannelIds)
            .then(({ data }) => {
              if (data) rebuildMap(data as VoiceParticipant[]);
            });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelIdsKey]);

  return participantsByChannel;
}
