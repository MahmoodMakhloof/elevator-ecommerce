"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fcCopy } from "@/lib/fault-codes/copy";
import { TOPICS, filterCodes, readShape, toggleBar, topicLabel, type FaultShape } from "@/lib/fault-codes/reader";
import type { FcLang } from "@/lib/fault-codes/seo";
import { cn } from "@/lib/utils";
import { SegmentDisplay, SegmentTile } from "./SegmentDisplay";

/**
 * Reading a code off the card in front of you: press the bars that are lit and the meaning appears
 * beside them, or find the code by its number, its meaning or its shape in the list below.
 */
export function FaultReader({
  lang,
  board,
  base,
  codes,
  note: about,
  initialQuery = "",
}: {
  lang: FcLang;
  /** The card these codes belong to; the same shape is another fault on another card. */
  board: string;
  /** Its path: `/fault-codes/kas/control-card`. */
  base: string;
  codes: FaultShape[];
  /** What these codes cover, under the display. */
  note?: string;
  initialQuery?: string;
}) {
  const t = fcCopy(lang);
  const en = lang === "en";
  const [lit, setLit] = useState("");
  const [movingSlug, setMovingSlug] = useState<string | null>(null);
  const [q, setQ] = useState(initialQuery);
  const [topic, setTopic] = useState<string | null>(null);
  const listRef = useRef<HTMLElement>(null);
  // Opened from a search on a phone, where the list is below the display: its result comes first.
  useEffect(() => {
    if (initialQuery && window.matchMedia("(max-width: 1023px)").matches) listRef.current?.scrollIntoView({ block: "start" });
  }, [initialQuery]);

  const href = (c: FaultShape) => `${base}/${c.codeSlug}${en ? "?lang=en" : ""}`;
  const meaning = (c: FaultShape) => (en && c.meaningEn ? c.meaningEn : c.meaningAr);
  const other = (c: FaultShape) => (en ? c.meaningAr : c.meaningEn);
  const note = (c: FaultShape) => (en ? c.displayNoteEn || c.displayNoteAr : c.displayNoteAr);
  const Go = en ? ArrowRight : ArrowLeft;

  const shaped = codes.some((c) => c.segments);
  const moving = codes.filter((c) => !c.segments && note(c));
  const reading = readShape(codes, lit);
  const found = codes.find((c) => c.codeSlug === movingSlug) ?? reading.exact;
  const press = (next: string) => {
    setLit(next);
    setMovingSlug(null);
  };
  const others = reading.near.length ? reading.near : reading.more.slice(0, 6);
  const list = filterCodes(codes, { q, topic, board });
  const topics = TOPICS.filter((x) => codes.some((c) => c.topic === x.id));

  return (
    <div className={cn("space-y-8", shaped && "lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-8 lg:space-y-0")}>
      {shaped ? (
        <div className="space-y-3 lg:sticky lg:top-24">
          <section aria-labelledby="fault-reader" className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="bg-ink p-5 text-ink-foreground">
              <p className="text-sm font-semibold text-on-ink-muted">{board}</p>
              <h2 id="fault-reader" className="text-xl font-bold">
                {t.readerTitle}
              </h2>
              <p className="mt-1 text-[15px] text-on-ink-muted">{t.readerHint}</p>
              {/* Aligned to the top: the bars must not move under the finger when the meaning takes more lines. */}
              <div className="mt-2 flex min-h-60 items-start gap-3">
                <SegmentDisplay
                  lit={lit}
                  flashing={!!movingSlug}
                  onToggle={(b) => press(toggleBar(movingSlug ? "" : lit, b))}
                  label={t.display}
                  barName={(b) => t.bar(b[lang])}
                  // Its touch areas reach past the bars: pulled back so the first bar lines up with the title.
                  className="-ms-3 h-60 w-auto"
                />
                <div aria-live="polite" className="min-w-0 flex-1 pt-3">
                  {found ? (
                    <div key={found.codeSlug} className="animate-fade-up">
                      <p className="text-sm text-on-ink-muted">
                        {t.code}
                        {found.topic ? ` · ${topicLabel(found.topic, lang)}` : ""}
                      </p>
                      <p dir="ltr" className={cn("text-5xl font-bold tabular-nums", !en && "text-end")}>
                        {found.code}
                      </p>
                      <p className="mt-1 text-lg font-bold leading-relaxed">{meaning(found)}</p>
                      {other(found) ? (
                        <p dir={en ? "rtl" : "ltr"} className={cn("mt-1 text-sm text-on-ink-muted", !en && "text-end")}>
                          {other(found)}
                        </p>
                      ) : null}
                      <Button asChild size="lg" className="mt-4 w-full max-w-56 px-3">
                        <Link href={href(found)}>
                          {t.openCode}
                          <Go className="size-4" />
                        </Link>
                      </Button>
                    </div>
                  ) : (
                    <p className="text-base leading-relaxed text-on-ink-muted">{lit ? (reading.more.length ? t.keepPressing : t.noShape) : t.readerIdle}</p>
                  )}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {moving.map((c) => (
                  <button
                    key={c.codeSlug}
                    type="button"
                    aria-pressed={movingSlug === c.codeSlug}
                    onClick={() => {
                      setLit("");
                      setMovingSlug(movingSlug === c.codeSlug ? null : c.codeSlug);
                    }}
                    className={cn(
                      "focus-ring min-h-11 rounded-md border px-4 text-sm font-semibold",
                      movingSlug === c.codeSlug ? "border-signal bg-signal text-signal-foreground" : "border-on-ink-line hover:bg-ink-2",
                    )}
                  >
                    {note(c)}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={!lit && !movingSlug}
                  onClick={() => press("")}
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold text-on-ink-muted hover:bg-ink-2 disabled:invisible"
                >
                  <X className="size-4" />
                  {t.clearShape}
                </button>
              </div>
            </div>
            {others.length ? (
              <div className="p-5">
                <h3 className="text-sm font-semibold text-muted-foreground">{reading.near.length ? t.nearShapes : t.sameBars}</h3>
                <ul className="mt-3 flex gap-3 overflow-x-auto pb-1">
                  {others.map((c) => (
                    <li key={c.codeSlug} className="shrink-0">
                      <button type="button" onClick={() => press(c.segments ?? "")} className="focus-ring flex w-24 flex-col items-center gap-2 rounded-lg p-1 text-center hover:bg-surface">
                        <SegmentTile lit={c.segments ?? ""} label={t.shapeOf(c.code)} />
                        <span className="text-sm font-bold tabular-nums">{c.code}</span>
                        <span className="line-clamp-2 text-xs text-muted-foreground">{meaning(c)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
          {about ? <p className="text-sm leading-relaxed text-muted-foreground">{about}</p> : null}
        </div>
      ) : null}

      <section ref={listRef} aria-labelledby="fault-list" className="scroll-mt-20">
        <h2 id="fault-list" className="text-xl font-bold">
          {t.allCodes(codes.length)}
        </h2>
        <label className="relative mt-3 block">
          <span className="sr-only">{t.filterPlaceholder}</span>
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={60}
            placeholder={t.filterPlaceholder}
            className="focus-ring block h-12 w-full rounded-md border border-border-strong bg-card pe-3 ps-11 text-base"
          />
        </label>
        {topics.length > 1 ? (
          <div role="group" aria-label={t.topics} className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {[{ id: null as string | null, label: t.allTopics }, ...topics.map((x) => ({ id: x.id as string | null, label: x[lang] }))].map((x) => (
              <button
                key={x.id ?? "all"}
                type="button"
                aria-pressed={topic === x.id}
                onClick={() => setTopic(x.id)}
                className={cn(
                  "focus-ring min-h-11 shrink-0 rounded-md border px-4 text-sm font-semibold",
                  topic === x.id ? "border-ink bg-ink text-ink-foreground" : "border-border bg-card hover:bg-surface",
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
        ) : null}
        {list.length ? (
          <ul className={cn("mt-4 grid gap-3 sm:grid-cols-2", !shaped && "lg:grid-cols-3")}>
            {list.map((c) => (
              <li key={c.codeSlug}>
                <Link href={href(c)} className="focus-ring flex h-full items-center gap-4 rounded-lg border border-border bg-card p-3 hover:border-action/50">
                  {shaped && (c.segments || note(c)) ? <SegmentTile lit={c.segments ?? ""} flashing={!c.segments} label={c.segments ? t.shapeOf(c.code) : (note(c) ?? "")} /> : null}
                  <span className="min-w-0">
                    <span className="block text-lg font-bold tabular-nums">{c.code}</span>
                    <span className="block text-[15px] leading-relaxed">{meaning(c)}</span>
                    {!c.segments && note(c) ? <span className="block text-[13px] text-muted-foreground">{note(c)}</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-lg border border-dashed border-border-strong bg-surface p-6 text-[15px] text-muted-foreground">{t.noneHere}</p>
        )}
      </section>
    </div>
  );
}
