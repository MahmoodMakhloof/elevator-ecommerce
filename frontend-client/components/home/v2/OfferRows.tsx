"use client";

/**
 * «3 عروض جديدة» on the technician's and the company's home (the app's
 * HomeOffers): what waits for my answer, as one white card of rows (photo,
 * name, how many offers and from what price) with a button each; only the
 * first is filled. Mostly my price requests, and whatever else I asked for
 * (entryOfActivity: another technician's or company's offers, a transfer, a
 * contract). A company's request with several items adds how many of them are
 * priced. The section title is offersTitle(): what arrived in the last 24 h,
 * else «يحتاج ردك».
 */
import Link from "next/link";
import { Layers, Tag } from "lucide-react";
import { KIND_ICON, type RequestEntry } from "@/components/market/RequestList";
import { Img } from "@/components/v2/Img";
import { InlineMoney } from "@/components/v2/InlineMoney";
import type { CompanyHome, WaitingRequest } from "@/lib/home/types";
import { useV2, type V2Copy } from "@/lib/i18n/v2";
import type { PartRequestSummary } from "@/lib/market/types";
import { cn } from "@/lib/utils";

export interface OfferEntry {
  id: string;
  href: string;
  title: string;
  photo: string | null;
  offers: number;
  /** Of them, received in the last 24 h. */
  fresh: number;
  best: { amount: number | string; currency: string; decimals?: number } | null;
  lines?: { priced: number; total: number; percent: number };
  /** Another kind than a price request (the words of «طلباتي»). */
  other?: Pick<RequestEntry, "ask"> & { kind: Exclude<RequestEntry["kind"], "request"> };
}

const requestHref = (id: string) => `/market/requests/${id}`;

/** Everything else I asked for that waits for me. */
export const entriesOfActivity = (entries: RequestEntry[]): OfferEntry[] =>
  entries.flatMap((e) =>
    e.kind !== "request" && e.group === "reply"
      ? [{ id: e.key, href: e.href, title: e.title, photo: e.photo, offers: e.offers, fresh: 0, best: e.best, other: { kind: e.kind, ask: e.ask } }]
      : [],
  );

export const entryOfWaiting = (r: WaitingRequest): OfferEntry => ({
  id: r.id,
  href: requestHref(r.id),
  title: r.title,
  photo: r.image,
  offers: r.offersCount,
  fresh: r.newOffersCount,
  best: r.bestPrice == null ? null : { amount: r.bestPrice, currency: r.currency },
});

export const entryOfRequest = (r: PartRequestSummary): OfferEntry => ({
  id: r.id,
  href: requestHref(r.id),
  title: r.title,
  photo: r.images?.[0] ?? null,
  offers: r.offersCount,
  fresh: 0,
  best: r.bestPrice == null ? null : { amount: r.bestPrice, currency: r.country.currency, decimals: r.country.currencyDecimals },
});

export const entryOfProject = (p: CompanyHome["projectRequests"][number]): OfferEntry => {
  // The best offer's own coverage when the API sends it.
  const priced = p.bestCoverage ?? { pricedLines: p.pricedLines, lineCount: p.lineCount };
  return {
    id: p.id,
    href: requestHref(p.id),
    title: p.title,
    photo: null,
    offers: p.offersCount,
    fresh: p.newOffersCount,
    best: p.bestTotal == null ? null : { amount: p.bestTotal, currency: p.bestTotalCurrency || p.currency },
    lines: { priced: priced.pricedLines, total: priced.lineCount, percent: Math.max(0, Math.min(100, p.progressPct)) },
  };
};

export function offersTitle(c: V2Copy, entries: OfferEntry[]): string {
  const fresh = entries.reduce((n, e) => n + e.fresh, 0);
  return fresh ? c.home.newOffers(fresh) : c.home.needsReply;
}

export function OfferRows({ entries, max = 3 }: { entries: OfferEntry[]; max?: number }) {
  const c = useV2();
  return (
    <ul className="m-0 list-none rounded-lg bg-card p-0 shadow-1">
      {entries.slice(0, max).map((e, i) => {
        const ask = e.other?.ask;
        const kind = e.other ? c.activity.kind[e.other.kind] : null;
        // «عرض عقد صيانة» already names its kind.
        const count = ask ? (ask.title.includes(kind!) ? ask.title : `${kind} · ${ask.title}`) : e.fresh ? c.home.newOffers(e.fresh) : c.market.offersCount(e.offers);
        const many = e.offers > 1;
        const Icon = e.other ? KIND_ICON[e.other.kind] : e.lines ? Layers : Tag;
        return (
          <li key={e.id} className={cn(i > 0 && "border-t border-divider!")}>
            <Link href={e.href} className="group/row focus-ring flex min-h-[72px] items-center gap-3 rounded-lg px-4 py-3">
              {e.photo ? (
                <Img src={e.photo} frameClassName="size-12 shrink-0 rounded-sm border" />
              ) : (
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-sm bg-action-soft text-action-text">
                  <Icon className="size-[22px]" strokeWidth={1.75} />
                </span>
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 text-[15px] font-bold leading-[1.6]">{e.title}</span>
                <span className="text-[13px] leading-[1.6] text-muted-foreground tabular">
                  {e.best ? (
                    <>
                      {many && !ask ? c.home.offersFrom(count) : `${count}:`} <InlineMoney {...e.best} />
                      {ask?.after ? ` ${ask.after}` : null}
                    </>
                  ) : (
                    count
                  )}
                </span>
                {e.lines ? (
                  <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground tabular">
                    <span aria-hidden className="h-1 w-[72px] shrink-0 overflow-hidden rounded-full bg-divider">
                      <span className="block h-full rounded-full bg-action" style={{ width: `${e.lines.percent}%` }} />
                    </span>
                    {c.home.pricedLines(e.lines.priced, e.lines.total)}
                  </span>
                ) : null}
              </span>
              <span
                aria-hidden
                className={cn(
                  "press flex h-11 min-w-16 shrink-0 items-center justify-center rounded-md px-3 text-sm font-semibold transition-colors",
                  i === 0
                    ? "bg-action text-action-foreground group-hover/row:bg-action-hover"
                    : "border-[1.5px] border-border-strong! text-foreground group-hover/row:bg-muted",
                )}
              >
                {ask ? ask.short : many ? c.home.compareShort : c.home.reviewShort}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
