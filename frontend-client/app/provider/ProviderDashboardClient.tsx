"use client";

/**
 * OWNER: agent "PROVIDERS". Provider web dashboard: moderation banner, plan /
 * monthly quota, numbers, and the jobs inbox (new / offered / closed / history).
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type InboxItem, type InboxTab, type ProviderStats } from "../technicians/_lib/api";
import { ProviderGate, useMyProvider } from "./_guard";

const TABS: Array<[InboxTab, string, string]> = [
  ["new", "جديدة", "New"],
  ["offered", "أرسلت عرضًا", "Offered"],
  ["closed", "منتهية", "Ended"],
  ["history", "سجلي", "History"],
];

export function ProviderDashboardClient() {
  const { L, name, place, ago } = useMarket();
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
  useEffect(() => {
    if (!hasProfile) return;
    let off = false;
    const load = () =>
      servicesApi
        .inbox(tab)
        .then((r) => !off && setItems(r.items))
        .catch((err) => !off && setListError(apiError(err, L("تعذّر تحميل الطلبات", "Could not load jobs"))));
    setItems(null);
    void load();
    const t = tab === "new" || tab === "offered" ? setInterval(load, 30_000) : null;
    return () => {
      off = true;
      if (t) clearInterval(t);
    };
  }, [hasProfile, tab, L]);

  const p = me?.profile;
  const plan = me?.plan;
  const banner = p?.moderation.hidden
    ? L("ملفك مخفي من الدليل بقرار من الإدارة.", "Your profile is hidden from the directory by Montra.")
    : p?.moderation.muted
      ? L("حسابك موقوف مؤقتًا عن استقبال الطلبات والرد عليها.", "Your account is paused from receiving and answering jobs.")
      : p && !p.acceptingJobs
        ? L("أوقفت استقبال الطلبات الجديدة.", "You paused new jobs.")
        : null;

  return (
    <ProviderGate me={me} error={error}>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{p?.displayName}</h1>
            <p className="text-sm text-muted-foreground">{L("لوحة مقدّم الخدمة", "Provider dashboard")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href="/provider/profile">{L("تعديل الملف", "Edit profile")}</Link></Button>
            <Button asChild variant="outline"><Link href="/provider/subscription">{L("الاشتراك", "Subscription")}</Link></Button>
            {p && <Button asChild variant="ghost"><Link href={`/technicians/${p.id}`}>{L("كما يراه العملاء", "As customers see it")}</Link></Button>}
          </div>
        </div>
        {banner && <Card className="border-warning bg-warning-soft p-3 text-sm">{banner}</Card>}
        {plan?.limited && (
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm font-semibold">
              {L(`بقي لك ${plan.remaining ?? 0} من ${plan.limit} ردود مجانية هذا الشهر`, `${plan.remaining ?? 0} of ${plan.limit} free answers left this month`)}
            </p>
            <Button asChild size="sm" variant="electric"><Link href="/provider/subscription">{L("اشترك للرد بلا حدود", "Subscribe for unlimited answers")}</Link></Button>
          </Card>
        )}
        {stats && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [L("طلبات وصلتك (30 يومًا)", "Jobs received (30 d)"), String(stats.jobsReceived)],
              [L("عروض أرسلتها", "Offers sent"), String(stats.offersSent)],
              [L("معدل الرد", "Response rate"), stats.responseRate == null ? "—" : `${stats.responseRate}%`],
              [L("التقييم", "Rating"), stats.ratingCount ? `${stats.rating.toFixed(1)} (${stats.ratingCount})` : "—"],
            ].map(([k, v]) => (
              <Card key={k} className="p-3">
                <p className="text-xs text-muted-foreground">{k}</p>
                <p className="text-lg font-bold">{v}</p>
              </Card>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {TABS.map(([k, ar, en]) => (
            <Button key={k} size="sm" variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>{L(ar, en)}</Button>
          ))}
        </div>
        {listError && <p className="text-sm text-destructive">{listError}</p>}
        {!items && !listError && <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />}
        {items?.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">{L("لا توجد طلبات هنا الآن.", "Nothing here right now.")}</Card>}
        <ul className="space-y-3">
          {items?.map((j) => (
            <li key={j.id}>
              <Link href={`/provider/jobs/${j.id}`} className="block">
                <Card className={`space-y-1 p-4 hover:bg-muted/40 ${!j.seen && !j.myOffer ? "border-electric" : ""}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-semibold">{j.title}</p>
                    <div className="flex gap-1">
                      {j.urgent && <Badge variant="destructive">{L("عاجل", "Urgent")}</Badge>}
                      {j.myOffer && <Badge variant="primary">{L("عرضك", "Your offer")}</Badge>}
                      {j.myOffer?.contacted && <Badge variant="success">{L("تواصل معك العميل", "Contacted you")}</Badge>}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {name(j.category)} · {place(j)} · {ago(j.createdAt)}
                    {j.requester.proType ? ` · ${j.requester.proType === "COMPANY" ? L("شركة", "Company") : L("فني", "Technician")}` : ""}
                  </p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </ProviderGate>
  );
}
