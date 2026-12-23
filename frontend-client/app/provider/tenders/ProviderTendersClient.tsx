"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, FileText, UserPlus } from "lucide-react";
import { VerifyCard } from "@/components/account/VerifyCard";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { ErrorState, OfflineBanner, StateView } from "@/components/v2/StateView";
import { TenderListSkeleton } from "@/components/tenders/flows";
import { useProStatus } from "@/lib/hooks/useProStatus";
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
  const { L, ar, name, left, money, n } = useTenders();
  const f = useFlows();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const pro = useProStatus();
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
          <span className="flex items-start justify-between gap-2">
            <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{t.title}</span>
            {t.status === "OPEN" ? <StatusBadge tone="success">{left(t.deadline)}</StatusBadge> : <TenderStatusBadge status={t.status} />}
          </span>
          <ServiceChips services={t.services} />
          <span className="text-[13px] text-muted-foreground">
            {[name(t.region ?? null) || n.country(t.countryCode), t.linesCount ? n.lines(t.linesCount) : null, t.filesCount ? n.files(t.filesCount) : null].filter(Boolean).join(" · ")} ·{" "}
            {L("رسوم الدخول", "Entry fee")}: {t.entryFee ? <bdi dir="ltr" className="tabular">{money(t.entryFee, t.currency, t.currencyDecimals)}</bdi> : L("مجانًا", "free")}
          </span>
          <TeaserTrust scale={t.scale} companiesJoined={t.companiesJoined} customer={t.customer} currency={t.currency} />
          {extra}
        </span>
        <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
      </Link>
    </li>
  );

  // Why nothing is open to this account: the company's own missing step, else who tenders are for.
  const company = pro.role === "COMPANY";
  const notice =
    !elig || elig.eligible ? null : company && pro.state === "verified" && !user?.serviceProviderId ? (
      <StateView
        className="rounded-lg bg-card shadow-1"
        icon={<UserPlus strokeWidth={1.75} />}
        title={L("أنشئ ملف شركتك لتدخل المناقصات", "Create your company’s profile to join tenders")}
        body={L("اختر خدمات شركتك ومناطق عملها، وتظهر لك مناقصات العملاء المفتوحة.", "Choose your services and regions, and the open tenders show here.")}
        action={
          <Link href="/provider/profile" className="focus-ring press flex h-12 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover">
            {L("أنشئ الملف", "Create profile")}
          </Link>
        }
      />
    ) : company && pro.state !== "verified" ? (
      <VerifyCard pro={pro} className="lg:flex-col lg:items-stretch lg:gap-4" />
    ) : (
      <p className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm leading-relaxed text-signal-soft-foreground">
        {L(
          "المناقصات متاحة لشركات التركيب والصيانة الموثّقة التي لديها ملف خدمات على مونترا، ولتجار قطع الغيار الموثّقين في مناقصات التوريد.",
          "Tenders are open to verified installation/maintenance companies with a Montra services profile, and to verified parts traders for supply tenders.",
        )}
        {/* A technician is told who tenders are for, not sent to a verification that would not open them. */}
        {pro.role ? null : (
          <>
            {" "}
            <Link href="/profile/verification" className="font-semibold underline underline-offset-4">{L("وثّق حسابك", "Get verified")}</Link>
          </>
        )}
      </p>
    );

  const tabCls = (on: boolean) =>
    cn("focus-ring press flex h-11 items-center rounded-md px-4 text-sm font-semibold", on ? "bg-ink text-white" : "bg-card text-foreground shadow-1");

  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10">
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-2xl font-bold leading-[1.35]">{f.provider.tenders}</h1>
        {/* How to join is for whoever can; the others read why they cannot, below. */}
        {elig?.eligible || mine?.length ? (
          <p className="m-0 text-sm leading-relaxed text-muted-foreground">
            {L(
              "انضم إلى المناقصة لترى ملفها الكامل وتقدّم عرضك. لا يرى أحد سعرك قبل الموعد النهائي، ويمكنك تعديله أو سحبه حتى ذلك الحين.",
              "Join a tender to see its full file and bid. Nobody sees your price before the deadline, and you can edit or withdraw it until then.",
            )}
          </p>
        ) : null}
      </header>
      {notice}
      {/* Without a way in, the two lists would both be empty. */}
      {elig?.eligible || mine?.length ? (
      <div role="tablist" className="flex flex-wrap items-center gap-2">
        <button type="button" role="tab" aria-selected={tab === "open"} onClick={() => setTab("open")} className={tabCls(tab === "open")}>{L("مفتوحة", "Open")}</button>
        <button type="button" role="tab" aria-selected={tab === "mine"} onClick={() => setTab("mine")} className={tabCls(tab === "mine")}>{L("انضممت إليها", "Joined")}</button>
        {tab === "open" && elig?.eligible && (
          <select aria-label={L("الخدمة", "Service")} className="focus-ring h-11 w-full rounded-md border border-border-strong bg-card px-3 text-sm sm:ms-auto sm:w-auto" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">{L("كل الخدمات", "All services")}</option>
            <TenderServiceOptions countryCode={elig?.countryCode ?? null} />
          </select>
        )}
      </div>
      ) : null}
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
