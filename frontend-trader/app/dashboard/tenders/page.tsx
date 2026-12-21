"use client";

/**
 * Supply tenders for parts traders (docs/TENDERS.md "Who may bid"): open tenders
 * as teasers (title, services, region, deadline, lines/files, entry fee) and the
 * ones I joined. Mirrors frontend-client /provider/tenders and the business app.
 */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { RoleGate } from "@/components/RoleGate";
import { EmptyState, ErrorState, LoadingState } from "@/components/portal";
import { cn } from "@/lib/utils";
import { ServiceChips, ServiceOptions, TenderStatusBadge, apiError, useTenders } from "@/components/tenders/kit";
import { TeaserTrust } from "@/components/tenders/trust";
import { tendersApi } from "@/lib/tenders/api";
import type { BrowseRow, Eligibility, ParticipationRow, TenderTeaser } from "@/lib/tenders/types";

function TraderTenders() {
  const { L, ar, name, left, money } = useTenders();
  const [tab, setTab] = useState<"open" | "mine">("open");
  const [service, setService] = useState("");
  const [elig, setElig] = useState<Eligibility | null>(null);
  const [open, setOpen] = useState<BrowseRow[] | null>(null);
  const [mine, setMine] = useState<ParticipationRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    tendersApi.eligibility().then(setElig).catch(() => setElig(null));
    tendersApi.participations().then((r) => setMine(r.items)).catch(() => setMine([]));
  }, []);

  useEffect(() => {
    if (!elig?.eligible) return;
    setOpen(null);
    setError(null);
    tendersApi
      .browse({ service: service || undefined })
      .then((r) => setOpen(r.items))
      .catch((err) => setError(apiError(err, L("تعذّر تحميل المناقصات", "Could not load tenders"))));
  }, [elig, service, L]);

  const Chevron = ar ? ChevronLeft : ChevronRight;
  const row = (t: TenderTeaser, extra?: ReactNode, i = 0) => (
    <li key={t.id} className="v2-rise" style={{ ["--i" as string]: Math.min(i, 6) }}>
      <Link href={`/dashboard/tenders/${t.id}`} className="focus-ring flex items-center gap-3 rounded-lg bg-card p-4 shadow-1 transition-shadow duration-200 hover:shadow-2">
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[15px] font-medium">{t.title}</span>
            {t.status === "OPEN" ? (
              <span className="shrink-0 rounded-xs bg-success-soft px-2 py-1 text-xs font-medium text-success">{left(t.deadline)}</span>
            ) : (
              <TenderStatusBadge status={t.status} />
            )}
          </span>
          <ServiceChips services={t.services} />
          <span className="text-[13px] text-muted-foreground">
            {[name(t.region ?? null), t.countryCode].filter(Boolean).join(" · ")} ·{" "}
            {L(`${t.linesCount} بند · ${t.filesCount} ملف`, `${t.linesCount} lines · ${t.filesCount} files`)} · {L("رسوم الدخول", "Entry fee")}:{" "}
            {t.entryFee ? <bdi dir="ltr" className="tabular">{money(t.entryFee, t.currency, t.currencyDecimals)}</bdi> : L("مجانًا", "free")}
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
  const badge = (label: string) => <span className="self-start rounded-xs bg-action-soft px-2 py-1 text-xs font-medium text-action-text">{label}</span>;

  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-2xl font-bold leading-[1.35]">{elig?.factory && !elig.trader ? L("طلبات أسعار الكبائن", "Cabin quote requests") : L("المناقصات", "Tenders")}</h1>
        <p className="m-0 text-sm leading-relaxed text-muted-foreground">
          {elig?.factory && !elig.trader ? L(
            "عملاء صمّموا كابينة في استوديو مونترا ويطلبون سعر التصنيع. افتح الطلب مجانًا، وشاهد التصميم، وأرسل سعرك وموعد التسليم. لا يرى أحد سعرك قبل الموعد النهائي.",
            "Customers designed a cabin in Montra Studio and want a manufacturing price. Open the request for free, see the design, and send your price and delivery date. Nobody sees your price before the deadline.",
          ) : L(
            "مناقصات التوريد مفتوحة لتجار القطع المعتمدين. ادفع رسوم الدخول لرؤية الملف الكامل وتقديم عرضك. لا يرى أحد سعرك قبل الموعد النهائي، ويمكنك تعديله أو سحبه حتى ذلك الحين.",
            "Supply tenders are open to approved parts traders. Pay the entry fee to see the full file and bid. Nobody sees your price before the deadline, and you can edit or withdraw it until then.",
          )}
        </p>
      </header>
      {elig && !elig.eligible && (
        <p className="m-0 rounded-md bg-signal-soft px-4 py-3 text-sm leading-relaxed text-signal-soft-foreground">
          {L(
            "المناقصات متاحة لتجار القطع المعتمدين (غير الموقوفين) في مناقصات التوريد، ولشركات التركيب والصيانة الموثّقة.",
            "Tenders are open to approved (not muted) parts traders for supply tenders, and to verified installation/maintenance companies.",
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "open"} onClick={() => setTab("open")} className={tabCls(tab === "open")}>
          {L("مفتوحة", "Open")}
        </button>
        <button type="button" role="tab" aria-selected={tab === "mine"} onClick={() => setTab("mine")} className={tabCls(tab === "mine")}>
          {L("انضممت إليها", "Joined")}
        </button>
        {/* A parts trader only ever sees supply tenders (the server enforces it), so the 19-service filter has nothing to offer. */}
        {tab === "open" && elig?.eligible && !elig.supplyOnly && !(elig.factory && !elig.trader) && (
          <select aria-label={L("الخدمة", "Service")} className="focus-ring ms-auto h-11 rounded-md border border-border-strong bg-card px-3 text-sm" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">{L("كل الخدمات", "All services")}</option>
            <ServiceOptions countryCode={elig.countryCode} />
          </select>
        )}
      </div>
      {error && <ErrorState description={error} onRetry={() => setElig((e) => (e ? { ...e } : e))} />}
      {tab === "open" && elig?.eligible && !error && (
        !open ? <LoadingState variant="list" count={4} /> : open.length === 0 ? (
          <EmptyState
            title={L("لا توجد مناقصات مفتوحة الآن", "No open tenders right now")}
            description={L(
              elig.supplyOnly ? "سنرسل لك إشعارًا عند فتح مناقصة توريد جديدة." : "سنرسل لك إشعارًا عند فتح مناقصة جديدة.",
              "We'll notify you when a new tender opens.",
            )}
          />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">{open.map((t, i) => row(t, t.myStatus === "JOINED" ? badge(L("منضم", "Joined")) : null, i))}</ul>
        )
      )}
      {tab === "mine" && (
        !mine ? <LoadingState variant="list" count={4} /> : mine.length === 0 ? (
          <EmptyState title={L("لم تنضم إلى أي مناقصة بعد", "You have not joined a tender yet")} />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {mine.map((t, i) =>
              row(
                t,
                t.won ? badge(L("فزت بها", "Won")) : (
                  <span className="text-[13px] font-medium">
                    {t.myBid?.status === "SUBMITTED" ? L("قدّمت عرضًا", "Bid submitted") : t.myStatus === "PENDING_PAYMENT" ? L("بانتظار تأكيد الدفع", "Awaiting payment") : L("لم تقدّم عرضًا", "No bid yet")}
                  </span>
                ),
                i,
              ),
            )}
          </ul>
        )
      )}
    </div>
  );
}

export default function Page() {
  return (
    <RoleGate allow={["TRADER"]}>
      <TraderTenders />
    </RoleGate>
  );
}
