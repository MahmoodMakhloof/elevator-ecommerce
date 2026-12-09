"use client";

/**
 * «مونترا كوسيط» (concierge item 3). Needs market.concierge.enabled for the country (off by default).
 * Add an offer on behalf of a trader who quoted on WhatsApp — shown under the trader's name or under
 * «مونترا» (then cost / sell / margin are stored, admin only) — track fulfilment of the deals customers
 * made on Montra offers, and read the weekly share of manually entered offers.
 * Cost, sell price and margin never leave this admin area.
 */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader, Section, LoadingState, ErrorState, DateText, ResponsiveTable, StatusBadge, FilterTabs, usePrompt } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { FULFILMENT_AR, marketCompleteAdmin, type ConciergeDealRow, type FulfilmentStatus } from "@/lib/market-complete";

const num = (v: string) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined);
const fmt = (n: number | null, cur: string | null) => (n === null ? "—" : `${n} ${cur ?? ""}`.trim());
const NEXT: Record<string, Array<"PICKED_UP" | "DELIVERED" | "CANCELLED">> = {
  PENDING_PICKUP: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["DELIVERED", "CANCELLED"],
};
const STEP_AR = { PICKED_UP: "اتسلّمت من المورّد", DELIVERED: "اتسلّمت للعميل", CANCELLED: "إلغاء" } as const;

export default function ConciergeOffersPage() {
  const [tab, setTab] = useState<"offer" | "deals" | "report">("offer");
  return (
    <div className="space-y-6">
      <PageHeader title="مونترا كوسيط" description="سجّل عرض مورّد وصلك على واتساب، واتابع الصفقات اللي العميل اختارها عبر مونترا. الهامش والتكلفة مش بيظهروا لعميل ولا لتاجر." />
      <FilterTabs value={tab} onChange={setTab} options={[{ value: "offer", label: "عرض جديد" }, { value: "deals", label: "الصفقات والتسليم" }, { value: "report", label: "التقرير الأسبوعي" }]} />
      {tab === "offer" ? <OfferForm /> : tab === "deals" ? <DealsSection /> : <ReportSection />}
    </div>
  );
}

function OfferForm() {
  const countries = useCountries();
  const [country, setCountry] = useState("EG");
  const status = useAsync(() => marketCompleteAdmin.conciergeStatus(country), [country]);
  const [f, setF] = useState({ requestId: "", traderId: "", price: "", display: "TRADER" as "TRADER" | "MONTRA", sellPrice: "", marginPercent: "", note: "", origin: "", warrantyMonths: "", deliveryDays: "", validHours: "", traderConsent: false });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  const enabled = status.data?.enabled === true;
  const submit = async () => {
    const price = num(f.price);
    if (!f.requestId.trim() || !f.traderId.trim() || !price) return toast.error("معرّف الطلب والتاجر والسعر مطلوبين");
    setSaving(true);
    try {
      await marketCompleteAdmin.addConciergeOffer({
        requestId: f.requestId.trim(),
        traderId: f.traderId.trim(),
        price,
        display: f.display,
        sellPrice: f.display === "MONTRA" ? num(f.sellPrice) : undefined,
        marginPercent: f.display === "MONTRA" ? num(f.marginPercent) : undefined,
        traderConsent: f.traderConsent || undefined,
        note: f.note.trim() || undefined,
        origin: f.origin.trim() || undefined,
        warrantyMonths: num(f.warrantyMonths),
        deliveryDays: num(f.deliveryDays),
        validHours: num(f.validHours),
      });
      toast.success("اتضاف العرض");
      setF((p) => ({ ...p, requestId: "", price: "", sellPrice: "", marginPercent: "", note: "" }));
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Section title="إضافة عرض بالنيابة عن مورّد">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="w-48"><CountrySelect value={country} onChange={setCountry} countries={countries} /></div>
        {status.error ? <span className="text-sm text-destructive">{apiErrorText(status.error)}</span> : status.data && (
          <span className="text-sm text-muted-foreground">
            {enabled ? "مفعّل لهذه الدولة" : "مقفول لهذه الدولة (market.concierge.enabled)"}
            {enabled && status.data.defaultMarginPercent !== null ? ` · الهامش الافتراضي ${status.data.defaultMarginPercent}%` : ""}
            {enabled && !status.data.montraContactSet ? " · رقم مونترا للعميل غير مضبوط (market.concierge.contactPhone)" : ""}
          </span>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2" aria-disabled={!enabled}>
        <Field id="rq" label="معرّف الطلب"><Input id="rq" dir="ltr" value={f.requestId} onChange={(e) => set("requestId", e.target.value)} disabled={!enabled} /></Field>
        <Field id="tr" label="معرّف التاجر (ممكن تاجر خفيف)"><Input id="tr" dir="ltr" value={f.traderId} onChange={(e) => set("traderId", e.target.value)} disabled={!enabled} /></Field>
        <Field id="pr" label="سعر المورّد (بعملة الدولة)"><Input id="pr" dir="ltr" inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} disabled={!enabled} /></Field>
        <Field id="dp" label="يظهر للعميل باسم">
          <FilterTabs variant="segmented" value={f.display} onChange={(v) => set("display", v)} options={[{ value: "TRADER", label: "اسم المورّد" }, { value: "MONTRA", label: "مونترا" }]} />
        </Field>
        {f.display === "MONTRA" && (
          <>
            <Field id="mp" label="نسبة الهامش % (فارغ = الافتراضي)"><Input id="mp" dir="ltr" inputMode="decimal" value={f.marginPercent} onChange={(e) => set("marginPercent", e.target.value)} disabled={!enabled} /></Field>
            <Field id="sp" label="أو سعر البيع للعميل (يغلب النسبة)"><Input id="sp" dir="ltr" inputMode="decimal" value={f.sellPrice} onChange={(e) => set("sellPrice", e.target.value)} disabled={!enabled} /></Field>
          </>
        )}
        <Field id="og" label="المنشأ"><Input id="og" value={f.origin} onChange={(e) => set("origin", e.target.value)} disabled={!enabled} /></Field>
        <Field id="wm" label="الضمان (شهور)"><Input id="wm" dir="ltr" inputMode="numeric" value={f.warrantyMonths} onChange={(e) => set("warrantyMonths", e.target.value)} disabled={!enabled} /></Field>
        <Field id="dd" label="مدة التوصيل (أيام)"><Input id="dd" dir="ltr" inputMode="numeric" value={f.deliveryDays} onChange={(e) => set("deliveryDays", e.target.value)} disabled={!enabled} /></Field>
        <Field id="vh" label="صلاحية العرض (ساعات، الافتراضي 24)"><Input id="vh" dir="ltr" inputMode="numeric" value={f.validHours} onChange={(e) => set("validHours", e.target.value)} disabled={!enabled} /></Field>
        <div className="sm:col-span-2"><Field id="nt" label="ملاحظة للعميل"><Input id="nt" value={f.note} onChange={(e) => set("note", e.target.value)} disabled={!enabled} /></Field></div>
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="mt-1" checked={f.traderConsent} onChange={(e) => set("traderConsent", e.target.checked)} disabled={!enabled} />
          <span>لو التاجر مسجّل (مش خفيف): أؤكد إنه وافق إن سعره يتسجّل بالنيابة عنه{f.display === "MONTRA" ? " ويتباع باسم مونترا" : ""}.</span>
        </label>
        <div className="sm:col-span-2"><Button onClick={submit} disabled={!enabled || saving}>إضافة العرض</Button></div>
      </div>
    </Section>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label>{children}</div>;
}

function DealsSection() {
  const [filter, setFilter] = useState("ACTIVE");
  const deals = useAsync(() => marketCompleteAdmin.conciergeDeals(filter), [filter]);
  const { prompt, dialog } = usePrompt();
  const [busy, setBusy] = useState<string | null>(null);
  const move = async (d: ConciergeDealRow, status: "PICKED_UP" | "DELIVERED" | "CANCELLED") => {
    const note = await prompt({ title: STEP_AR[status], label: "ملاحظة (اختياري)", required: false });
    if (note === null) return;
    setBusy(d.id);
    try {
      await marketCompleteAdmin.updateConciergeDeal(d.id, { status, note: note || undefined });
      toast.success("اتحدّثت");
      deals.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Section title="صفقات عروض مونترا">
      <FilterTabs variant="segmented" value={filter} onChange={setFilter} options={[{ value: "ACTIVE", label: "شغّالة" }, { value: "DELIVERED", label: "اتسلّمت" }, { value: "CANCELLED", label: "ملغية" }]} />
      <div className="mt-4">
        {deals.error ? <ErrorState description={apiErrorText(deals.error)} onRetry={deals.reload} /> : !deals.data ? <LoadingState variant="list" count={4} /> : deals.data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">مفيش صفقات.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              {Object.entries(deals.data.totals).map(([c, t]) => `${c}: بيع ${t.sell} · تكلفة ${t.cost} · هامش ${t.margin} (${t.deals} صفقة)`).join(" — ") || "—"}
            </p>
            <ResponsiveTable
              data={deals.data.items}
              getRowKey={(d) => d.id}
              columns={[
                { key: "r", header: "الطلب", mobile: "title", cell: (d) => `${d.reference ?? "—"} · ${d.title ?? ""}` },
                { key: "c", header: "العميل", mobile: "subtitle", cell: (d) => <span dir="ltr">{d.customer?.name ?? "—"} {d.customer?.phone ?? ""}</span> },
                { key: "t", header: "المورّد", cell: (d) => d.trader ? <span>{d.trader.companyName} <span dir="ltr">{d.trader.phone ?? ""}</span></span> : "—" },
                { key: "m", header: "تكلفة / بيع / هامش", cell: (d) => `${fmt(d.costAmount, d.currency)} / ${fmt(d.sellAmount, d.currency)} / ${fmt(d.marginAmount, d.currency)}` },
                { key: "s", header: "التسليم", mobile: "badge", cell: (d) => d.fulfilmentStatus ? <StatusBadge status={d.fulfilmentStatus} label={FULFILMENT_AR[d.fulfilmentStatus as FulfilmentStatus]} /> : "—" },
                { key: "u", header: "آخر تحديث", cell: (d) => <DateText value={d.fulfilmentUpdatedAt ?? d.answeredAt} /> },
                { key: "a", header: "", cell: (d) => (
                  <div className="flex flex-wrap gap-2">
                    {(NEXT[d.fulfilmentStatus ?? ""] ?? []).map((s) => (
                      <Button key={s} size="sm" variant={s === "CANCELLED" ? "outline" : "default"} disabled={busy === d.id} onClick={() => move(d, s)}>{STEP_AR[s]}</Button>
                    ))}
                  </div>
                ) },
              ]}
            />
          </>
        )}
      </div>
      {dialog}
    </Section>
  );
}

function ReportSection() {
  const report = useAsync(() => marketCompleteAdmin.conciergeReport({ weeks: 12 }), []);
  return (
    <Section title="نسبة العروض اللي اتسجّلت يدويًا (CONCIERGE) من كل العروض">
      {report.error ? <ErrorState description={apiErrorText(report.error)} onRetry={report.reload} /> : !report.data ? <LoadingState variant="list" count={4} /> : (
        <>
          <ResponsiveTable
            data={report.data.weeks}
            getRowKey={(w) => w.week}
            columns={[
              { key: "w", header: "الأسبوع (يبدأ)", mobile: "title", cell: (w) => <span dir="ltr">{w.week}</span> },
              { key: "o", header: "كل العروض", cell: (w) => w.offers },
              { key: "c", header: "يدوي", cell: (w) => w.concierge },
              { key: "m", header: "باسم مونترا", cell: (w) => w.montra },
              { key: "p", header: "النسبة", mobile: "badge", cell: (w) => `${w.sharePercent}%` },
            ]}
          />
          <p className="mt-3 text-sm text-muted-foreground">
            {Object.entries(report.data.margin).map(([c, t]) => `${c}: مبيعات ${t.sell} · هامش ${t.margin} (${t.deals} صفقة)`).join(" — ") || "مفيش صفقات بهامش لسه."}
          </p>
        </>
      )}
    </Section>
  );
}
