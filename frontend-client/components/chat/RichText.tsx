"use client";

import { groupBlocks, parseRichText, type RichSpan } from "@/lib/chat/rich-text";

/** Bold, line breaks and bullet lists from an assistant reply — rendered as text nodes only (no HTML). */
export function RichText({ text }: { text: string }) {
  const blocks = groupBlocks(parseRichText(text));
  const spans = (list: RichSpan[]) =>
    list.map((s, i) => (s.bold ? <strong key={i} className="font-semibold">{s.text}</strong> : <span key={i}>{s.text}</span>));
  return (
    <div className="space-y-1.5 whitespace-pre-line">
      {blocks.map((b, i) =>
        b.kind === "ul" ? (
          <ul key={i} className="list-disc space-y-0.5 ps-4">
            {b.items.map((item, j) => (
              <li key={j}>{spans(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{spans(b.spans)}</p>
        ),
      )}
    </div>
  );
}
