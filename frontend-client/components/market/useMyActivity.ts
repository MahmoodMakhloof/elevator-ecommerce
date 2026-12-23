"use client";

/**
 * «طلباتي» as one list (docs/UX_IA.md §1): price requests, store orders, requests for a
 * technician or a company, tenders, cabins and maintenance contracts, newest first, each in the
 * words of RequestEntry (the app's orders/activity.ts + describe.ts). Merged here from the lists
 * the dedicated pages already load, first page each: one failing list never hides the others;
 * all of them failing is the error. Used by /requests and by every signed-in home.
 */
import { useCallback, useEffect, useState } from "react";
import { servicesApi } from "@/app/technicians/_lib/api";
import { CONTRACT_STATUS_LABEL, contractsApi } from "@/app/technicians/_lib/contracts";
import { STATUS_LABEL } from "@/app/technicians/_lib/labels";
import { orderRef, orderLines, orderStatusLabel, orderTitle } from "@/components/orders/OrderRow";
import { TENDER_STATUS } from "@/components/tenders/shared";
import { useOnReconnect } from "@/components/v2/StateView";
import { apiClient } from "@/lib/api/client";
import { cabinStatusLabel } from "@/lib/cabin/status";
import { contractState, jobState, latest, newestFirst, orderState, tenderState, type ActivityLists, type ActivityState } from "@/lib/home/activity";
import { useV2 } from "@/lib/i18n/v2";
import type { PartRequestSummary } from "@/lib/market/types";
import { tendersApi } from "@/lib/tenders/api";
import type { Order } from "@/lib/types";
import { useRequestEntries, type RequestEntry } from "./RequestList";
import { useMarket } from "./shared";

/** Lists that answer with one page of this size; the others are complete. */
const PAGE = 20;

type Lists = ActivityLists<PartRequestSummary> & { more: boolean };

async function loadLists(withRequests: boolean): Promise<Lists> {
  const [requests, orders, jobs, tenders, cabins, contracts] = await Promise.allSettled([
    withRequests ? apiClient.getMyPartRequests() : Promise.resolve({ items: [] as PartRequestSummary[] }),
    apiClient.getOrders().then((r): Order[] => (r as { data?: Order[] }).data ?? (r as Order[])),
    servicesApi.myJobs(),
    tendersApi.mine(),
    apiClient.getCabinOrders(),
    contractsApi.mine(),
  ]);
  const all = [requests, orders, jobs, tenders, cabins, contracts];
  if (all.every((r) => r.status === "rejected")) throw (all[0] as PromiseRejectedResult).reason;
  const items = <T,>(r: PromiseSettledResult<{ items: T[] }>) => (r.status === "fulfilled" ? r.value.items : null);
  const list = <T,>(r: PromiseSettledResult<T[]>) => (r.status === "fulfilled" ? r.value ?? [] : null);
  const paged = [items(requests), items(jobs), items(tenders), items(contracts)];
  return {
    requests: items(requests),
    orders: list(orders),
    jobs: items(jobs),
    tenders: items(tenders),
    cabins: list(cabins),
    contracts: items(contracts),
    more: paged.some((p) => (p?.length ?? 0) >= PAGE),
  };
}

export interface MyActivity {
  /** Newest first; null on the first load. */
  entries: RequestEntry[] | null;
  /** A kind could not be loaded (the rest shows). */
  partial: boolean;
  /** A list filled its first page: older entries are on its own page. */
  more: boolean;
  /** Nothing could be loaded. */
  error: boolean;
  reload: () => void;
}

/** `requests: false` leaves the price requests out (the technician's and the company's homes get theirs from the server). */
export function useMyActivity({ requests = true }: { requests?: boolean } = {}): MyActivity {
  const c = useV2();
  const { L, ar, locale, name, ago } = useMarket();
  const [lists, setLists] = useState<Lists | null>(null);
  const [error, setError] = useState(false);
  const reload = useCallback(() => {
    setError(false);
    loadLists(requests)
      .then(setLists)
      .catch(() => setError(true));
  }, [requests]);
  useEffect(reload, [reload]);
  useOnReconnect(reload);

  const priceRequests = useRequestEntries(lists?.requests ?? []);
  const describe = (lists: Lists): RequestEntry[] => {
    const a = c.activity;
    const dots = (...parts: Array<string | null | undefined | false>) => parts.filter(Boolean).join(" · ");
    const day = (iso: string) => new Date(iso).toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long" });
    const offers = (n: number) => ({
      title: c.market.offersCount(n),
      action: n > 1 ? c.home.compare : c.market.reviewOffer,
      short: n > 1 ? c.home.compareShort : c.home.reviewShort,
    });
    const pay = (title: string) => ({ title, action: a.pay, short: a.finishShort });
    const entry = (
      kind: RequestEntry["kind"],
      id: string,
      at: string,
      s: ActivityState,
      rest: Pick<RequestEntry, "href" | "title" | "status"> & Partial<RequestEntry>,
    ): RequestEntry => ({
      key: `${kind}:${id}`,
      kind,
      at,
      photo: null,
      batchId: null,
      group: s.group,
      offers: s.offers,
      best: null,
      meta: dots(a.kind[kind], ago(at)),
      ...rest,
    });
    const out: RequestEntry[] = priceRequests.map((e) => ({
      ...e,
      meta: dots(a.kind.request, e.meta),
      status: dots(a.kind.request, e.status),
    }));

    for (const o of lists.orders ?? []) {
      const s = orderState(o);
      const at = latest(o.createdAt, o.updatedAt);
      const ref = L(`طلب رقم ${orderRef(o)}`, `Order ${orderRef(o)}`);
      const title = orderTitle(o, ar);
      const status = orderStatusLabel(o.status, ar);
      out.push(
        entry("order", o.id, at, s, {
          href: `/orders/${o.id}`,
          title: title ?? ref,
          photo: orderLines(o)[0]?.item?.images?.[0] ?? null,
          meta: dots(a.kind.order, title ? ref : null, ago(at)),
          status: dots(a.kind.order, status, s.group === "done" ? ago(at) : title ? ref : null),
          best: s.waits === "transfer" && Number(o.depositAmount) > 0 ? { amount: o.depositAmount!, currency: (o as { currency?: string }).currency ?? "EGP" } : null,
          ask: s.waits ? pay(a.transferDue) : undefined,
        }),
      );
    }
    for (const j of lists.jobs ?? []) {
      const s = jobState(j);
      out.push(
        entry("job", j.id, j.createdAt, s, {
          href: `/technicians/jobs/${j.id}`,
          title: j.title,
          photo: j.images?.[0] ?? null,
          meta: dots(a.kind.job, name(j.category), j.city, ago(j.createdAt)),
          status: dots(a.kind.job, s.group === "done" ? L(...STATUS_LABEL[j.status]) : c.home.waiting, ago(j.createdAt)),
          ask: s.waits ? offers(s.offers) : undefined,
        }),
      );
    }
    for (const t of lists.tenders ?? []) {
      const s = tenderState(t);
      const label = L(TENDER_STATUS[t.status][0], TENDER_STATUS[t.status][1]);
      out.push(
        entry("tender", t.id, latest(t.createdAt, t.awardedAt), s, {
          href: `/tenders/${t.id}`,
          title: t.title,
          meta: dots(a.kind.tender, name(t.region ?? null), ago(t.createdAt)),
          status: dots(a.kind.tender, t.status === "OPEN" ? a.until(day(t.deadline)) : label, t.status === "OPEN" && t.bidsCount ? c.market.offersCount(t.bidsCount) : null),
          ask: s.waits === "offers" ? offers(s.offers) : s.waits === "draft" ? { title: label, action: a.finishTender, short: a.finishShort } : s.waits ? pay(label) : undefined,
        }),
      );
    }
    for (const o of lists.cabins ?? []) {
      const s = orderState(o);
      const at = latest(o.createdAt, o.shippedAt, o.deliveredAt);
      const design = (o as { cabinDesign?: { name?: string | null; model?: { name?: string | null; nameAr?: string | null } | null } | null }).cabinDesign;
      const model = ar ? design?.model?.nameAr || design?.model?.name : design?.model?.name || design?.model?.nameAr;
      out.push(
        entry("cabin", o.id, at, s, {
          href: `/cabin-orders/${o.id}`,
          title: design?.name || model || a.cabinNumber(o.orderNumber),
          status: dots(a.kind.cabin, cabinStatusLabel(o.status, locale), s.group === "done" ? ago(at) : null),
          best: s.waits === "transfer" && Number(o.depositAmount) > 0 ? { amount: o.depositAmount, currency: o.currency } : null,
          ask: s.waits ? pay(a.depositDue) : undefined,
        }),
      );
    }
    for (const k of lists.contracts ?? []) {
      const s = contractState(k);
      out.push(
        entry("contract", k.id, latest(k.createdAt, k.acceptedAt, k.cancelledAt), s, {
          href: `/technicians/contracts/${k.id}`,
          title: k.provider.displayName,
          status: dots(a.kind.contract, L(...CONTRACT_STATUS_LABEL[k.status]), k.status === "ACTIVE" && k.summary.nextDue ? a.nextVisit(day(k.summary.nextDue)) : null),
          best: s.waits === "contract" ? { amount: k.monthlyPrice, currency: k.currency, decimals: k.currencyDecimals } : null,
          ask:
            s.waits === "contract"
              ? { title: a.contractOffer, after: a.monthly, action: a.reviewContract, short: c.home.reviewShort }
              : s.waits === "visit"
                ? { title: a.visitsLogged(k.summary.logged), action: a.reviewVisit, short: c.home.reviewShort }
                : undefined,
        }),
      );
    }
    return out.sort(newestFirst);
  };

  const partial = !!lists && [lists.requests, lists.orders, lists.jobs, lists.tenders, lists.cabins, lists.contracts].some((l) => l === null);
  return { entries: lists ? describe(lists) : null, partial, more: !!lists?.more, error: error && !lists, reload };
}
