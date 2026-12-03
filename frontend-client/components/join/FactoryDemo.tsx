"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  Ruler,
  Truck,
  User,
  Wallet,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { parseTypedNumber } from "@/lib/join/digits";
import {
  SAMPLE_CABIN,
  cabinAreas,
  computeCabinPrice,
  depositFor,
  settleDeposit,
  type CabinDesign,
  type FactoryMaterial,
  type MaterialGroup,
} from "@/lib/join/demo-math";
import { DemoFrame } from "./DemoFrame";
import { DemoStatus, ToggleSwitch, WhatsAppBubble, useJoinFormat } from "./shared";
import { StatusTimeline } from "./StatusTimeline";

/** Sample materials — generic names, not any factory's real list. */
const MATERIALS: Array<{
  id: string;
  group: MaterialGroup;
  ar: string;
  en: string;
  offered: boolean;
  price: string;
}> = [
  { id: "steel304", group: "WALL", ar: "استانلس مصنفر 304", en: "Brushed stainless 304", offered: true, price: "3200" },
  { id: "hpl", group: "WALL", ar: "قشرة خشب HPL", en: "HPL wood veneer", offered: true, price: "1800" },
  { id: "carrara", group: "FLOOR", ar: "رخام كرارة", en: "Carrara marble", offered: true, price: "2200" },
  { id: "granite", group: "FLOOR", ar: "جرانيت", en: "Granite", offered: true, price: "" },
  { id: "ledSteel", group: "CEILING", ar: "استانلس بإطار LED", en: "Stainless with LED frame", offered: true, price: "4500" },
  { id: "centerSteel", group: "DOOR", ar: "فتح مركزي استانلس", en: "Centre-opening stainless", offered: true, price: "18000" },
];

/** The sample customer design the preview prices. Granite starts unpriced on purpose. */
const SAMPLE_DESIGN: CabinDesign = {
  ...SAMPLE_CABIN,
  materials: { WALL: "steel304", FLOOR: "granite", CEILING: "ledSteel", DOOR: "centerSteel" },
};

/** Demo rates: deposit is illustrative; commission is the real cabin rate (4%, docs/MONEY.md). */
const DEMO_DEPOSIT_RATE = 0.3;
const DEMO_COMMISSION_RATE = 0.04; // cabin commission (docs/MONEY.md)

const CABIN_REF = "CAB-31064";
const TRANSFER_REF = "INSTA-77420";
const OFFER_WINDOW_S = 24 * 3600;

type OfferState = "PENDING" | "ACCEPTED" | "SHIPPED" | "DELIVERED" | "DECLINED";

export function FactoryDemo() {
  const { L, money, num, locale } = useJoinFormat();
  const [step, setStep] = useState(0);

  // (a) price list
  const [basePrice, setBasePrice] = useState("85000");
  const [extraDoorPrice, setExtraDoorPrice] = useState("15000");
  const [materials, setMaterials] = useState(() => MATERIALS.map((m) => ({ ...m })));

  // (b) offer
  const [offerOpen, setOfferOpen] = useState(false);
  const [offer, setOffer] = useState<OfferState>("PENDING");
  const [secondsLeft, setSecondsLeft] = useState(OFFER_WINDOW_S - 7 * 60);

  // (c) settlement
  const [settled, setSettled] = useState(false);

  const groupLabel: Record<MaterialGroup, string> = {
    WALL: L("حوائط", "Walls"),
    FLOOR: L("أرضية", "Floor"),
    CEILING: L("سقف", "Ceiling"),
    DOOR: L("باب", "Door"),
  };
  const matName = (id: string) => {
    const m = MATERIALS.find((x) => x.id === id);
    return m ? (locale === "ar" ? m.ar : m.en) : id;
  };

  const parsedMaterials: FactoryMaterial[] = materials.map((m) => ({
    id: m.id,
    group: m.group,
    offered: m.offered,
    price: parseTypedNumber(m.price),
  }));
  const price = computeCabinPrice({
    basePrice: parseTypedNumber(basePrice),
    extraDoorPrice: parseTypedNumber(extraDoorPrice),
    materials: parsedMaterials,
    design: SAMPLE_DESIGN,
  });
  const areas = cabinAreas(SAMPLE_DESIGN);
  const deposit = depositFor(price.total, DEMO_DEPOSIT_RATE);
  const settlement = settleDeposit(deposit, DEMO_COMMISSION_RATE);

  // Offer countdown — only ticks while the offer is open and undecided.
  const ticking = step === 1 && offerOpen && offer === "PENDING";
  useEffect(() => {
    if (!ticking) return;
    const t = window.setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [ticking]);
  const hh = String(Math.floor(secondsLeft / 3600)).padStart(2, "0");
  const mm = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  const updateMaterial = (id: string, patch: Partial<(typeof materials)[number]>) =>
    setMaterials((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const steps = [
    { id: "prices", label: L("قايمة أسعارك", "Your price list") },
    { id: "offer", label: L("عرض تصنيع", "Build offer") },
    { id: "settle", label: L("التسوية", "Settlement") },
  ];

  const lineLabel = (key: string, materialId?: string) => {
    if (key === "BASE") return L("السعر الأساسي", "Base price");
    if (key === "EXTRA_DOORS") return L("أبواب إضافية", "Extra doors");
    return `${groupLabel[key as MaterialGroup]} — ${matName(materialId ?? "")}`;
  };
  const unitLabel = (key: string) =>
    key === "DOOR" || key === "EXTRA_DOORS" ? L("باب", "door") : L("م²", "m²");

  const offerStageIndex = { PENDING: 0, ACCEPTED: 1, SHIPPED: 2, DELIVERED: 4, DECLINED: 0 }[offer];

  const priceInputClass =
    "h-9 w-full min-w-0 rounded-md border border-input bg-card px-2 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

  return (
    <DemoFrame
      title={L("بوابة مصانع الكبائن — مونترا", "Montra cabin-factory portal")}
      steps={steps}
      step={step}
      onStepChange={setStep}
    >
      {step === 0 && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="min-w-0 space-y-4">
            <div>
              <h3 className="font-semibold">{L("قايمة أسعارك", "Your price list")}</h3>
              <p className="text-sm text-muted-foreground">
                {L(
                  "اكتب أسعارك وفعّل الخامات اللي بتقدّمها — سعر الكابينة النموذجية بيتحسب على طول.",
                  "Type your prices and switch on the materials you offer — the sample cabin re-prices instantly."
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="block text-xs font-medium">{L("السعر الأساسي (ج.م)", "Base price (EGP)")}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  className={priceInputClass}
                />
              </label>
              <label className="space-y-1.5">
                <span className="block text-xs font-medium">{L("سعر الباب الإضافي", "Per extra door")}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={extraDoorPrice}
                  onChange={(e) => setExtraDoorPrice(e.target.value)}
                  className={priceInputClass}
                />
              </label>
            </div>

            {/* Phones: the full preview sits below the list, so keep the live total in sight here too. */}
            <p className="flex flex-wrap items-baseline justify-between gap-2 rounded-md bg-accent/40 px-3 py-2 text-sm lg:hidden">
              <span>{L("سعر الكابينة النموذجية دلوقتي", "Sample cabin price now")}</span>
              <span className="font-bold tabular-nums">{money(price.total)}</span>
            </p>

            <div className="space-y-3">
              {(["WALL", "FLOOR", "CEILING", "DOOR"] as MaterialGroup[]).map((group) => (
                <fieldset key={group} className="rounded-lg border border-border">
                  <legend className="ms-3 px-1 text-xs font-semibold text-muted-foreground">{groupLabel[group]}</legend>
                  <ul className="divide-y divide-border">
                    {materials
                      .filter((m) => m.group === group)
                      .map((m) => {
                        const inSample = SAMPLE_DESIGN.materials[group] === m.id;
                        const name = locale === "ar" ? m.ar : m.en;
                        return (
                          <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                            <div className="min-w-0 flex-1 basis-40">
                              <p className="text-sm font-medium leading-snug">{name}</p>
                              {inSample && (
                                <p className="text-[11px] text-primary">{L("في التصميم النموذجي", "In the sample design")}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-muted-foreground">{L("بقدّمها", "I offer it")}</span>
                              <ToggleSwitch
                                checked={m.offered}
                                onChange={(v) => updateMaterial(m.id, { offered: v })}
                                label={`${L("بقدّم", "I offer")} ${name}`}
                              />
                            </div>
                            <label className="flex w-36 items-center gap-1.5">
                              <input
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={m.price}
                                disabled={!m.offered}
                                placeholder="—"
                                onChange={(e) => updateMaterial(m.id, { price: e.target.value })}
                                aria-label={`${L("سعر", "Price of")} ${name}`}
                                className={priceInputClass}
                              />
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {group === "DOOR" ? L("للباب", "/door") : L("للمتر²", "/m²")}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                  </ul>
                </fieldset>
              ))}
            </div>
          </div>

          {/* Live preview */}
          <aside
            aria-label={L("سعر كابينة نموذجية", "Sample cabin price")}
            className="h-fit min-w-0 space-y-3 rounded-lg border border-primary/30 bg-accent/30 p-3 sm:p-4 lg:sticky lg:top-4"
          >
            <div>
              <h4 className="font-semibold">{L("سعر كابينة نموذجية", "Sample cabin price")}</h4>
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Ruler className="size-3.5" aria-hidden />
                <span dir="ltr">1400 × 1100 × 2200 mm</span> · {L("باب واحد", "1 door")}
              </p>
            </div>
            <ul className="space-y-1.5 text-xs">
              {price.lines.map((l) => (
                <li key={l.key} className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    {lineLabel(l.key, l.materialId)}
                    {l.key !== "BASE" && (
                      <span className="block text-muted-foreground">
                        {num(l.qty)} {unitLabel(l.key)} × {money(l.unitPrice)}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 tabular-nums">{money(l.amount)}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-baseline justify-between gap-2 border-t border-border pt-2">
              <span className="text-sm font-semibold">{L("الإجمالي", "Total")}</span>
              <span className="text-lg font-bold tabular-nums" aria-live="polite">
                {money(price.total)}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {L(
                `المساحات: حوائط ${num(areas.wall)} م² · أرضية ${num(areas.floor)} م² · سقف ${num(areas.ceiling)} م²`,
                `Areas: walls ${num(areas.wall)} m² · floor ${num(areas.floor)} m² · ceiling ${num(areas.ceiling)} m²`
              )}
            </p>
            {price.missing.length > 0 ? (
              <DemoStatus tone="warning">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {L("خامات في التصميم ناقصها سعر:", "Chosen materials missing a price:")}{" "}
                  {price.missing
                    .map((m) =>
                      `${matName(m.materialId)} (${
                        m.reason === "NOT_OFFERED" ? L("مش متفعّلة", "not offered") : L("من غير سعر", "no price")
                      })`
                    )
                    .join("، ")}
                </span>
              </DemoStatus>
            ) : (
              <DemoStatus>
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                {L("كل خامات التصميم متسعّرة — العميل يقدر يطلبها.", "Every chosen material is priced — customers can order it.")}
              </DemoStatus>
            )}
          </aside>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <WhatsAppBubble
            time="09:15"
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                onClick={() => setOfferOpen(true)}
                aria-expanded={offerOpen}
              >
                <ExternalLink aria-hidden />
                {L("افتح العرض", "Open the offer")}
              </Button>
            }
          >
            <p className="font-semibold">🔔 {L("طلب تصنيع كابينة جديد", "New cabin build request")}</p>
            <p className="mt-1 text-muted-foreground">
              {L(
                `عندك طلب ${CABIN_REF} في انتظار الموافقة. لو مردتش خلال 24 ساعة هيتحوّل لمصنع تاني.`,
                `Request ${CABIN_REF} is waiting for your answer. If you don't reply within 24 hours it moves to another factory.`
              )}
            </p>
          </WhatsAppBubble>

          {offerOpen && (
            <div className="space-y-4 rounded-lg border border-border bg-card p-3 shadow-sm sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">
                  {L("عرض تصنيع", "Build offer")} <span dir="ltr">{CABIN_REF}</span>
                </h3>
                {offer === "PENDING" && (
                  <Badge variant="warning">
                    <Clock aria-hidden />
                    <span dir="ltr" className="tabular-nums" aria-label={L("الوقت المتبقي", "Time left")}>
                      {hh}:{mm}:{ss}
                    </span>
                  </Badge>
                )}
                {offer === "DECLINED" && <Badge variant="secondary">{L("اعتذرت", "Declined")}</Badge>}
                {(offer === "ACCEPTED" || offer === "SHIPPED") && <Badge variant="info">{L("قيد التنفيذ", "In progress")}</Badge>}
                {offer === "DELIVERED" && <Badge variant="success">{L("اتسلّمت", "Delivered")}</Badge>}
              </div>

              <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">{L("المقاسات", "Dimensions")}</dt>
                  <dd>
                    <span dir="ltr">1400 × 1100 × 2200 mm</span> · {L("باب واحد", "1 door")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{L("الخامات", "Materials")}</dt>
                  <dd>
                    {(["WALL", "FLOOR", "CEILING", "DOOR"] as MaterialGroup[])
                      .map((g) => `${groupLabel[g]}: ${matName(SAMPLE_DESIGN.materials[g])}`)
                      .join(" · ")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{L("سعرك (من قايمة أسعارك)", "Your price (from your list)")}</dt>
                  <dd className="font-semibold">{money(price.total)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{L("العربون", "Deposit")}</dt>
                  <dd className="inline-flex items-center gap-1.5">
                    <Lock className="size-3.5 text-success" aria-hidden />
                    {money(deposit)} {L("— محجوز عند المنصة", "— held by the platform")}
                  </dd>
                </div>
              </dl>
              {!price.complete && (
                <p className="text-xs text-warning">
                  {L(
                    "ملحوظة: فيه خامات من غير سعر في قايمتك — في الحقيقة العميل مش هيقدر يختارها لحد ما تسعّرها.",
                    "Note: some materials in your list have no price — real customers can't pick them until you price them."
                  )}
                </p>
              )}

              {offer === "PENDING" && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="success" onClick={() => setOffer("ACCEPTED")}>
                    <CheckCircle2 aria-hidden />
                    {L("اقبل العرض", "Accept offer")}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setOffer("DECLINED")}>
                    <XCircle aria-hidden />
                    {L("اعتذر", "Decline")}
                  </Button>
                </div>
              )}

              {offer === "DECLINED" && (
                <div className="space-y-2">
                  <DemoStatus tone="info">
                    {L(
                      "تمام — الطلب هيتحوّل لمصنع تاني، ومفيش أي غرامة.",
                      "No problem — the request moves to another factory, with no penalty."
                    )}
                  </DemoStatus>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setOffer("PENDING")}>
                    {L("جرّب تاني واقبل العرض", "Try again and accept")}
                  </Button>
                </div>
              )}

              {offer !== "PENDING" && offer !== "DECLINED" && (
                <>
                  <div className="rounded-md border border-border bg-surface p-3 text-sm">
                    <p className="mb-2 inline-flex items-center gap-1.5 font-semibold">
                      <User className="size-4" aria-hidden />
                      {L("بيانات التسليم (تجريبية)", "Delivery details (sample)")}
                    </p>
                    <ul className="space-y-1 text-muted-foreground">
                      <li>{L("العميل: أ. محمد — عميل تجريبي", "Customer: Mr. Mohamed — sample customer")}</li>
                      <li>{L("العنوان: التجمع الخامس، القاهرة", "Address: Fifth Settlement, Cairo")}</li>
                      <li>
                        {L("الموبايل:", "Mobile:")} <span dir="ltr">010 0000 0000</span>
                      </li>
                    </ul>
                  </div>
                  <StatusTimeline
                    current={offerStageIndex}
                    items={[
                      L("في انتظار موافقتك", "Awaiting your answer"),
                      L("بتتصنّع", "In production"),
                      L("اتشحنت", "Shipped"),
                      L("اتسلّمت للعميل", "Delivered"),
                    ]}
                  />
                  {offer === "ACCEPTED" && (
                    <Button type="button" onClick={() => setOffer("SHIPPED")}>
                      <Truck aria-hidden />
                      {L("اتشحنت", "Mark shipped")}
                    </Button>
                  )}
                  {offer === "SHIPPED" && (
                    <Button type="button" variant="success" onClick={() => setOffer("DELIVERED")}>
                      <CheckCircle2 aria-hidden />
                      {L("اتسلّمت للعميل", "Delivered to customer")}
                    </Button>
                  )}
                  {offer === "DELIVERED" && (
                    <div className="flex flex-wrap items-center gap-3">
                      <DemoStatus>
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {L("الكابينة اتسلّمت — العربون جاهز للتسوية.", "Cabin delivered — the deposit is ready to settle.")}
                      </DemoStatus>
                      <Button type="button" variant="outline" size="sm" onClick={() => setStep(2)}>
                        {L("روح للتسوية", "Go to settlement")}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-surface p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-success-soft text-success">
                <Lock className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">
                  {L("عربون محجوز عند المنصة", "Deposit held by the platform")} · <span dir="ltr">{CABIN_REF}</span>
                </p>
                <p className="text-xl font-bold">{settled ? L("حسابك متسوّي", "Fully settled") : money(deposit)}</p>
              </div>
            </div>
          </div>

          {!settled && offer !== "DELIVERED" && (
            <p className="text-xs text-muted-foreground">
              {L(
                "في الحقيقة التسوية بتحصل بعد ما التسليم يتأكد — هنا بنفترض إن الكابينة اتسلّمت.",
                "In reality settlement happens once delivery is confirmed — here we assume the cabin was delivered."
              )}
            </p>
          )}

          {!settled ? (
            <div className="space-y-2">
              <Button type="button" onClick={() => setSettled(true)}>
                <Wallet aria-hidden />
                {L("تسوية العربون", "Settle the deposit")}
              </Button>
              <p className="text-xs text-muted-foreground">
                {L(
                  "الزرار ده بيمثّل فريق مونترا وهو بيسوّي العربون ويحوّلك صافي مستحقك.",
                  "This button stands in for the Montra team settling the deposit and sending you the net amount."
                )}
              </p>
            </div>
          ) : (
            <>
              <dl className="space-y-1.5 rounded-lg border border-border p-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt>{L("العربون", "Deposit")}</dt>
                  <dd className="tabular-nums">{money(settlement.deposit)}</dd>
                </div>
                <div className="flex justify-between gap-3 text-muted-foreground">
                  <dt>
                    {L("عمولة المنصة", "Platform commission")}{" "}
                    <span className="text-[11px]">({num(DEMO_COMMISSION_RATE * 100)}%)</span>
                  </dt>
                  <dd className="tabular-nums">−{money(settlement.commission)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-border pt-1.5 font-semibold">
                  <dt>{L("صافي ليك", "Net to you")}</dt>
                  <dd className="text-success tabular-nums">{money(settlement.net)}</dd>
                </div>
              </dl>
              <div className="overflow-hidden rounded-lg border border-border">
                <p className="bg-surface px-3 py-2 text-xs font-semibold text-muted-foreground">{L("كشف الحساب", "Ledger")}</p>
                <ul className="divide-y divide-border text-sm">
                  <li className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <span className="min-w-0">
                      {L("تحويل ليك — مرجع", "Transfer to you — ref")} <span dir="ltr">{TRANSFER_REF}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{money(settlement.net)}</span>
                  </li>
                </ul>
              </div>
              <DemoStatus>
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                {L("حسابك متسوّي.", "All settled.")}
              </DemoStatus>
              <p className="text-xs text-muted-foreground">
                {L(
                  `عمولة الكبائن الحالية ${num(DEMO_COMMISSION_RATE * 100)}%، والأرقام هنا للتوضيح فقط.`,
                  `The current cabin commission is ${num(DEMO_COMMISSION_RATE * 100)}%; the numbers here are only illustrative.`
                )}
              </p>
            </>
          )}
        </div>
      )}
    </DemoFrame>
  );
}
