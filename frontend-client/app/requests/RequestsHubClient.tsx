"use client";

/**
 * «طلباتي» → «الكل»: everything the customer asked for in one list, as in the app's tab:
 * «يحتاج ردك» first (offers from traders, technicians and companies, a transfer, a contract),
 * then «قيد المتابعة», then «منتهية». Each kind has its own list behind the tabs above, with
 * its older entries and its own actions.
 * States: skeleton, empty (with the one action), error (retry), offline, one kind missing.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList, Plus, Wrench } from "lucide-react";
import { WorkDoor } from "@/components/account/WorkDoor";
import { OrdersSwitch } from "@/components/layout/OrdersSwitch";
import { ReplyRequests, RequestRows } from "@/components/market/RequestList";
import { useMyActivity } from "@/components/market/useMyActivity";
import { ErrorState, OfflineBanner, SignInState, StateView } from "@/components/v2/StateView";
import { isProvider } from "@/lib/home/pro";
import { useV2 } from "@/lib/i18n/v2";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn } from "@/lib/utils";

/** Finished entries on the first screen; the rest is one tap away. */
const DONE_ROWS = 5;

export function RequestsHubClient() {
  const c = useV2();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/requests");
  }, [sessionState, router]);
  if (sessionState === "anonymous") return <SignInState redirect="/requests" />;
  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10">
      <OrdersSwitch active="all" />
      {isProvider(user) ? <WorkDoor href="/provider" icon={Wrench} title={c.nav.jobs} body={c.nav.jobsSub} /> : null}
      {user ? <Everything /> : <ListSkeleton />}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-[96px] rounded-lg" />
      ))}
    </div>
  );
}

function Everything() {
  const c = useV2();
  const { entries, partial, more, error, reload } = useMyActivity();
  const [allDone, setAllDone] = useState(false);
  const reply = (entries ?? []).filter((e) => e.group === "reply");
  const running = (entries ?? []).filter((e) => e.group === "running");
  const done = (entries ?? []).filter((e) => e.group === "done");
  const heading = "m-0 flex items-center gap-2 text-[17px] font-bold leading-6";

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{c.nav.orders}</h1>
        <Link
          href="/need"
          className={cn(
            "focus-ring press flex h-11 shrink-0 items-center gap-1.5 rounded-md px-4 text-sm font-semibold",
            // One filled primary per screen: the first entry to answer, or the empty state's own button, takes it.
            entries?.length && !reply.length ? "bg-action text-action-foreground hover:bg-action-hover" : "bg-action-soft text-action-text",
          )}
        >
          <Plus aria-hidden className="size-[18px]" strokeWidth={2} />
          {c.market.newRequest}
        </Link>
      </div>
      <OfflineBanner />

      {error ? <ErrorState message={c.home.loadError} onRetry={reload} /> : null}
      {!entries && !error ? <ListSkeleton /> : null}
      {partial ? (
        <p role="status" className="m-0 flex items-center justify-between gap-3 rounded-md bg-signal-soft px-4 py-2 text-[13px] text-signal-soft-foreground">
          {c.activity.partial}
          <button type="button" onClick={reload} className="focus-ring min-h-11 shrink-0 rounded-xs font-semibold">
            {c.states.retry}
          </button>
        </p>
      ) : null}
      {entries?.length === 0 && !partial ? (
        <StateView
          icon={<ClipboardList strokeWidth={1.75} />}
          title={c.activity.emptyTitle}
          body={c.activity.emptyBody}
          action={
            <Link href="/need" className="focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
              {c.activity.emptyCta}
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
          <RequestRows entries={allDone ? done : done.slice(0, DONE_ROWS)} />
          {!allDone && done.length > DONE_ROWS ? (
            <button
              type="button"
              onClick={() => setAllDone(true)}
              className="focus-ring press flex h-11 items-center justify-center self-center rounded-md border-[1.5px] border-border-strong! bg-card px-6 text-sm font-semibold text-foreground"
            >
              {c.market.showMore}
            </button>
          ) : null}
        </section>
      ) : null}
      {more ? <p className="m-0 text-center text-[13px] text-muted-foreground">{c.activity.newest}</p> : null}
    </>
  );
}
