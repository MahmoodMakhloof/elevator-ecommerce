"use client";

/**
 * «طلباتي» → price requests (the open market), in the order the customer needs
 * them: «يحتاج ردك» first (offers to compare), then «قيد المتابعة», then
 * «منتهية» (components/market/RequestList.tsx, the same order as the app).
 * States: skeleton, empty (with the one action), error (retry), offline.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { ClipboardList, Loader2, Plus, Wrench } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { PartRequestStatus, PartRequestSummary } from "@/lib/market/types";
import { apiError } from "@/components/market/shared";
import { ReplyRequests, RequestRows, useRequestEntries } from "@/components/market/RequestList";
import { WorkDoor } from "@/components/account/WorkDoor";
import { OrdersSwitch } from "@/components/layout/OrdersSwitch";
import { isProvider } from "@/lib/home/pro";
import { StatusBadge as V2Badge } from "@/components/v2/StatusBadge";
import { ErrorState, OfflineBanner, SignInState, StateView, useOnReconnect } from "@/components/v2/StateView";
import { useV2 } from "@/lib/i18n/v2";

/** Kept for other screens that import it: the request status as a v2 badge. */
export function StatusBadge({ status }: { status: PartRequestStatus }) {
  const c = useV2();
  return <V2Badge tone={status === "OPEN" ? "success" : "neutral"}>{c.market.status[status]}</V2Badge>;
}

export function MyRequestsClient() {
  const c = useV2();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [items, setItems] = useState<PartRequestSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/market/requests");
  }, [sessionState, router]);

  const load = useCallback(() => {
    setError(null);
    apiClient
      .getMyPartRequests()
      .then((r) => {
        setItems(r.items);
        setTotal(r.total ?? r.items.length);
        setPage(1);
      })
      .catch((err) => setError(apiError(err, c.home.loadError)));
  }, [c.home.loadError]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);
  useOnReconnect(load);

  const more = () => {
    setLoadingMore(true);
    apiClient
      .getMyPartRequests(page + 1)
      .then((r) => {
        // A request sent meanwhile shifts the pages by one: never show an entry twice.
        setItems((old) => [...(old ?? []), ...r.items.filter((x) => !(old ?? []).some((o) => o.id === x.id))]);
        setTotal(r.items.length ? r.total : 0);
        setPage((n) => n + 1);
      })
      .catch((err) => toast.error(apiError(err, c.home.loadError)))
      .finally(() => setLoadingMore(false));
  };

  const entries = useRequestEntries(items ?? []);
  const reply = entries.filter((e) => e.group === "reply");
  const running = entries.filter((e) => e.group === "running");
  const done = entries.filter((e) => e.group === "done");
  const heading = "m-0 flex items-center gap-2 text-[17px] font-bold leading-6";

  if (sessionState === "anonymous") return <SignInState redirect="/market/requests" />;

  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10">
      <OrdersSwitch active="requests" />
      {isProvider(user) ? <WorkDoor href="/provider" icon={Wrench} title={c.nav.jobs} body={c.nav.jobsSub} /> : null}
      <div className="flex items-center justify-between gap-3">
        <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{c.market.listTitle}</h1>
        <Link
          href="/market"
          className={cn(
            "focus-ring press flex h-11 shrink-0 items-center gap-1.5 rounded-md px-4 text-sm font-semibold",
            // One filled primary per screen: the first request to answer, or the empty state's own CTA, takes it.
            items && !reply.length && items.length > 0 ? "bg-action text-action-foreground hover:bg-action-hover" : "bg-action-soft text-action-text",
          )}
        >
          <Plus aria-hidden className="size-[18px]" strokeWidth={2} />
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

      {reply.length ? (
        <section className="flex flex-col gap-3">
          <h2 className={heading}>
            {c.home.needsReply}
            <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-signal px-1 text-[13px] font-bold leading-none text-signal-foreground tabular">{reply.length}</span>
          </h2>
          <ReplyRequests entries={reply} />
        </section>
      ) : null}
      {running.length ? (
        <section className="mt-1 flex flex-col gap-3">
          <h2 className={heading}>{c.market.follow}</h2>
          <RequestRows entries={running} />
        </section>
      ) : null}
      {done.length ? (
        <section className="mt-1 flex flex-col gap-3">
          <h2 className={heading}>{c.market.finished}</h2>
          <RequestRows entries={done} />
        </section>
      ) : null}
      {items && items.length < total ? (
        <button
          type="button"
          onClick={more}
          disabled={loadingMore}
          className="focus-ring press flex h-11 items-center justify-center gap-2 self-center rounded-md border-[1.5px] border-border-strong! bg-card px-6 text-sm font-semibold text-foreground disabled:opacity-60"
        >
          {loadingMore ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          {c.market.showMore}
        </button>
      ) : null}
    </div>
  );
}
