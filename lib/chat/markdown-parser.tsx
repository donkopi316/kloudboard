"use client";
import React from "react";

interface MentionChipProps {
  label: string;
}

export function MentionChip({ label }: MentionChipProps) {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-500 font-semibold hover:bg-blue-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 cursor-pointer text-sm"
    >
      <span>@{label}</span>
    </button>
  );
}

export interface MarkdownParseOptions {
  renderMention?: (mentionText: string) => React.ReactNode;
  /** When set, @ spans are resolved here first; unknown mentions fall back to a single token. */
  resolveMentionSpan?: (
    textStartingWithAt: string,
  ) => { consumed: number; label: string } | null;
}

function CardReference({
  cardNumber,
  projectId,
  onCardClick,
}: {
  cardNumber: number;
  projectId: string;
  onCardClick?: (cardNumber: number) => void;
}) {
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    onCardClick?.(cardNumber);
  };

  return (
    <button
      onClick={handleClick}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded font-medium text-sm transition-colors"
    >
      <span>#video{cardNumber}</span>
    </button>
  );
}

export function parseMarkdown(
  text: string,
  projectId: string,
  onCardClick?: (cardNumber: number) => void,
  options?: MarkdownParseOptions,
): React.ReactNode {
  const lines = text.split("\n");

  const parsedLines = lines.map((line, lineIndex) => {
    const listMatch = line.match(/^[-*]\s+(.+)$/);
    if (listMatch) {
      return (
        <li key={lineIndex} className="ml-4 list-disc">
          {parseInlineMarkdown(listMatch[1], projectId, onCardClick, options)}
        </li>
      );
    }

    return (
      <span key={lineIndex}>
        {parseInlineMarkdown(line, projectId, onCardClick, options)}
        {lineIndex < lines.length - 1 && <br />}
      </span>
    );
  });

  const hasListItems = lines.some((line) => /^[-*]\s+/.test(line));

  if (hasListItems) {
    return <ul className="list-inside">{parsedLines}</ul>;
  }

  return <>{parsedLines}</>;
}

export function parseInlineMarkdown(
  text: string,
  projectId: string,
  onCardClick?: (cardNumber: number) => void,
  options?: MarkdownParseOptions,
): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let remaining = text;
  let key = 0;

  while (remaining.length > 0) {
    const cardMatch = remaining.match(/^#video(\d+)/i);
    if (cardMatch) {
      const cardNumber = parseInt(cardMatch[1], 10);
      parts.push(
        <CardReference
          key={key++}
          cardNumber={cardNumber}
          projectId={projectId}
          onCardClick={onCardClick}
        />,
      );
      remaining = remaining.slice(cardMatch[0].length);
      continue;
    }

    if (remaining.startsWith("@")) {
      const resolved = options?.resolveMentionSpan?.(remaining) ?? null;
      const fallback = remaining.match(/^@([^\s@]+)/);
      const span =
        resolved ??
        (fallback
          ? { consumed: fallback[0].length, label: fallback[1] }
          : null);
      if (span) {
        const mentionText = span.label;
        const rendered =
          options?.renderMention?.(mentionText) ??
          (
            <MentionChip key={key++} label={mentionText} />
          );
        parts.push(rendered);
        remaining = remaining.slice(span.consumed);
        continue;
      }
      parts.push("@");
      remaining = remaining.slice(1);
      continue;
    }

    const boldMatch = remaining.match(/^\*\*(.+?)\*\*/);
    if (boldMatch) {
      parts.push(
        <strong key={key++} className="font-semibold">
          {boldMatch[1]}
        </strong>,
      );
      remaining = remaining.slice(boldMatch[0].length);
      continue;
    }

    const italicMatch = remaining.match(/^\*(.+?)\*/);
    if (italicMatch) {
      parts.push(
        <em key={key++} className="italic">
          {italicMatch[1]}
        </em>,
      );
      remaining = remaining.slice(italicMatch[0].length);
      continue;
    }

    const codeMatch = remaining.match(/^`(.+?)`/);
    if (codeMatch) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 bg-muted rounded text-sm font-mono"
        >
          {codeMatch[1]}
        </code>,
      );
      remaining = remaining.slice(codeMatch[0].length);
      continue;
    }

    // URL detection - match http(s)://, www., and bare domains (e.g. kloudboard.com)
    const urlMatch = remaining.match(
      /^(https?:\/\/[^\s<>)\]]+|www\.[^\s<>)\]]+|[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.(?:com|org|net|io|ai|dev|co|app|xyz|me|info|biz|tv|gg|so|sh|to|fm|cc|ly|link|page|site|tech|design|agency|studio|cloud|wiki|edu|gov)(?:\/[^\s<>)\]]*)?)/i,
    );
    if (urlMatch) {
      let url = urlMatch[1];
      // Strip trailing punctuation that's likely sentence-ending, not part of the URL
      url = url.replace(/[.,;:!?]+$/, '');
      const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
      parts.push(
        <a
          key={key++}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-600 hover:underline break-all"
        >
          {url}
        </a>,
      );
      remaining = remaining.slice(url.length);
      continue;
    }

    const nextSpecial = remaining.search(/[\*`@#]|https?:\/\/|www\.|[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.(?:com|org|net|io|ai|dev|co|app|xyz|me|info|biz|tv|gg|so|sh|to|fm|cc|ly|link|page|site|tech|design|agency|studio|cloud|wiki|edu|gov)/);
    if (nextSpecial === -1) {
      parts.push(remaining);
      break;
    } else if (nextSpecial === 0) {
      parts.push(remaining[0]);
      remaining = remaining.slice(1);
    } else {
      parts.push(remaining.slice(0, nextSpecial));
      remaining = remaining.slice(nextSpecial);
    }
  }

  return <>{parts}</>;
}
