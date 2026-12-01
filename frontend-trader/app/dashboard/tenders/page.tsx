"use client";

/**
 * Supply tenders for parts traders (docs/TENDERS.md "Who may bid"): open tenders
 * as teasers (title, services, region, deadline, lines/files, entry fee) and the
 * ones I joined. Mirrors frontend-client /provider/tenders and the business app.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { RoleGate } from "@/components/RoleGate";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ServiceChips, ServiceOptions, TenderStatusBadge, apiError, useTenders } from "@/components/tenders/kit";
import { TeaserTrust } from "@/components/tenders/trust";
import { tendersApi } from "@/lib/tenders/api";
import type { BrowseRow, Eligibility, ParticipationRow, TenderTeaser } from "@/lib/tenders/types";

function TraderTenders() {
  const { L, name, left, money } = useTenders();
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

  const row = (t: TenderTeaser, extra?: React.ReactNode) => (
    <li key={t.id}>
      <Link href={`/dashboard/tenders/${t.id}`} className="block">
        <Card className="space-y-2 p-4 transition-colors hover:bg-muted/40">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-semibold">{t.title}</p>
            {t.status === "OPEN" ? <Badge variant="success">{left(t.deadline)}</Badge> : <TenderStatusBadge status={t.status} />}
          </div>
          <ServiceChips services={t.services} />
          <p className="text-xs text-muted-foreground">
            <bdi dir="ltr">{t.reference}</bdi> · {[name(t.region ?? null), t.countryCode].filter(Boolean).join(" · ")} ·{" "}
            {L(`${t.linesCount} بند · ${t.filesCount} ملف`, `${t.linesCount} lines · ${t.filesCount} files`)} · {L("رسوم الدخول", "Entry fee")}:{" "}
            {t.entryFee ? money(t.entryFee, t.currency, t.currencyDecimals) : L("مجانًا", "free")}
          </p>
          <TeaserTrust scale={t.scale} companiesJoined={t.companiesJoined} customer={t.customer} currency={t.currency} />
          {extra}
        </Card>
      </Link>
    </li>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{L("المناقصات", "Tenders")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {L(
            "مناقصات التوريد مفتوحة لتجار القطع المعتمدين. ادفع رسوم الدخول لرؤية الملف الكامل وتقديم عرضك. العروض مغلقة: لا يرى أحد سعرك قبل الموعد النهائي، ويمكنك تعديله أو سحبه حتى ذلك الحين.",
            "Supply tenders are open to approved parts traders. Pay the entry fee to see the full file and bid. Bids are sealed: nobody sees your price before the deadline, and you can edit or withdraw it until then.",
          )}
        </p>
      </div>
      {elig && !elig.eligible && (
        <Card className="p-4 text-sm">
          {L(
            "المناقصات متاحة لتجار القطع المعتمدين (غير الموقوفين) في مناقصات التوريد، ولشركات التركيب والصيانة الموثّقة.",
            "Tenders are open to approved (not muted) parts traders for supply tenders, and to verified installation/maintenance companies.",
          )}
        </Card>
      )}
      <div className="flex flex-wrap items-center gap-2" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "open"} onClick={() => setTab("open")} className={`rounded-full px-3 py-1 text-sm ${tab === "open" ? "bg-electric text-white" : "bg-muted"}`}>
          {L("مفتوحة", "Open")}
        </button>
        <button type="button" role="tab" aria-selected={tab === "mine"} onClick={() => setTab("mine")} className={`rounded-full px-3 py-1 text-sm ${tab === "mine" ? "bg-electric text-white" : "bg-muted"}`}>
          {L("مناقصاتي", "Joined")}
        </button>
        {tab === "open" && elig?.eligible && (
          <select aria-label={L("الخدمة", "Service")} className="ms-auto h-9 rounded-md border bg-background px-2 text-sm" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">{L("كل الخدمات", "All services")}</option>
            <ServiceOptions countryCode={elig.countryCode} />
          </select>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {tab === "open" && elig?.eligible && (
        <>
          {!open && !error && <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />}
          {open?.length === 0 && <Card className="p-8 text-center text-muted-foreground">{L("لا توجد مناقصات مفتوحة الآن.", "No open tenders right now.")}</Card>}
          <ul className="space-y-3">{open?.map((t) => row(t, t.myStatus === "JOINED" ? <Badge variant="primary">{L("منضم", "Joined")}</Badge> : null))}</ul>
        </>
      )}
      {tab === "mine" && (
        <>
          {!mine && <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />}
          {mine?.length === 0 && <Card className="p-8 text-center text-muted-foreground">{L("لم تنضم إلى أي مناقصة بعد.", "You have not joined a tender yet.")}</Card>}
          <ul className="space-y-3">
            {mine?.map((t) =>
              row(
                t,
                <p className="text-xs">
                  {t.won ? (
                    <Badge variant="primary">{L("فزت بها", "Won")}</Badge>
                  ) : t.myBid?.status === "SUBMITTED" ? (
                    L("قدّمت عرضًا", "Bid submitted")
                  ) : t.myStatus === "PENDING_PAYMENT" ? (
                    L("بانتظار تأكيد الدفع", "Awaiting payment")
                  ) : (
                    L("لم تقدّم عرضًا", "No bid yet")
                  )}
                </p>,
              ),
            )}
          </ul>
        </>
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
