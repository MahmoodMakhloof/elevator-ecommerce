"use client";

/**
 * What the customer asked for in the order they need it, as in the app's
 * «طلباتي» (mobile/apps/customer/src/features/orders):
 *   ReplyRequests   something waits for them: photo, full name, the offers (or
 *                   the transfer, the contract), and the button that answers.
 *                   Only the first button is filled.
 *   RequestRows     everything else: one white card of rows, name first and
 *                   where it stands under it.
 * Price requests come from here (useRequestEntries; those sent together, one
 * batchId, are one entry that opens the batch page); every other kind, and the
 * merged list, from ./useMyActivity.
 */
import Link from "next/link";
import { Boxes, Camera, ChevronLeft, ChevronRight, Clock, FileSignature, Gavel, Layers, ShoppingBag, Wrench, type LucideIcon } from "lucide-react";
import { useMarket } from "@/components/market/shared";
import { Img } from "@/components/v2/Img";
import { InlineMoney } from "@/components/v2/InlineMoney";
import { useV2 } from "@/lib/i18n/v2";
import { useV11 } from "@/lib/i18n/v11";
import type { PartRequestSummary } from "@/lib/market/types";
import { latest, type ActivityKind } from "@/lib/home/activity";
import { groupByBatch } from "@/lib/quotes/cart-mode";
import { cn } from "@/lib/utils";

export interface RequestEntry {
  key: string;
  kind: ActivityKind;
  /** ISO time of its latest change: the merged list is newest first. */
  at: string;
  href: string;
  title: string;
  photo: string | null;
  /** Set for requests sent together. */
  batchId: string | null;
  group: "reply" | "running" | "done";
  /** Offers to compare; 0 when something else waits (`ask`). */
  offers: number;
  best: { amount: number | string; currency: string; decimals?: number } | null;
  /** What waits when it is not offers on a price request: its words, what follows the amount, and its button. */
  ask?: { title: string; after?: string; action: string; short: string };
  /** «عرض سعر · القاهرة · منذ 57 دقيقة». */
  meta: string;
  /** «في انتظار العروض», «مغلق · منذ 4 أيام». */
  status: string;
}

/** One loaded list as entries, newest first (the order of the API). */
export function useRequestEntries(items: PartRequestSummary[]): RequestEntry[] {
  const { ago } = useMarket();
  const c = useV2();
  const v11 = useV11();
  return groupByBatch<PartRequestSummary>(items).map((g) => {
    const rows = g.kind === "batch" ? g.rows : [g.row];
    const first = rows[0];
    const open = rows.filter((r) => r.status === "OPEN");
    const offers = open.reduce((n, r) => n + (r.offersCount || 0), 0);
    const group = offers ? "reply" : open.length ? "running" : "done";
    const size = Math.max(rows.length, first.batchSize ?? 0);
    const when = ago(first.createdAt);
    return {
      key: g.kind === "batch" ? g.batchId : first.id,
      kind: "request",
      at: latest(...rows.flatMap((r) => [r.createdAt, r.extendedAt])),
      href: g.kind === "batch" ? `/market/batches/${encodeURIComponent(g.batchId)}` : `/market/requests/${first.id}`,
      title: g.kind === "batch" ? v11.list.batchTitle(size) : first.title,
      photo: rows.find((r) => r.images?.[0])?.images?.[0] ?? null,
      batchId: g.kind === "batch" ? g.batchId : null,
      group,
      offers,
      best:
        g.kind === "single" && first.bestPrice != null
          ? { amount: first.bestPrice, currency: first.country.currency, decimals: first.country.currencyDecimals }
          : null,
      meta: [
        g.kind === "batch" ? rows.map((r) => r.title).join(c.ar ? "، " : ", ") : first.city,
        when,
        g.kind === "single" && (first.lineCount ?? 1) > 1 ? c.market.items(first.lineCount ?? 1) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      status: [group === "done" ? c.market.status[first.status] : c.home.waiting, when].join(" · "),
    } satisfies RequestEntry;
  });
}

export const KIND_ICON: Record<Exclude<ActivityKind, "request">, LucideIcon> = {
  order: ShoppingBag,
  job: Wrench,
  tender: Gavel,
  cabin: Boxes,
  contract: FileSignature,
};

function Photo({ entry, className }: { entry: RequestEntry; className: string }) {
  if (entry.photo) return <Img src={entry.photo} frameClassName={cn("shrink-0 rounded-sm border", className)} />;
  const Icon = entry.kind !== "request" ? KIND_ICON[entry.kind] : entry.batchId ? Layers : entry.group === "running" ? Clock : Camera;
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-sm bg-action-soft text-action-text", className)}>
      <Icon className="size-6" strokeWidth={1.75} />
    </span>
  );
}

export function ReplyRequests({ entries, className }: { entries: RequestEntry[]; className?: string }) {
  const c = useV2();
  return (
    <ul className={cn("m-0 flex list-none flex-col gap-3 p-0", className)}>
      {entries.map((e, i) => (
        <li key={e.key} className="v2-rise" style={{ ["--i" as string]: i }}>
          <Link
            href={e.href}
            data-batch-row={e.batchId ?? undefined}
            className="group/req focus-ring flex h-full flex-col gap-3 rounded-lg bg-card p-4 shadow-1 sm:flex-row sm:items-center"
          >
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <Photo entry={e} className="size-14" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 text-base font-bold leading-[1.6]">{e.title}</span>
                <span className="line-clamp-1 text-[13px] leading-[1.7] text-muted-foreground tabular">{e.meta}</span>
              </span>
            </span>
            <span className="flex shrink-0 items-center justify-between gap-4">
              <span className="flex flex-col text-[13px] leading-[1.7] text-muted-foreground tabular">
                <span className="text-sm font-bold text-foreground">{e.ask ? e.ask.title : c.market.offersCount(e.offers)}</span>
                {e.best ? (
                  <span>
                    {e.ask ? null : e.offers > 1 ? `${c.market.fromPrice} ` : `${c.market.atPrice} `}
                    <InlineMoney {...e.best} className="text-sm" />
                    {e.ask?.after ? ` ${e.ask.after}` : null}
                  </span>
                ) : null}
              </span>
              <span
                className={cn(
                  "press flex h-11 min-w-[124px] items-center justify-center rounded-md px-4 text-[15px] font-semibold transition-colors",
                  i === 0
                    ? "bg-action text-action-foreground group-hover/req:bg-action-hover"
                    : "border-[1.5px] border-border-strong! text-foreground group-hover/req:bg-muted",
                )}
              >
                {e.ask ? e.ask.action : e.offers > 1 ? c.home.compare : c.market.reviewOffer}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RequestRows({ entries }: { entries: RequestEntry[] }) {
  const c = useV2();
  const Chevron = c.ar ? ChevronLeft : ChevronRight;
  return (
    <ul className="m-0 list-none rounded-lg bg-card p-0 shadow-1">
      {entries.map((e, i) => (
        <li key={e.key} className={cn(i > 0 && "border-t border-divider!")}>
          <Link
            href={e.href}
            data-batch-row={e.batchId ?? undefined}
            className="focus-ring flex min-h-[68px] items-center gap-3 rounded-lg px-4 py-3 transition-colors hover:bg-muted"
          >
            <Photo entry={e} className="size-11" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="line-clamp-2 text-[15px] font-bold leading-[1.6]">{e.title}</span>
              <span className="line-clamp-1 text-[13px] leading-[1.7] text-muted-foreground tabular">{e.status}</span>
            </span>
            <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
