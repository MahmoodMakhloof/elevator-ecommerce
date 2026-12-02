"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useAuthStore } from "@/lib/store/auth.store";
import { tendersApi } from "@/lib/tenders/api";
import { TenderServiceOptions } from "@/lib/tenders/services";
import { type BrowseRow, type Eligibility, type ParticipationRow, type TenderTeaser } from "@/lib/tenders/types";
import { ServiceChips, TenderStatusBadge, apiError, useTenders } from "@/components/tenders/shared";
import { TeaserTrust } from "@/lib/tenders/trust";

/** Companies (and traders, for supply): open tenders as teasers, and the ones I joined. */
export function ProviderTendersClient() {
  const { L, name, left, money } = useTenders();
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

  const row = (t: TenderTeaser, extra?: React.ReactNode) => (
    <li key={t.id}>
      <Link href={`/provider/tenders/${t.id}`} className="block">
        <Card className="space-y-2 p-4 transition-colors hover:bg-muted/40">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-semibold">{t.title}</p>
            {t.status === "OPEN" ? <Badge variant="success">{left(t.deadline)}</Badge> : <TenderStatusBadge status={t.status} />}
          </div>
          <ServiceChips services={t.services} />
          <p className="text-xs text-muted-foreground">
            {t.reference} · {[name(t.region ?? null), t.countryCode].filter(Boolean).join("، ")} ·{" "}
            {L(`${t.linesCount} بند · ${t.filesCount} ملف`, `${t.linesCount} lines · ${t.filesCount} files`)} ·{" "}
            {L("رسوم الدخول", "Entry fee")}: {t.entryFee ? money(t.entryFee, t.currency, t.currencyDecimals) : L("مجانًا", "free")}
          </p>
          <TeaserTrust scale={t.scale} companiesJoined={t.companiesJoined} customer={t.customer} currency={t.currency} />
          {extra}
        </Card>
      </Link>
    </li>
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">{L("المناقصات", "Tenders")}</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        {L(
          "ادفع رسوم الدخول لرؤية الملف الكامل وتقديم عرضك. العروض مغلقة: لا يرى أحد سعرك قبل الموعد النهائي، ويمكنك تعديله أو سحبه حتى ذلك الحين.",
          "Pay the entry fee to see the full file and bid. Bids are sealed: nobody sees your price before the deadline, and you can edit or withdraw it until then.",
        )}
      </p>
      {elig && !elig.eligible && (
        <Card className="mb-4 p-4 text-sm">
          {L(
            "المناقصات متاحة لشركات التركيب والصيانة الموثّقة التي لديها ملف خدمات على مونترا، ولتجار قطع الغيار المعتمدين في مناقصات التوريد.",
            "Tenders are open to verified installation/maintenance companies with a Montra services profile, and to approved parts traders for supply tenders.",
          )}{" "}
          <Link href="/profile/verification" className="text-electric hover:underline">{L("توثيق الحساب", "Get verified")}</Link>
        </Card>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setTab("open")} className={`rounded-full px-3 py-1 text-sm ${tab === "open" ? "bg-electric text-white" : "bg-muted"}`}>{L("مفتوحة", "Open")}</button>
        <button type="button" onClick={() => setTab("mine")} className={`rounded-full px-3 py-1 text-sm ${tab === "mine" ? "bg-electric text-white" : "bg-muted"}`}>{L("مناقصاتي", "Joined")}</button>
        {tab === "open" && elig?.eligible && (
          <select aria-label={L("الخدمة", "Service")} className="ms-auto h-9 rounded-md border bg-background px-2 text-sm" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">{L("كل الخدمات", "All services")}</option>
            <TenderServiceOptions countryCode={elig?.countryCode ?? null} />
          </select>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {tab === "open" && elig?.eligible && (
        <>
          {!open && !error && <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />}
          {open?.length === 0 && <Card className="p-8 text-center text-muted-foreground">{L("لا توجد مناقصات مفتوحة الآن.", "No open tenders right now.")}</Card>}
          <ul className="space-y-3">{open?.map((t) => row(t, t.myStatus === "JOINED" ? <Badge variant="electric">{L("منضم", "Joined")}</Badge> : null))}</ul>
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
                  {t.won ? <Badge variant="electric">{L("فزت بها", "Won")}</Badge>
                    : t.myBid?.status === "SUBMITTED" ? L("قدّمت عرضًا", "Bid submitted")
                    : t.myStatus === "PENDING_PAYMENT" ? L("بانتظار تأكيد الدفع", "Awaiting payment")
                    : L("لم تقدّم عرضًا", "No bid yet")}
                </p>,
              ),
            )}
          </ul>
        </>
      )}
    </div>
  );
}
