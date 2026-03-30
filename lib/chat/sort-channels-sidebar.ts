import type {
  ChannelCategory,
  ChatChannelWithMembers,
} from "@/lib/types/chat.types";

/** Match backend ordering: DMs last; then category position; uncategorized after named categories; sidebar_position; created_at. */
export function sortChatChannelsForSidebar(
  channels: ChatChannelWithMembers[],
  categoryRows: ChannelCategory[],
): ChatChannelWithMembers[] {
  const catPos = new Map(categoryRows.map((c) => [c.id, c.position]));
  const positions = categoryRows.map((c) => c.position);
  const maxCatPos = positions.length ? Math.max(...positions) : -1;
  const uncategorizedOrder = maxCatPos + 1;

  const rank = (
    ch: ChatChannelWithMembers,
  ): [number, number, number, string] => {
    if (ch.type === "dm") {
      return [2, 0, 0, ch.created_at ?? ""];
    }
    const catKey = ch.category_id
      ? (catPos.get(ch.category_id) ?? 1_000_000)
      : uncategorizedOrder;
    const sp = Number(ch.sidebar_position) || 0;
    return [0, catKey, sp, ch.created_at ?? ""];
  };

  return [...channels].sort((a, b) => {
    const ka = rank(a);
    const kb = rank(b);
    for (let i = 0; i < 3; i++) {
      const na = ka[i] as number;
      const nb = kb[i] as number;
      if (na !== nb) return na - nb;
    }
    return ka[3].localeCompare(kb[3]);
  });
}
