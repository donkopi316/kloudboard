export type MentionType = "user" | "role";

export interface Mention {
  id?: string;
  label: string;
  type?: MentionType;
}

export type MentionSegment =
  | { type: "text"; value: string }
  | { type: "mention"; value: Mention };

/** Minimal shape for resolving @mention spans against a project roster */
export interface MentionRosterMember {
  full_name?: string | null;
  email?: string | null;
}

const BROADCAST_LABELS = ["everyone", "channel", "here"] as const;

function isValidMentionBoundary(afterAt: string, candidateLen: number): boolean {
  if (candidateLen === 0) return false;
  if (afterAt.length === candidateLen) return true;
  const ch = afterAt[candidateLen]!;
  if (/\s/.test(ch)) return true;
  if (/[.,;:!?)\]}]/.test(ch)) return true;
  return false;
}

function collectCandidatesForMember(m: MentionRosterMember): string[] {
  const out: string[] = [];
  const name = m.full_name?.trim();
  if (name) out.push(name);
  if (m.email) {
    out.push(m.email.toLowerCase());
    const local = m.email.split("@")[0];
    if (local) out.push(local.toLowerCase());
  }
  return out;
}

/**
 * Longest known label (broadcast + roster) that matches the text after `@`,
 * with a boundary so trailing words are not swallowed.
 */
export function resolveMentionSpanFromRoster(
  textStartingWithAt: string,
  roster: MentionRosterMember[],
): { consumed: number; label: string } | null {
  if (!textStartingWithAt.startsWith("@")) return null;
  const afterAt = textStartingWithAt.slice(1);
  if (afterAt.length === 0) return null;

  const candidates = new Set<string>([...BROADCAST_LABELS]);
  for (const m of roster) {
    for (const c of collectCandidatesForMember(m)) {
      if (c) candidates.add(c);
    }
  }

  let bestLen = 0;
  for (const c of candidates) {
    if (c.length === 0) continue;
    if (afterAt.length < c.length) continue;
    if (!afterAt.toLowerCase().startsWith(c.toLowerCase())) continue;
    if (!isValidMentionBoundary(afterAt, c.length)) continue;
    if (c.length > bestLen) bestLen = c.length;
  }

  if (bestLen === 0) return null;
  return {
    consumed: 1 + bestLen,
    label: afterAt.slice(0, bestLen),
  };
}

function resolveSpanOrFallback(
  textStartingWithAt: string,
  roster: MentionRosterMember[] | undefined,
): { consumed: number; label: string } | null {
  const fromRoster =
    roster !== undefined
      ? resolveMentionSpanFromRoster(textStartingWithAt, roster)
      : null;
  if (fromRoster) return fromRoster;
  const fallback = textStartingWithAt.match(/^@([^\s@]+)/);
  if (fallback) {
    return { consumed: fallback[0].length, label: fallback[1] };
  }
  return null;
}

/**
 * Split text into plain segments and @mentions. When `roster` is set, mention
 * spans match broadcast labels and team member names/emails; otherwise only a
 * single token after `@` is treated as a mention.
 */
export function parseMentions(
  text: string,
  roster?: MentionRosterMember[],
): MentionSegment[] {
  const segments: MentionSegment[] = [];
  let i = 0;
  while (i < text.length) {
    const at = text.indexOf("@", i);
    if (at === -1) {
      segments.push({ type: "text", value: text.slice(i) });
      break;
    }
    if (at > i) {
      segments.push({ type: "text", value: text.slice(i, at) });
    }
    const rest = text.slice(at);
    const span = resolveSpanOrFallback(rest, roster);
    if (!span) {
      segments.push({ type: "text", value: "@" });
      i = at + 1;
      continue;
    }
    segments.push({
      type: "mention",
      value: { label: span.label },
    });
    i = at + span.consumed;
  }
  return segments;
}
