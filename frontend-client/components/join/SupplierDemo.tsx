"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  PackageCheck,
  Truck,
  Upload,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  applySheetReview,
  orderPayout,
  reviewPriceSheet,
  type SheetDraft,
  type SheetReviewRow,
  type SheetRow,
} from "@/lib/join/demo-math";
import { DemoFrame } from "./DemoFrame";
import { DemoStatus, WhatsAppBubble, useJoinFormat } from "./shared";
import { StatusTimeline } from "./StatusTimeline";

/** Sample parts — generic catalog items, no real supplier data. */
const PARTS = [
  { id: "motor", ar: "موتور باب VVVF", en: "VVVF door motor", price: 8500, stock: 6 },
  { id: "lock", ar: "كالون باب أوتوماتيك", en: "Automatic door lock", price: 1450, stock: 20 },
  { id: "display", ar: "شاشة مؤشر الدور LED", en: "LED floor indicator display", price: 950, stock: 15 },
  { id: "cable", ar: "كابل متحرك 24 سلك (متر)", en: "24-core travelling cable (per metre)", price: 120, stock: 300 },
] as const;

/** The sample order assigned to the supplier: part id → quantity. */
const ORDER_LINES = [
  { id: "lock", qty: 2 },
  { id: "display", qty: 1 },
] as const;

const ORDER_REF = "ORD-24817";
const TRANSFER_REF = "INSTA-58213";

type OrderStage = "ASSIGNED" | "PREPARING" | "SHIPPED" | "DELIVERED";
type ShipSize = "SMALL" | "MEDIUM" | "LARGE";

const initialSheet: SheetRow[] = PARTS.map((p) => ({ id: p.id, price: p.price, stock: p.stock }));
const draftsFrom = (rows: SheetRow[]): Record<string, SheetDraft> =>
  Object.fromEntries(rows.map((r) => [r.id, { price: String(r.price), stock: String(r.stock) }]));

export function SupplierDemo() {
  const { L, money, num, locale } = useJoinFormat();
  const [step, setStep] = useState(0);

  // (a) price sheet
  const [sheet, setSheet] = useState<SheetRow[]>(initialSheet);
  const [drafts, setDrafts] = useState<Record<string, SheetDraft>>(() => draftsFrom(initialSheet));
  const [review, setReview] = useState<SheetReviewRow[] | null>(null);
  const [approved, setApproved] = useState<Set<string>>(new Set());
  const [invalidIds, setInvalidIds] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  // (b) order
  const [orderOpen, setOrderOpen] = useState(false);
  const [stage, setStage] = useState<OrderStage>("ASSIGNED");
  const [shipSize, setShipSize] = useState<ShipSize | null>(null);

  // (c) settlement
  const [transferred, setTransferred] = useState(false);

  const name = (id: string) => {
    const p = PARTS.find((x) => x.id === id);
    return p ? (locale === "ar" ? p.ar : p.en) : id;
  };
  const priceOf = (id: string) => sheet.find((r) => r.id === id)?.price ?? 0;
  const orderLines = ORDER_LINES.map((l) => ({ ...l, unitPrice: priceOf(l.id) }));
  const payout = orderPayout(orderLines);

  const editCell = (id: string, field: keyof SheetDraft, value: string) => {
    setDrafts((d) => ({ ...d, [id]: { ...d[id], [field]: value } }));
    setSaved(false);
    setInvalidIds((ids) => ids.filter((x) => x !== id));
  };

  const upload = () => {
    const result = reviewPriceSheet(sheet, drafts);
    setSaved(false);
    if (!result.ok) {
      setInvalidIds(result.invalidIds);
      setReview(null);
      return;
    }
    setInvalidIds([]);
    setReview(result.rows);
    setApproved(new Set(result.rows.filter((r) => r.changed).map((r) => r.id)));
  };

  const approve = () => {
    if (!review) return;
    const next = applySheetReview(sheet, review, approved);
    setSheet(next);
    setDrafts(draftsFrom(next));
    setReview(null);
    setSaved(true);
  };

  const steps = [
    { id: "sheet", label: L("شيت الأسعار", "Price sheet") },
    { id: "order", label: L("طلب جديد", "New order") },
    { id: "settle", label: L("التسوية", "Settlement") },
  ];

  const sizeLabel: Record<ShipSize, string> = {
    SMALL: L("صغيرة", "Small"),
    MEDIUM: L("متوسطة", "Medium"),
    LARGE: L("كبيرة", "Large"),
  };

  const stageIndex = ["ASSIGNED", "PREPARING", "SHIPPED", "DELIVERED"].indexOf(stage);

  return (
    <DemoFrame
      title={L("بوابة التجار — مثال على طلب من المتجر", "Montra trader portal — a store order example")}
      steps={steps}
      step={step}
      onStepChange={setStep}
    >
      {step === 0 && (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-success-soft text-success">
              <FileSpreadsheet className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h3 className="font-semibold">{L("شيت الأسعار", "Price sheet")}</h3>
              <p className="text-sm text-muted-foreground">
                {L(
                  "عدّل السعر أو المخزون في أي صف (يمكنك الكتابة بالأرقام العربية) ثم اضغط «ارفع الشيت».",
                  "Edit any price or stock cell (Arabic digits work too), then press “Upload sheet”."
                )}
              </p>
            </div>
          </div>

          <div role="table" aria-label={L("شيت الأسعار", "Price sheet")} className="overflow-hidden rounded-lg border border-border">
            <div role="rowgroup">
              <div
                role="row"
                className="grid grid-cols-[minmax(0,1fr)_5.5rem_4.25rem] gap-2 bg-surface px-2.5 py-2 text-xs font-semibold text-muted-foreground sm:grid-cols-[minmax(0,1fr)_8rem_6rem] sm:px-3"
              >
                <span role="columnheader">{L("القطعة", "Part")}</span>
                <span role="columnheader">{L("السعر (ج.م)", "Price (EGP)")}</span>
                <span role="columnheader">{L("المخزون", "Stock")}</span>
              </div>
            </div>
            <div role="rowgroup">
              {sheet.map((row) => {
                const invalid = invalidIds.includes(row.id);
                const d = drafts[row.id];
                return (
                  <div
                    role="row"
                    key={row.id}
                    className={cn(
                      "grid grid-cols-[minmax(0,1fr)_5.5rem_4.25rem] items-center gap-2 border-t border-border px-2.5 py-2 sm:grid-cols-[minmax(0,1fr)_8rem_6rem] sm:px-3",
                      invalid && "bg-destructive-soft"
                    )}
                  >
                    <span role="cell" className="text-xs font-medium leading-snug sm:text-sm">
                      {name(row.id)}
                    </span>
                    <span role="cell">
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={d.price}
                        onChange={(e) => editCell(row.id, "price", e.target.value)}
                        aria-label={`${L("سعر", "Price of")} ${name(row.id)}`}
                        aria-invalid={invalid || undefined}
                        className="h-9 w-full min-w-0 rounded-md border border-input bg-card px-2 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive"
                      />
                    </span>
                    <span role="cell">
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={d.stock}
                        onChange={(e) => editCell(row.id, "stock", e.target.value)}
                        aria-label={`${L("مخزون", "Stock of")} ${name(row.id)}`}
                        aria-invalid={invalid || undefined}
                        className="h-9 w-full min-w-0 rounded-md border border-input bg-card px-2 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive"
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {invalidIds.length > 0 && (
            <DemoStatus tone="warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {L(
                "توجد خانات ليست أرقامًا صحيحة (يجب أن يكون السعر أكبر من صفر والمخزون رقمًا صحيحًا) — صحّحها وارفع الملف مرة أخرى.",
                "Some cells aren't valid numbers (price must be above zero, stock a whole number) — fix them and upload again."
              )}
            </DemoStatus>
          )}

          {!review && (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={upload}>
                <Upload aria-hidden />
                {L("ارفع الشيت", "Upload sheet")}
              </Button>
              {saved && (
                <DemoStatus>
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {L("تم تحديث الأسعار", "Prices updated")}
                </DemoStatus>
              )}
            </div>
          )}

          {review && (
            <section
              aria-label={L("مراجعة الشيت", "Sheet review")}
              className="space-y-3 rounded-lg border border-primary/30 bg-accent/30 p-3 sm:p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-semibold">{L("راجع قبل أن تعتمد", "Review before applying")}</h4>
                <p className="text-xs text-muted-foreground">
                  {L(
                    `${num(review.filter((r) => r.changed).length)} صف به تغيير`,
                    `${num(review.filter((r) => r.changed).length)} row(s) changed`
                  )}
                </p>
              </div>
              <ul className="space-y-2">
                {review.map((r) => (
                  <li
                    key={r.id}
                    className={cn(
                      "flex items-start gap-3 rounded-md border border-border bg-card p-2.5",
                      !r.changed && "opacity-70"
                    )}
                  >
                    <Checkbox
                      id={`rev-${r.id}`}
                      className="mt-0.5"
                      disabled={!r.changed}
                      checked={r.changed && approved.has(r.id)}
                      onCheckedChange={(v) =>
                        setApproved((prev) => {
                          const next = new Set(prev);
                          if (v === true) next.add(r.id);
                          else next.delete(r.id);
                          return next;
                        })
                      }
                      aria-label={`${L("اعتمد", "Apply")} ${name(r.id)}`}
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label htmlFor={`rev-${r.id}`} className="text-sm font-medium">
                          {name(r.id)}
                        </label>
                        {r.changed ? (
                          <Badge variant="info">{L("تحديث", "Update")}</Badge>
                        ) : (
                          <Badge variant="secondary">{L("بدون تغيير", "No change")}</Badge>
                        )}
                        {r.bigJump && (
                          <Badge variant="warning">
                            <AlertTriangle aria-hidden />
                            {L("فرق كبير عن السوق", "Far from market")}
                          </Badge>
                        )}
                      </div>
                      {r.changed && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                          {r.priceChanged && (
                            <span>
                              <span className="font-semibold text-foreground">{money(r.newPrice)}</span>{" "}
                              <span className="text-muted-foreground">
                                ({L("الآن", "now")}: {money(r.oldPrice)})
                              </span>
                            </span>
                          )}
                          {r.stockChanged && (
                            <span>
                              <span className="font-semibold text-foreground">
                                {L("مخزون", "Stock")} {num(r.newStock)}
                              </span>{" "}
                              <span className="text-muted-foreground">
                                ({L("الآن", "now")}: {num(r.oldStock)})
                              </span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {review.every((r) => !r.changed) && (
                <p className="text-sm text-muted-foreground">
                  {L(
                    "لا يوجد أي تغيير في الشيت — جرّب تعديل سعر (مثلًا ارفع سعر الموتور 50% وشاهد التنبيه).",
                    "Nothing changed — try editing a price (e.g. raise the motor by 50% to see the warning)."
                  )}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="success" onClick={approve} disabled={approved.size === 0}>
                  <CheckCircle2 aria-hidden />
                  {L(`اعتمد ${num(approved.size)} صف`, `Apply ${num(approved.size)} row(s)`)}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setReview(null)}>
                  {L("إلغاء", "Cancel")}
                </Button>
              </div>
            </section>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <WhatsAppBubble
            time="10:42"
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                onClick={() => setOrderOpen(true)}
                aria-expanded={orderOpen}
              >
                <ExternalLink aria-hidden />
                {L("افتح الطلب في البوابة", "Open the order in the portal")}
              </Button>
            }
          >
            <p className="font-semibold">🔔 {L("طلب شراء جديد من المتجر", "New store purchase order")}</p>
            <p className="mt-1 text-muted-foreground">
              {L(
                `تم إسناد طلب جديد إليك ضمن الطلب رقم ${ORDER_REF}. جهّز الشحنة.`,
                `A new order has been assigned to you under order ${ORDER_REF}. Prepare the shipment.`
              )}
            </p>
          </WhatsAppBubble>

          {orderOpen && (
            <div className="space-y-4 rounded-lg border border-border bg-card p-3 shadow-sm sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">
                  {L("طلب", "Order")} <span dir="ltr">{ORDER_REF}</span>
                </h3>
                <Badge variant={stage === "DELIVERED" ? "success" : "info"}>
                  {stage === "DELIVERED"
                    ? L("سُلِّم", "Delivered")
                    : stage === "SHIPPED"
                      ? L("في الطريق", "On the way")
                      : L("يحتاج تجهيزًا", "To prepare")}
                </Badge>
              </div>
              <ul className="divide-y divide-border rounded-md border border-border text-sm">
                {orderLines.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="min-w-0">
                      {name(l.id)} <span className="text-muted-foreground">× {num(l.qty)}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">{money(l.qty * l.unitPrice)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <MapPin className="size-4" aria-hidden />
                  {L("التوصيل: مدينة نصر، القاهرة", "Delivery: Nasr City, Cairo")}
                </span>
                <span className="font-semibold">
                  {L("مستحقك", "Your payout")}: <span className="text-success">{money(payout)}</span>
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {L(
                  "في طلبات المتجر لا تظهر لك بيانات العميل، ومونترا تستلم منك الشحنة. أما طلبات عروض الأسعار فتتفق فيها مع العميل مباشرة بعد أن يكشف رقمك.",
                  "On store orders you don't see the customer's details and Montra collects the shipment from you. On quote requests you deal with the customer directly once they reveal your number."
                )}
              </p>

              <StatusTimeline
                current={stage === "DELIVERED" ? 4 : stageIndex}
                items={[
                  L("أُسند لك", "Assigned"),
                  L("يُجهَّز", "Preparing"),
                  shipSize ? `${L("شُحن", "Shipped")} · ${sizeLabel[shipSize]}` : L("شُحن", "Shipped"),
                  L("سُلِّم للعميل", "Delivered"),
                ]}
              />

              {stage === "ASSIGNED" && (
                <Button type="button" onClick={() => setStage("PREPARING")}>
                  <PackageCheck aria-hidden />
                  {L("جهّز واشحن", "Prepare & ship")}
                </Button>
              )}
              {stage === "PREPARING" && (
                <fieldset className="space-y-2">
                  <legend className="mb-2 text-sm font-medium">{L("حجم الشحنة", "Shipment size")}</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {(Object.keys(sizeLabel) as ShipSize[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={shipSize === s}
                        onClick={() => setShipSize(s)}
                        className={cn(
                          "h-10 rounded-md border text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          shipSize === s
                            ? "border-primary bg-accent text-accent-foreground"
                            : "border-border bg-card hover:bg-muted"
                        )}
                      >
                        {sizeLabel[s]}
                      </button>
                    ))}
                  </div>
                  <Button type="button" disabled={!shipSize} onClick={() => setStage("SHIPPED")}>
                    <Truck aria-hidden />
                    {L("أكّد الشحن", "Confirm shipment")}
                  </Button>
                </fieldset>
              )}
              {stage === "SHIPPED" && (
                <Button type="button" variant="success" onClick={() => setStage("DELIVERED")}>
                  <CheckCircle2 aria-hidden />
                  {L("سُلِّم للعميل", "Delivered to customer")}
                </Button>
              )}
              {stage === "DELIVERED" && (
                <div className="flex flex-wrap items-center gap-3">
                  <DemoStatus>
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {L("الطلب سُلِّم — مستحقك أُضيف لحسابك.", "Delivered — your payout was added to your balance.")}
                  </DemoStatus>
                  <Button type="button" variant="outline" size="sm" onClick={() => setStep(2)}>
                    {L("اذهب للتسوية", "Go to settlement")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-surface p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                <Wallet className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">{L("رصيدك مع المنصة", "Your balance with the platform")}</p>
                <p className="text-xl font-bold">
                  {transferred
                    ? L("حسابك متسوّي", "Fully settled")
                    : L(`المنصة عليها لك ${money(payout)}`, `The platform owes you ${money(payout)}`)}
                </p>
              </div>
            </div>
            {stage !== "DELIVERED" && !transferred && (
              <p className="mt-3 text-xs text-muted-foreground">
                {L(
                  "في الواقع يُحسب المستحق بعد تأكيد التسليم — هنا نفترض أن الطلب سُلِّم.",
                  "In reality the payout counts once delivery is confirmed — here we assume it was delivered."
                )}
              </p>
            )}
          </div>

          <div className="overflow-hidden rounded-lg border border-border">
            <p className="bg-surface px-3 py-2 text-xs font-semibold text-muted-foreground">
              {L("كشف الحساب", "Ledger")}
            </p>
            <ul className="divide-y divide-border text-sm">
              <li className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span className="min-w-0">
                  {L("مستحق طلب", "Payout for order")} <span dir="ltr">{ORDER_REF}</span>
                </span>
                <span className="shrink-0 font-semibold text-success tabular-nums">+{money(payout)}</span>
              </li>
              {transferred && (
                <li className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="min-w-0">
                    {L("تحويل لك — مرجع", "Transfer to you — ref")} <span dir="ltr">{TRANSFER_REF}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">−{money(payout)}</span>
                </li>
              )}
            </ul>
          </div>

          {transferred ? (
            <DemoStatus>
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              {L("حسابك متسوّي — التحويل وصلك على إنستاباي.", "All settled — the transfer reached you via InstaPay.")}
            </DemoStatus>
          ) : (
            <div className="space-y-2">
              <Button type="button" onClick={() => setTransferred(true)}>
                <Wallet aria-hidden />
                {L("سجّل تحويل المنصة", "Record the platform's transfer")}
              </Button>
              <p className="text-xs text-muted-foreground">
                {L(
                  "هذا الزر يمثّل فريق مونترا وهو يحوّل لك مستحقاتك بتحويل بنكي أو إنستاباي.",
                  "This button stands in for the Montra team sending your money by bank transfer or InstaPay."
                )}
              </p>
            </div>
          )}
        </div>
      )}
    </DemoFrame>
  );
}
