"use client";

/**
 * One batch quote request (v11): GET /market/requests/batches/:batchId. Each
 * part is its own request with its own offers; this page lists them with
 * their status and offers, each row opening the request's offers page.
 * States: skeleton, not found, error (retry), offline, sign-in.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import { Camera, ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { RequestBatch } from "@/lib/market/types";
import { apiError, useMarket } from "@/components/market/shared";
import { CatalogChip } from "@/components/market/CatalogCard";
import { StatusBadge } from "@/app/market/requests/MyRequestsClient";
import { BackButton } from "@/components/v2/AppBar";
import { Img } from "@/components/v2/Img";
import { Price } from "@/components/v2/Price";
import { ErrorState, OfflineBanner, SignInState, StateView, useOnReconnect } from "@/components/v2/StateView";
import { useV2 } from "@/lib/i18n/v2";
import { useV11 } from "@/lib/i18n/v11";

export function BatchDetailClient() {
  const { batchId } = useParams<{ batchId: string }>();
  const { ago } = useMarket();
  const c = useV2();
  const v11 = useV11();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [batch, setBatch] = useState<RequestBatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const Chevron = c.ar ? ChevronLeft : ChevronRight;
  const here = `/market/batches/${encodeURIComponent(batchId)}`;

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=${encodeURIComponent(here)}`);
  }, [sessionState, router, here]);

  const load = useCallback(() => {
    setError(null);
    apiClient
      .getMyRequestBatch(batchId)
      .then((b) => {
        setBatch(b);
        setMissing(false);
      })
      .catch((err) => {
        if (axios.isAxiosError(err) && (err.response?.status === 404 || err.response?.status === 403)) setMissing(true);
        else setError(apiError(err, c.home.loadError));
      });
  }, [batchId, c.home.loadError]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);
  useOnReconnect(load);

  if (sessionState === "anonymous") return <SignInState redirect={here} />;

  const requests = batch?.requests ?? [];
  const created = batch?.createdAt ?? requests[0]?.createdAt ?? null;

  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10">
      <div className="-ms-2">
        <BackButton href="/market/requests" label={v11.detail.myRequests} />
      </div>
      <OfflineBanner />

      {missing ? (
        <StateView
          icon={<ClipboardList strokeWidth={1.75} />}
          title={v11.detail.notFound}
          body={v11.detail.notFoundBody}
          action={
            <Link href="/market/requests" className="focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
              {v11.detail.myRequests}
            </Link>
          }
        />
      ) : error && !batch ? (
        <ErrorState message={error} onRetry={load} />
      ) : !batch ? (
        <div aria-busy className="flex flex-col gap-3">
          <div className="skeleton h-8 w-56 rounded-md" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[96px] rounded-lg" />
          ))}
        </div>
      ) : (
        <>
          <div>
            <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{v11.list.batchTitle(requests.length)}</h1>
            <p className="mt-1 text-[13px] text-muted-foreground tabular">
              {[batch.reference, created ? ago(created) : null].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{v11.detail.sub}</p>
          </div>

          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {requests.map((r, i) => (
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
                      <span className="line-clamp-2 text-[15px] font-semibold">{r.title}</span>
                      <StatusBadge status={r.status} />
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground tabular">
                      {r.storeItemId ? <CatalogChip /> : null}
                      <span>{[r.reference, r.quantity ? v11.detail.qty(r.quantity) : null].filter(Boolean).join(" · ")}</span>
                    </span>
                    {r.customerNote ? (
                      <span className="line-clamp-1 text-[13px] text-muted-foreground">
                        {v11.list.yourNote}: {r.customerNote}
                      </span>
                    ) : null}
                    <span className="flex items-center justify-between gap-2 text-[13px]">
                      {r.offersCount > 0 ? (
                        <>
                          <span className="font-semibold text-action-text tabular">{c.market.offersCount(r.offersCount)}</span>
                          {r.bestPrice != null && r.country ? (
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
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
