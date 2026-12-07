"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { ErrorState, OfflineBanner, StateView } from "@/components/v2/StateView";
import { TenderListSkeleton } from "@/components/tenders/flows";
import { useFlows } from "@/lib/i18n/flows";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { tendersApi } from "@/lib/tenders/api";
import { TenderServiceOptions } from "@/lib/tenders/services";
import { type BrowseRow, type Eligibility, type ParticipationRow, type TenderTeaser } from "@/lib/tenders/types";
import { ServiceChips, TenderStatusBadge, apiError, useTenders } from "@/components/tenders/shared";
import { TeaserTrust } from "@/lib/tenders/trust";

/** Companies (and traders, for supply): open tenders as teasers, and the ones I joined. */
export function ProviderTendersClient() {
  const { L, ar, name, left, money } = useTenders();
  const f = useFlows();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [tab, setTab] = useState<"open" | "mine">("open");
  const [service, setService] = useState("");
  const [elig, setElig] = useState<Eligibility | null>(null);
  const [open, setOpen] = useState<BrowseRow[] | null>(null);
  const [mine, setMine] = useState<ParticipationRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/provider/tenders");
  }, [sessionState, router]);

  useEffect(() => {
    if (!user) return;
    tendersApi.eligibility().then(setElig).catch(() => setElig(null));
    tendersApi.participations().then((r) => setMine(r.items)).catch(() => setMine([]));
  }, [user]);

  useEffect(() => {
    if (!elig?.eligible) return;
    setOpen(null);
    tendersApi
      .browse({ service: service || undefined })
      .then((r) => setOpen(r.items))
      .catch((err) => setError(apiError(err, L("تعذّر تحميل المناقصات", "Could not load tenders"))));
  }, [elig, service, L]);

  const Chevron = ar ? ChevronLeft : ChevronRight;
  const row = (t: TenderTeaser, extra?: ReactNode, i = 0) => (
    <li key={t.id} className="v2-rise" style={{ ["--i" as string]: i }}>
      <Link href={`/provider/tenders/${t.id}`} className="focus-ring flex items-center gap-3 rounded-lg bg-card p-4 shadow-1 transition-shadow duration-200 hover:shadow-2">
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[15px] font-medium">{t.title}</span>
            {t.status === "OPEN" ? <StatusBadge tone="success">{left(t.deadline)}</StatusBadge> : <TenderStatusBadge status={t.status} />}
          </span>
          <ServiceChips services={t.services} />
          <span className="text-[13px] text-muted-foreground">
            {[name(t.region ?? null), t.countryCode].filter(Boolean).join("، ")} ·{" "}
            {L(`${t.linesCount} بند · ${t.filesCount} ملف`, `${t.linesCount} lines · ${t.filesCount} files`)} ·{" "}
            {L("رسوم الدخول", "Entry fee")}: {t.entryFee ? <bdi dir="ltr" className="tabular">{money(t.entryFee, t.currency, t.currencyDecimals)}</bdi> : L("مجانًا", "free")}
          </span>
          <TeaserTrust scale={t.scale} companiesJoined={t.companiesJoined} customer={t.customer} currency={t.currency} />
          {extra}
        </span>
        <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
      </Link>
    </li>
  );

  const tabCls = (on: boolean) =>
    cn("focus-ring press flex h-11 items-center rounded-md px-4 text-sm font-semibold", on ? "bg-ink text-white" : "bg-card text-foreground shadow-1");

  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10">
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-2xl font-bold leading-[1.35]">{f.provider.tenders}</h1>
        <p className="m-0 text-sm leading-relaxed text-muted-foreground">
          {L(
            "ادفع رسوم الدخول لرؤية الملف الكامل وتقديم عرضك. لا يرى أحد سعرك قبل الموعد النهائي، ويمكنك تعديله أو سحبه حتى ذلك الحين.",
            "Pay the entry fee to see the full file and bid. Nobody sees your price before the deadline, and you can edit or withdraw it until then.",
          )}
        </p>
      </header>
      {elig && !elig.eligible && (
        <p className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm leading-relaxed text-signal-soft-foreground">
          {L(
            "المناقصات متاحة لشركات التركيب والصيانة الموثّقة التي لديها ملف خدمات على مونترا، ولتجار قطع الغيار المعتمدين في مناقصات التوريد.",
            "Tenders are open to verified installation/maintenance companies with a Montra services profile, and to approved parts traders for supply tenders.",
          )}{" "}
          <Link href="/profile/verification" className="font-semibold underline underline-offset-4">{L("وثّق حسابك", "Get verified")}</Link>
        </p>
      )}
      <div role="tablist" className="flex flex-wrap items-center gap-2">
        <button type="button" role="tab" aria-selected={tab === "open"} onClick={() => setTab("open")} className={tabCls(tab === "open")}>{L("مفتوحة", "Open")}</button>
        <button type="button" role="tab" aria-selected={tab === "mine"} onClick={() => setTab("mine")} className={tabCls(tab === "mine")}>{L("انضممت إليها", "Joined")}</button>
        {tab === "open" && elig?.eligible && (
          <select aria-label={L("الخدمة", "Service")} className="focus-ring ms-auto h-11 rounded-md border border-border-strong bg-card px-3 text-sm" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">{L("كل الخدمات", "All services")}</option>
            <TenderServiceOptions countryCode={elig?.countryCode ?? null} />
          </select>
        )}
      </div>
      <OfflineBanner />
      {error && <ErrorState message={error} onRetry={() => { setError(null); setElig((e) => (e ? { ...e } : e)); }} />}
      {tab === "open" && elig?.eligible && !error && (
        !open ? <TenderListSkeleton /> : open.length === 0 ? (
          <StateView icon={<FileText strokeWidth={1.75} />} title={L("لا توجد مناقصات مفتوحة الآن", "No open tenders right now")} className="rounded-lg bg-card shadow-1" />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">{open.map((t, i) => row(t, t.myStatus === "JOINED" ? <StatusBadge tone="verified" className="self-start">{L("منضم", "Joined")}</StatusBadge> : null, i))}</ul>
        )
      )}
      {tab === "mine" && (
        !mine ? <TenderListSkeleton /> : mine.length === 0 ? (
          <StateView icon={<FileText strokeWidth={1.75} />} title={L("لم تنضم إلى أي مناقصة بعد", "You have not joined a tender yet")} className="rounded-lg bg-card shadow-1" />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {mine.map((t, i) =>
              row(
                t,
                t.won ? <StatusBadge tone="verified" className="self-start">{L("فزت بها", "Won")}</StatusBadge>
                  : <span className="text-[13px] font-medium">
                      {t.myBid?.status === "SUBMITTED" ? L("قدّمت عرضًا", "Bid submitted")
                        : t.myStatus === "PENDING_PAYMENT" ? L("بانتظار تأكيد الدفع", "Awaiting payment")
                        : L("لم تقدّم عرضًا", "No bid yet")}
                    </span>,
                i,
              ),
            )}
          </ul>
        )
      )}
    </div>
  );
}
