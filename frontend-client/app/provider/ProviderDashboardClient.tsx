"use client";

/**
 * OWNER: agent "PROVIDERS". Provider web dashboard: moderation banner, plan /
 * monthly quota, numbers, and the jobs inbox (new / offered / closed / history).
 */

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useJobEvents, pollMs } from "@/lib/market-chat/use-job-events";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { Rating } from "@/components/v2/Rating";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { OfflineBanner } from "@/components/v2/StateView";
import { cn } from "@/lib/utils";
import { ListState, ROW } from "../technicians/_ui/list";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type InboxItem, type InboxTab, type ProviderStats } from "../technicians/_lib/api";
import { ProviderGate, useMyProvider } from "./_guard";
import { InstantInbox } from "../technicians/_ui/instant-provider";

const TABS: Array<[InboxTab, string, string]> = [
  ["new", "جديدة", "New"],
  ["offered", "أرسلت عرضًا", "Offered"],
  ["closed", "منتهية", "Ended"],
  ["history", "سجلي", "History"],
];

export function ProviderDashboardClient() {
  const { L, ar, name, place, ago } = useMarket();
  const { me, error } = useMyProvider("/provider");
  const [tab, setTab] = useState<InboxTab>("new");
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [stats, setStats] = useState<ProviderStats | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const hasProfile = !!me?.profile;

  useEffect(() => {
    if (!hasProfile) return;
    servicesApi.stats().then(setStats).catch(() => undefined);
  }, [hasProfile]);
  const loadInbox = useCallback(
    () =>
      servicesApi
        .inbox(tab)
        .then((r) => setItems(r.items))
        .catch((err) => setListError(apiError(err, L("تعذّر تحميل الطلبات", "Could not load jobs")))),
    [tab, L],
  );
  const { live } = useJobEvents(hasProfile && (tab === "new" || tab === "offered"), () => void loadInbox());
  useEffect(() => {
    setItems(null);
  }, [tab]);
  useEffect(() => {
    if (!hasProfile) return;
    void loadInbox();
    const t = tab === "new" || tab === "offered" ? setInterval(() => void loadInbox(), pollMs(live, 30_000)) : null;
    return () => {
      if (t) clearInterval(t);
    };
  }, [hasProfile, tab, loadInbox, live]);

  const p = me?.profile;
  const plan = me?.plan;
  const banner = p?.moderation.hidden
    ? L("ملفك مخفي من الدليل بقرار من الإدارة.", "Your profile is hidden from the directory by Montra.")
    : p?.moderation.muted
      ? L("حسابك موقوف مؤقتًا عن استقبال الطلبات والرد عليها.", "Your account is paused from receiving and answering jobs.")
      : p && !p.acceptingJobs
        ? L("أوقفت استقبال الطلبات الجديدة.", "You paused new jobs.")
        : null;

  const Chevron = ar ? ChevronLeft : ChevronRight;
  const tabCls = (on: boolean) =>
    cn("focus-ring press flex h-11 shrink-0 items-center rounded-md px-4 text-sm font-semibold", on ? "bg-ink text-white" : "bg-card text-foreground shadow-1");
  const statRows: Array<[string, ReactNode]> = stats
    ? [
        [L("طلبات وصلتك (30 يومًا)", "Jobs received (30 d)"), <span key="a" className="tabular">{stats.jobsReceived}</span>],
        [L("عروض أرسلتها", "Offers sent"), <span key="b" className="tabular">{stats.offersSent}</span>],
        [L("معدل الرد", "Response rate"), stats.responseRate == null ? "—" : <bdi key="c" dir="ltr" className="tabular">{stats.responseRate}%</bdi>],
        [L("التقييم", "Rating"), stats.ratingCount ? <Rating key="d" value={stats.rating} count={stats.ratingCount} /> : "—"],
      ]
    : [];

  return (
    <ProviderGate me={me} error={error}>
      <div data-v2 className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6 lg:py-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-2xl font-bold leading-[1.35]">{p?.displayName}</h1>
            <p className="m-0 text-[13px] text-muted-foreground">{L("طلبات الشغل وعروضي", "Jobs and my offers")}</p>
          </div>
          <nav className="flex flex-wrap items-center gap-1">
            <Link href="/provider/profile" className="focus-ring flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-action-text">{L("عدّل الملف", "Edit profile")}</Link>
            <Link href="/provider/subscription" className="focus-ring flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-action-text">{L("الاشتراك", "Subscription")}</Link>
            {p && <Link href={`/technicians/${p.id}`} className="focus-ring flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-action-text">{L("كما يراه العملاء", "As customers see it")}</Link>}
          </nav>
        </header>
        <OfflineBanner />
        {banner && <p role="status" className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm text-signal-soft-foreground">{banner}</p>}
        <InstantInbox enabled={hasProfile} />
        {plan?.limited && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-card p-4 shadow-1">
            <p className="m-0 text-sm font-medium">
              {L(`بقي لك ${plan.remaining ?? 0} من ${plan.limit} ردود مجانية هذا الشهر`, `${plan.remaining ?? 0} of ${plan.limit} free answers left this month`)}
            </p>
            <Link href="/provider/subscription" className="focus-ring flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-action-text">
              {L("اشترك للرد بلا حدود", "Subscribe for unlimited answers")}
            </Link>
          </section>
        )}
        {stats && (
          <dl className="m-0 grid grid-cols-2 gap-4 rounded-lg bg-card p-4 shadow-1 sm:grid-cols-4">
            {statRows.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="m-0 text-lg font-bold">{v}</dd>
              </div>
            ))}
          </dl>
        )}

        <div role="tablist" className="-mx-4 flex gap-2 overflow-x-auto px-4">
          {TABS.map(([k, a, en]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tabCls(tab === k)} onClick={() => setTab(k)}>
              {L(a, en)}
            </button>
          ))}
        </div>
        <ListState
          loading={!items}
          error={listError}
          onRetry={() => window.location.reload()}
          empty={items?.length === 0}
          emptyIcon={<Inbox strokeWidth={1.75} />}
          emptyTitle={L("لا توجد طلبات هنا الآن", "Nothing here right now")}
        >
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {items?.map((j, i) => (
              <li key={j.id} className="v2-rise" style={{ ["--i" as string]: i }}>
                <Link href={`/provider/jobs/${j.id}`} className={cn(ROW, !j.seen && !j.myOffer && "shadow-[inset_0_0_0_2px_hsl(var(--action)),var(--shadow-1)]")}>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{j.title}</span>
                      <span className="flex shrink-0 gap-1">
                        {j.urgent && <StatusBadge tone="danger">{L("عاجل", "Urgent")}</StatusBadge>}
                        {j.myOffer?.contacted ? (
                          <StatusBadge tone="success">{L("تواصل معك العميل", "Contacted you")}</StatusBadge>
                        ) : j.myOffer ? (
                          <StatusBadge tone="verified">{L("عرضك", "Your offer")}</StatusBadge>
                        ) : null}
                      </span>
                    </span>
                    <span className="text-[13px] text-muted-foreground">
                      {name(j.category)} · {place(j)} · {ago(j.createdAt)}
                      {j.requester.proType ? ` · ${j.requester.proType === "COMPANY" ? L("شركة", "Company") : L("فني", "Technician")}` : ""}
                    </span>
                  </span>
                  <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </ListState>
      </div>
    </ProviderGate>
  );
}
