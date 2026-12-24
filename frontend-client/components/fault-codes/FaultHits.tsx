"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Cpu } from "lucide-react";
import type { FaultSearchHit } from "@/lib/fault-codes/api";
import { fcCopy } from "@/lib/fault-codes/copy";
import { boardLabel, looksLikeCode } from "@/lib/fault-codes/reader";
import { SegmentTile } from "./SegmentDisplay";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";
const MAX = 3;

/**
 * Fault codes inside the parts search (the app's FaultHits): «كود 16» in the one search field gives the code's
 * meaning above the products. Only for text that looks like a code, or when no product matches, so a search
 * for a part stays a list of parts.
 */
export function FaultHits({ q, noProducts, lang }: { q: string; noProducts: boolean; lang: "ar" | "en" }) {
  const term = q.trim().slice(0, 60);
  const on = looksLikeCode(term) || (noProducts && term.length > 1);
  const [found, setFound] = useState<{ term: string; hits: FaultSearchHit[] }>({ term: "", hits: [] });
  useEffect(() => {
    if (!on) return;
    const ac = new AbortController();
    const id = setTimeout(() => {
      fetch(`${API_URL}/public/fault-codes/search?q=${encodeURIComponent(term)}`, { signal: ac.signal })
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((r: { results?: FaultSearchHit[] }) => setFound({ term, hits: r.results ?? [] }))
        .catch(() => undefined);
    }, 300);
    return () => {
      clearTimeout(id);
      ac.abort();
    };
  }, [on, term]);

  const hits = on && found.term === term ? found.hits.slice(0, MAX) : [];
  if (!hits.length) return null;
  const t = fcCopy(lang);
  const en = lang === "en";
  const Go = en ? ChevronRight : ChevronLeft;
  const suffix = en ? "?lang=en" : "";
  return (
    <section aria-labelledby="fault-hits" className="mb-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="fault-hits" className="text-lg font-bold">
          {t.library}
        </h2>
        <Link href={`/fault-codes?q=${encodeURIComponent(term)}${en ? "&lang=en" : ""}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-action-text hover:underline">
          {t.allTopics}
        </Link>
      </div>
      <ul className="divide-y divide-divider rounded-lg border border-border bg-card">
        {hits.map((h) => {
          const note = en ? h.displayNoteEn || h.displayNoteAr : h.displayNoteAr;
          return (
            <li key={h.path}>
              <Link href={`${h.path}${suffix}`} className="focus-ring flex items-center gap-3 p-3 hover:bg-surface">
                {h.segments || note ? (
                  <SegmentTile lit={h.segments ?? ""} flashing={!h.segments} label={h.segments ? t.shapeOf(h.code) : (note ?? "")} />
                ) : (
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-md bg-action-soft text-action-text">
                    <Cpu className="size-5" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{en && h.meaningEn ? h.meaningEn : h.meaningAr}</span>
                  <span className="block text-sm text-muted-foreground">
                    {h.code} · {boardLabel(h, lang)}
                  </span>
                </span>
                <Go className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
