import emojiRegex from "emoji-regex";

/**
 * True when the trimmed message is exactly one emoji sequence (incl. ZWJ families, skin tones).
 * False for attachments, review notifications, plain text, or multiple emojis.
 */
export function isSingleEmojiOnlyMessage(text: string): boolean {
  const s = text.trim();
  if (!s) return false;
  if (s.startsWith("📎 ") || s.startsWith("🔍 REVIEW_NOTIFICATION:")) {
    return false;
  }
  const re = emojiRegex();
  const matches = [...s.matchAll(re)];
  if (matches.length !== 1) return false;
  return matches[0][0] === s;
}

/** Tailwind classes for Discord-style “jumboji” in main chat. */
export const chatJumboEmojiClassName =
  "text-[2.125rem] leading-none tracking-tight";

/** Slightly smaller in narrow thread sidebar. */
export const threadJumboEmojiClassName =
  "text-[1.875rem] leading-none tracking-tight";
