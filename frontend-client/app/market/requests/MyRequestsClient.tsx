"use client";

/**
 * «طلباتي» → price requests (the open market). v2 rows: photo (or a camera
 * glyph on the sunken surface), title + status, meta, then offers — «عرضان
 * جديدان» and the lowest price on one vertical line — or «في انتظار العروض».
 * States: skeleton, empty (with the one action), error (retry), offline.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { Camera, ChevronLeft, ChevronRight, ClipboardList, Plus } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { PartRequestStatus, PartRequestSummary } from "@/lib/market/types";
import { apiError, useMarket } from "@/components/market/shared";
import { OrdersSwitch } from "@/components/layout/OrdersSwitch";
import { Img } from "@/components/v2/Img";
import { Price } from "@/components/v2/Price";
import { StatusBadge as V2Badge } from "@/components/v2/StatusBadge";
import { ErrorState, OfflineBanner, SignInState, StateView, useOnReconnect } from "@/components/v2/StateView";
import { useV2 } from "@/lib/i18n/v2";
import { useV11 } from "@/lib/i18n/v11";
import { groupByBatch } from "@/lib/quotes/cart-mode";

/** Kept for other screens that import it: the request status as a v2 badge. */
export function StatusBadge({ status }: { status: PartRequestStatus }) {
  const c = useV2();
  return <V2Badge tone={status === "OPEN" ? "success" : "neutral"}>{c.market.status[status]}</V2Badge>;
}

export function MyRequestsClient() {
  const { place, ago } = useMarket();
  const c = useV2();
  const v11 = useV11();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [items, setItems] = useState<PartRequestSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const Chevron = c.ar ? ChevronLeft : ChevronRight;

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/market/requests");
  }, [sessionState, router]);

  const load = useCallback(() => {
    setError(null);
    apiClient
      .getMyPartRequests()
      .then((r) => setItems(r.items))
      .catch((err) => setError(apiError(err, c.home.loadError)));
  }, [c.home.loadError]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);
  useOnReconnect(load);

  if (sessionState === "anonymous") return <SignInState redirect="/market/requests" />;

  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10">
      <OrdersSwitch active="requests" />
      <div className="flex items-center justify-between gap-3">
        <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{c.market.listTitle}</h1>
        <Link
          href="/market"
          className={cn(
            "focus-ring press flex h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold",
            // One filled primary per screen: the empty state's own CTA takes it when there is nothing yet.
            items?.length === 0
              ? "border-[1.5px] border-action text-action-text"
              : "bg-action text-action-foreground hover:bg-action-hover",
          )}
        >
          <Plus aria-hidden className="size-5" strokeWidth={1.75} />
          {c.market.newRequest}
        </Link>
      </div>
      <OfflineBanner />

      {error && !items ? <ErrorState message={error} onRetry={load} /> : null}
      {!items && !error ? (
        <div aria-busy className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[96px] rounded-lg" />
          ))}
        </div>
      ) : null}
      {items?.length === 0 ? (
        <StateView
          icon={<ClipboardList strokeWidth={1.75} />}
          title={c.market.emptyTitle}
          body={c.market.emptyBody}
          action={
            <Link href="/market" className="focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
              {c.market.emptyCta}
            </Link>
          }
        />
      ) : null}

      {items?.length ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {/* v11: requests sent together (one batchId) show as one row → the batch page. */}
          {groupByBatch<PartRequestSummary>(items).map((g, i) => {
            if (g.kind === "single") {
              const r = g.row;
              return (
                <li key={r.id} className="v2-rise" style={{ ["--i" as string]: i }}>
                  <Link href={`/market/requests/${r.id}`} className="focus-ring press flex items-center gap-4 rounded-lg bg-card p-4 shadow-1">
                    {r.images?.[0] ? (
                      <Img src={r.images[0]} frameClassName="size-16 shrink-0 rounded-sm" />
                    ) : (
                      <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-sm bg-divider text-muted-foreground">
                        <Camera className="size-6" strokeWidth={1.5} />
                      </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="truncate text-[15px] font-semibold">{r.title}</span>
                        <StatusBadge status={r.status} />
                      </span>
                      <span className="truncate text-[13px] text-muted-foreground tabular">
                        {[r.reference, place(r), ago(r.createdAt), (r.lineCount ?? 1) > 1 ? c.market.items(r.lineCount ?? 1) : null].filter(Boolean).join(" · ")}
                      </span>
                      <span className="flex items-center justify-between gap-2 text-[13px]">
                        {r.offersCount > 0 ? (
                          <>
                            <span className="font-semibold text-action-text tabular">{c.market.offersCount(r.offersCount)}</span>
                            {r.bestPrice != null ? (
                              <span className="flex items-baseline gap-1 text-muted-foreground">
                                {c.home.lowestOffer}{" "}
                                <Price amount={r.bestPrice} currency={r.country.currency} decimals={r.country.currencyDecimals} size="sm" className="text-foreground" />
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-muted-foreground">{c.home.waiting}</span>
                        )}
                      </span>
                    </span>
                    <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                  </Link>
                </li>
              );
            }
            const first = g.rows[0];
            const size = Math.max(g.rows.length, first.batchSize ?? 0);
            const offers = g.rows.reduce((n, x) => n + (x.offersCount || 0), 0);
            const open = g.rows.some((x) => x.status === "OPEN");
            return (
              <li key={g.batchId} className="v2-rise" style={{ ["--i" as string]: i }}>
                <Link
                  href={`/market/batches/${encodeURIComponent(g.batchId)}`}
                  data-batch-row={g.batchId}
                  className="focus-ring press flex items-center gap-4 rounded-lg bg-card p-4 shadow-1"
                >
                  {first.images?.[0] ? (
                    <Img src={first.images[0]} frameClassName="size-16 shrink-0 rounded-sm" />
                  ) : (
                    <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-sm bg-divider text-muted-foreground">
                      <Camera className="size-6" strokeWidth={1.5} />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="truncate text-[15px] font-semibold">{v11.list.batchTitle(size)}</span>
                      <StatusBadge status={open ? "OPEN" : first.status} />
                    </span>
                    <span className="truncate text-[13px] text-foreground">{g.rows.map((x) => x.title).join("، ")}</span>
                    <span className="truncate text-[13px] text-muted-foreground tabular">
                      {[first.reference, place(first), ago(first.createdAt)].filter(Boolean).join(" · ")}
                    </span>
                    <span className="flex items-center justify-between gap-2 text-[13px]">
                      {offers > 0 ? (
                        <span className="font-semibold text-action-text tabular">{c.market.offersCount(offers)}</span>
                      ) : (
                        <span className="text-muted-foreground">{c.home.waiting}</span>
                      )}
                    </span>
                  </span>
                  <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
