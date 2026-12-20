"use client";

/**
 * «يثق بنا التجار والعملاء»: proof, each kind once and only from real data.
 *  - Numbers: verified traders and verified technicians/companies (the public
 *    listings, GET /public/traders and /providers/sitemap), products in the
 *    store and catalogue brands. A count that failed to load is not shown;
 *    the two verified counts show from MIN_VERIFIED up, never padded.
 *  - Client logos, large (owner request, 2026-12-06), in the endless strip
 *    (globals.css «Clients logo strip»: paused on hover, a wrapped static row
 *    with reduced motion).
 *  - The public rating and up to three recent reviews, once there are enough.
 * With none of these, the section is not rendered.
 */
import { Star } from "lucide-react";
import { useHomeCopy } from "@/lib/i18n/home";
import { clientName, hasPublicRating, type ReviewSummary, type ShowcaseClient } from "@/lib/trust/types";
import { cn } from "@/lib/utils";
import { Band, SectionHead } from "./parts";

export interface TrustStats {
  traders?: number;
  providers?: number;
  products?: number;
  brands?: number;
}

/** Below this, a verified count reads as weakness, not proof: leave it out. */
export const MIN_VERIFIED = 10;
/** The stat row shows only with at least this many real numbers (W-16): one or two cards read thin. */
export const MIN_STATS = 3;
const MIN_PER_TRACK = 14;
const fmt = (n: number) => n.toLocaleString("en-US");

export function trustNumbers(stats: TrustStats): Array<[keyof TrustStats, number]> {
  const out: Array<[keyof TrustStats, number]> = [];
  const ok = (v: number | undefined, min: number) => typeof v === "number" && Number.isFinite(v) && v >= min;
  if (ok(stats.traders, MIN_VERIFIED)) out.push(["traders", stats.traders!]);
  if (ok(stats.providers, MIN_VERIFIED)) out.push(["providers", stats.providers!]);
  if (ok(stats.products, 1)) out.push(["products", stats.products!]);
  if (ok(stats.brands, 1)) out.push(["brands", stats.brands!]);
  return out;
}

export function TrustSection({ stats, clients, reviews }: { stats: TrustStats; clients: ShowcaseClient[]; reviews?: ReviewSummary | null }) {
  const c = useHomeCopy();
  const all = trustNumbers(stats);
  const numbers = all.length >= MIN_STATS ? all : [];
  const rated = hasPublicRating(reviews);
  if (!numbers.length && !clients.length && !rated) return null;

  const repeat = clients.length ? Math.max(1, Math.ceil(MIN_PER_TRACK / clients.length)) : 0;
  const half = Array.from({ length: repeat }, () => clients).flat();
  const dateFmt = new Intl.DateTimeFormat(c.ar ? "ar-EG-u-nu-latn" : "en-GB", { month: "long", year: "numeric" });

  const logo = (cl: ShowcaseClient, i: number, hidden: boolean) => {
    const label = clientName(cl, c.locale);
    const img = (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={cl.logo} alt={hidden ? "" : label} loading="lazy" className="max-h-16 w-auto max-w-full object-contain sm:max-h-28" />
    );
    return (
      <li key={`${cl.id}-${i}`} aria-hidden={hidden || undefined} className="w-[24vw] max-w-[13rem] shrink-0 px-2 sm:px-4">
        {cl.website && !hidden ? (
          <a href={cl.website} target="_blank" rel="noopener noreferrer" title={label} className="flex h-20 items-center justify-center hover:opacity-80 sm:h-32">
            {img}
          </a>
        ) : (
          <div title={label} className="flex h-20 items-center justify-center sm:h-32">
            {img}
          </div>
        )}
      </li>
    );
  };

  return (
    <Band labelledBy="trust-title" className="bg-background">
      <SectionHead id="trust-title" title={c.trust.title} />

      {numbers.length ? (
        <dl
          aria-label={c.trust.statsLabel}
          // The cards share the row whatever the count, so one or two real
          // numbers read as a deliberate row, not a lone tile in a 4-column grid.
          className={cn(
            "m-0 grid gap-3 lg:gap-4",
            numbers.length === 1 ? "grid-cols-1 sm:max-w-sm" : numbers.length === 3 ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-2 lg:grid-cols-4",
            numbers.length === 2 && "lg:grid-cols-2",
          )}
        >
          {numbers.map(([k, v], i) => (
            <div key={k} data-reveal style={{ ["--i" as string]: i }} className={cn(
                "flex flex-col-reverse gap-1 rounded-lg bg-card p-5 shadow-1",
                numbers.length === 3 && i === 2 && "col-span-2 lg:col-span-1",
              )}>
              <dt className="text-[13px] leading-snug text-muted-foreground">{c.trust.stats[k]}</dt>
              <dd className="m-0 text-[28px] font-bold leading-tight lg:text-[32px]">
                <bdi dir="ltr" className="tabular-nums">
                  {fmt(v)}
                </bdi>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {clients.length ? (
        <div className="flex flex-col gap-4">
          <h3 className="m-0 text-lg font-bold">{c.trust.clients}</h3>
          <div
            className="clients-marquee group relative -mx-5 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)] lg:-mx-8"
            dir={c.ar ? "rtl" : "ltr"}
          >
            <ul className="clients-marquee-track m-0 flex w-max list-none p-0 py-2 group-hover:[animation-play-state:paused]">
              {half.map((cl, i) => logo(cl, i, i >= clients.length))}
              {half.map((cl, i) => logo(cl, i + half.length, true))}
            </ul>
          </div>
        </div>
      ) : null}

      {rated && reviews ? (
        <div className="flex flex-col gap-4">
          <p className="m-0 flex items-center gap-2 text-[15px]">
            <Star aria-hidden className="size-5 fill-signal text-signal" strokeWidth={1.75} />
            <bdi dir="ltr" className="text-[22px] font-bold tabular-nums">
              {reviews.average.toFixed(1)}
            </bdi>
            <span className="text-muted-foreground">{c.trust.rating(reviews.count)}</span>
          </p>
          {reviews.recent.length ? (
            <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-3 lg:gap-4">
              {reviews.recent.slice(0, 3).map((r, i) => (
                <li key={`${r.date}-${i}`} data-reveal style={{ ["--i" as string]: i }} className="flex flex-col gap-3 rounded-lg bg-card p-5 shadow-1">
                  <p className="m-0 flex-1 text-[15px] leading-[1.7]">{r.comment}</p>
                  <p className="m-0 text-[13px] text-muted-foreground">
                    <span className="font-semibold text-foreground">{r.name}</span>
                    {r.governorate ? `${c.ar ? "،" : ","} ${r.governorate}` : ""}
                    {" "}
                    <bdi className="tabular-nums">{dateFmt.format(new Date(r.date))}</bdi>
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Band>
  );
}
