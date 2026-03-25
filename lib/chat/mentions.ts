export type MentionType = "user" | "role";

export interface Mention {
  id?: string;
  label: string;
  type?: MentionType;
}

export type MentionSegment =
  | { type: "text"; value: string }
  | { type: "mention"; value: Mention };

const MENTION_REGEX =
  /@([A-Za-z0-9._-]+(?:\s+[A-Za-z0-9._-]+)*)/g;

export function parseMentions(text: string): MentionSegment[] {
  const segments: MentionSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(MENTION_REGEX)) {
    const matchIndex = match.index ?? 0;

    if (matchIndex > lastIndex) {
      segments.push({
        type: "text",
        value: text.slice(lastIndex, matchIndex),
      });
    }

    const label = match[1];
    segments.push({
      type: "mention",
      value: { label },
    });

    lastIndex = matchIndex + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: "text",
      value: text.slice(lastIndex),
    });
  }

  return segments;
}

