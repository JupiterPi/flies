import { useMemo } from "react";

// todo AI-generated in "feat(Schmierzettel): clickable hyperlinks in note content"

type TextSegment =
  | { type: "text"; value: string }
  | { type: "link"; value: string; href: string };

const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;

/**
 * Splits text into plain text and link segments, detecting raw URLs
 * (`http://`, `https://`, and `www.`). Trailing punctuation and unmatched
 * closing brackets are left out of the link.
 */
export function splitTextByLinks(text: string): TextSegment[] {
  const matches = [...text.matchAll(URL_PATTERN)];
  if (matches.length === 0) return [{ type: "text", value: text }];

  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of matches) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      segments.push({ type: "text", value: text.slice(lastIndex, index) });
    }

    const { url, trailing } = trimTrailingPunctuation(match[0]);
    if (url.length === 0) {
      segments.push({ type: "text", value: match[0] });
    } else {
      segments.push({
        type: "link",
        value: url,
        href: url.startsWith("www.") ? `https://${url}` : url,
      });
      if (trailing) segments.push({ type: "text", value: trailing });
    }

    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", value: text.slice(lastIndex) });
  }

  return segments;
}

function trimTrailingPunctuation(value: string): {
  url: string;
  trailing: string;
} {
  let url = value;
  let trailing = "";

  const strip = () => {
    trailing = url.slice(-1) + trailing;
    url = url.slice(0, -1);
  };

  while (url.length > 0) {
    const last = url.at(-1)!;

    if (/[.,!?;:]/.test(last)) {
      strip();
      continue;
    }

    const openingBracket = { ")": "(", "]": "[", "}": "{" }[last];
    if (openingBracket !== undefined) {
      const openingCount = url.split(openingBracket).length - 1;
      const closingCount = url.split(last).length - 1;
      if (closingCount > openingCount) {
        strip();
        continue;
      }
    }

    break;
  }

  return { url, trailing };
}

export function LinkifiedText({ text }: { text: string }) {
  const segments = useMemo(() => splitTextByLinks(text), [text]);
  return (
    <>
      {segments.map((segment, i) =>
        segment.type === "link" ? (
          <a
            key={i}
            href={segment.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground underline underline-offset-2 break-all hover:opacity-80"
            onClick={(e) => e.stopPropagation()}
          >
            {segment.value}
          </a>
        ) : (
          <span key={i}>{segment.value}</span>
        ),
      )}
    </>
  );
}
