import type { ChatChannelWithMembers } from "@/lib/types/chat.types";

/**
 * Channel ids for starred; team member user_ids for DM list order.
 * `main` is legacy: channel order is stored in the DB (`sidebar_position` / categories).
 * It is kept for backwards-compatible localStorage shape only (always saved as []).
 */
export type SidebarChannelOrder = {
  starred: string[];
  main: string[];
  dmMembers: string[];
};

function storageKey(userId: string, projectId: string) {
  return `chat_channel_sidebar_order_v1:${userId}:${projectId}`;
}

export function loadSidebarChannelOrder(
  userId: string,
  projectId: string
): SidebarChannelOrder | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(userId, projectId));
    if (!raw) return null;
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== "object") return null;
    const obj = p as Record<string, unknown>;
    return {
      starred: Array.isArray(obj.starred)
        ? obj.starred.filter((x): x is string => typeof x === "string")
        : [],
      main: Array.isArray(obj.main)
        ? obj.main.filter((x): x is string => typeof x === "string")
        : [],
      dmMembers: Array.isArray(obj.dmMembers)
        ? obj.dmMembers.filter((x): x is string => typeof x === "string")
        : [],
    };
  } catch {
    return null;
  }
}

export function saveSidebarChannelOrder(
  userId: string,
  projectId: string,
  order: SidebarChannelOrder
) {
  try {
    localStorage.setItem(storageKey(userId, projectId), JSON.stringify(order));
  } catch {
    // ignore quota / private mode
  }
}

/** Apply saved id order; unknown ids keep their relative order from `channels`. */
export function orderChannelsBySavedIds(
  channels: ChatChannelWithMembers[],
  savedIds: string[] | undefined
): ChatChannelWithMembers[] {
  if (!savedIds?.length) return channels;
  const byId = new Map(channels.map((c) => [c.id, c]));
  const ordered: ChatChannelWithMembers[] = [];
  const seen = new Set<string>();
  for (const id of savedIds) {
    const c = byId.get(id);
    if (c) {
      ordered.push(c);
      seen.add(id);
    }
  }
  for (const c of channels) {
    if (!seen.has(c.id)) ordered.push(c);
  }
  return ordered;
}

/** Same as orderChannelsBySavedIds but keyed by `user_id` (DM sidebar). */
export function orderTeamMembersBySavedUserIds<T extends { user_id: string }>(
  members: T[],
  savedUserIds: string[] | undefined
): T[] {
  if (!savedUserIds?.length) return members;
  const byId = new Map(members.map((m) => [m.user_id, m]));
  const ordered: T[] = [];
  const seen = new Set<string>();
  for (const id of savedUserIds) {
    const m = byId.get(id);
    if (m) {
      ordered.push(m);
      seen.add(id);
    }
  }
  for (const m of members) {
    if (!seen.has(m.user_id)) ordered.push(m);
  }
  return ordered;
}
