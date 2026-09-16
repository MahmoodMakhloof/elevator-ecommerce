"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { ArrowLeft, Banknote, Info, Loader2, Lock, Package, ShieldCheck, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { RoleGate } from "@/components/RoleGate";
import { useConfirm } from "@/components/portal";

const NEXT: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

const statusBadge: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "secondary",
  CONFIRMED: "default",
  SHIPPED: "default",
  DELIVERED: "default",
  CANCELLED: "destructive",
};

function swatchColor(name = ""): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 20%, 60%)`;
}

/** Minimal read-only top-view of the cabin footprint + door marks. */
function MiniPlan({ snap }: { snap: any }) {
  const d = snap?.dimensions;
  if (!d) return null;
  const VB = 220;
  const pad = 28;
  const scale = Math.min((VB - pad * 2) / d.widthMm, (VB - pad * 2) / d.depthMm);
  const w = d.widthMm * scale;
  const h = d.depthMm * scale;
  const ox = (VB - w) / 2;
  const oy = (VB - h) / 2;
  const doors: any[] = snap?.doorPlacements ?? [];
  return (
    <svg viewBox={`0 0 ${VB} ${VB}`} className="h-44 w-44">
      <rect x={ox} y={oy} width={w} height={h} className="fill-muted/40 stroke-foreground/60" strokeWidth={2} rx={2} />
      {doors.map((dr, i) => {
        const off = Math.min(dr.offsetMm, (dr.wall === "FRONT" || dr.wall === "BACK" ? d.widthMm : d.depthMm) - dr.widthMm) * scale;
        const wpx = dr.widthMm * scale;
        let x1 = ox, y1 = oy, x2 = ox, y2 = oy;
        if (dr.wall === "FRONT") { x1 = ox + off; y1 = oy + h; x2 = ox + off + wpx; y2 = oy + h; }
        else if (dr.wall === "BACK") { x1 = ox + off; y1 = oy; x2 = ox + off + wpx; y2 = oy; }
        else if (dr.wall === "LEFT") { x1 = ox; y1 = oy + off; x2 = ox; y2 = oy + off + wpx; }
        else { x1 = ox + w; y1 = oy + off; x2 = ox + w; y2 = oy + off + wpx; }
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-primary" strokeWidth={5} strokeLinecap="round" />;
      })}
    </svg>
  );
}

export default function CabinOrderDetailPage() {
  return (
    <RoleGate allow={["CABIN_MANUFACTURER"]}>
      <Inner />
    </RoleGate>
  );
}

function Inner() {
  const { confirm, confirmDialog } = useConfirm();
  const params = useParams();
  const id = params?.id as string;
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [order, setOrder] = useState<any | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => {
    apiClient.getCabinOrder(id).then(setOrder).catch(() => toast.error(L("فشل التحميل", "Failed to load")));
  };
  useEffect(() => { if (id) load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const advance = async (status: string) => {
    let reason: string | undefined;
    if (status === "CANCELLED") {
      // Cancelling the dialog must never cancel the order.
      const result = await confirm({
        title: L("إلغاء الطلب", "Cancel order"),
        description: L("متأكد إنك عايز تلغي الطلب ده؟", "Are you sure you want to cancel this order?"),
        reasonRequired: true,
        reasonLabel: L("سبب الإلغاء", "Cancellation reason"),
        confirmLabel: L("إلغاء الطلب", "Cancel order"),
        cancelLabel: L("رجوع", "Back"),
        tone: "destructive",
      });
      if (!result.confirmed) return;
      reason = result.reason;
    }
    setBusy(status);
    try {
      await apiClient.updateCabinOrderStatus(id, status, reason);
      toast.success(L("تم تحديث الحالة", "Status updated"));
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || L("فشل التحديث", "Update failed"));
    } finally {
      setBusy(null);
    }
  };

  const label = (s: string) =>
    ({ PENDING: L("قيد الانتظار", "Pending"), CONFIRMED: L("مؤكد", "Confirmed"), SHIPPED: L("تم الشحن", "Shipped"), DELIVERED: L("تم التسليم", "Delivered"), CANCELLED: L("ملغي", "Cancelled") }[s] ?? s);

  const depositLabel = (s: string) =>
    ({
      PENDING: L("بانتظار العربون", "Deposit pending"),
      RECEIPT_SUBMITTED: L("بانتظار مراجعة المنصة", "Awaiting platform review"),
      CONFIRMED: L("محجوز لدى المنصة", "Held by platform"),
      SETTLED: L("تمت التسوية", "Settled"),
      REFUNDED: L("تم الاسترداد", "Refunded"),
      FORFEITED: L("مصادَر", "Forfeited"),
      WAIVED: L("عربون معفى", "Deposit waived"),
    }[s] ?? s);

  const depositBadgeClass: Record<string, string> = {
    PENDING: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400",
    RECEIPT_SUBMITTED: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400",
    CONFIRMED: "border-green-300 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950/30 dark:text-green-400",
    SETTLED: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400",
    REFUNDED: "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-400",
    FORFEITED: "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400",
    WAIVED: "border-gray-300 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-900/30 dark:text-gray-400",
  };

  if (!order) return <p className="text-sm text-muted-foreground">{L("جارٍ التحميل…", "Loading…")}</p>;

  // Deposit gate: manufacturer can only advance PENDING -> CONFIRMED once the
  // platform has confirmed (or waived) the escrowed deposit.
  const dep = order.depositStatus as string | undefined;
  const depositRequired = !!dep && dep !== "NOT_REQUIRED";
  const depositCleared = !depositRequired || dep === "CONFIRMED" || dep === "WAIVED";
  const depositGated = order.status === "PENDING" && !depositCleared;

  const snap = order.configSnapshot ?? {};
  const legacySelections = Object.entries(snap.selections ?? {}).map(([group, option]: [string, any]) => ({ groupName: group, groupNameAr: group, optionName: option?.name, optionNameAr: option?.nameAr }));
  const designLines = snap.lines?.length ? snap.lines : legacySelections;
  const selRows: Array<[string, any]> = designLines.map((line: any) => [
    locale === "ar" ? line.groupNameAr || line.groupName : line.groupName,
    { name: line.optionName, nameAr: line.optionNameAr },
  ]);

  return (
    <>
      {confirmDialog}
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button asChild variant="ghost" size="sm">
          <Link href="/dashboard/cabin-orders">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            {L("رجوع", "Back")}
          </Link>
        </Button>
        <Badge variant={statusBadge[order.status] ?? "secondary"}>{label(order.status)}</Badge>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-xs text-muted-foreground">{L("رقم الطلب", "Order #")}</p>
          <p className="font-mono text-lg font-bold" dir="ltr">{order.orderNumber}</p>
        </div>
        <div className="flex items-center gap-2">
          <User className="h-4 w-4 text-muted-foreground" />
          <div>
            <p className="text-sm font-medium">{order.user?.name}</p>
            <p className="text-xs text-muted-foreground" dir="ltr">{order.user?.phone || order.user?.email}</p>
          </div>
        </div>
        <div className="text-end">
          <p className="text-xs text-muted-foreground">{L("الإجمالي", "Total")}</p>
          <p className="text-lg font-bold" dir="ltr">{order.total?.toLocaleString()} {order.currency}</p>
          <p className="text-xs text-muted-foreground" dir="ltr">
            {L("صافيك", "Your net")}: {order.manufacturerPrice?.toLocaleString()} {order.currency}
          </p>
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">{L("تفاصيل المستحقات", "Financial details")}</h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [L("مستحقات المصنع", "Manufacturer earnings"), Number(order.manufacturerPrice ?? 0)],
            [L("عمولة المنصة", "Platform margin"), order.manufacturerPrice != null ? Number(order.total) - Number(order.manufacturerPrice) : null],
            [(["CONFIRMED", "SETTLED"].includes(dep ?? "") ? L("العربون لدى المنصة", "Deposit held by platform") : L("العربون المطلوب", "Required deposit")), Number(order.depositAmount ?? 0)],
            [L("تحصيل من العميل عند التسليم", "Collect from customer on delivery"), Number(order.total) - (["CONFIRMED", "SETTLED"].includes(dep ?? "") ? Number(order.depositAmount ?? 0) : 0)],
          ].map(([title, amount]) => <div key={String(title)}><dt className="text-xs text-muted-foreground">{title}</dt><dd className="font-bold mt-1">{amount == null ? L("بعد قبول العرض", "After offer acceptance") : Number(amount).toLocaleString(locale === "ar" ? "ar-EG" : "en-EG", { maximumFractionDigits: 0 })} {amount != null && order.currency}</dd></div>)}
        </dl>
        {order.manufacturerPrice != null && <p className="text-sm text-muted-foreground">{L("نسبة المنصة من سعر العميل", "Platform share of customer price")}: {order.total > 0 ? Math.round((Number(order.total) - Number(order.manufacturerPrice)) / Number(order.total) * 100) : 0}%</p>}
      </Card>

      {/* deposit escrow — read-only; held & verified by the platform */}
      {depositRequired && (
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-primary/10 p-2">
                <Banknote className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm font-semibold">
                  {L("عربون محجوز لدى المنصة", "Deposit held in escrow")}
                  {order.depositPercent ? (
                    <span className="text-xs font-normal text-muted-foreground" dir="ltr"> ({order.depositPercent}%)</span>
                  ) : null}
                </p>
                <p className="text-sm font-bold" dir="ltr">
                  {(order.depositAmount ?? 0).toLocaleString()} {order.currency}
                </p>
              </div>
              <Badge variant="outline" className={depositBadgeClass[dep!] ?? ""}>
                {depositLabel(dep!)}
              </Badge>
            </div>
          </div>

          {/* escrow status message */}
          {(dep === "PENDING" || dep === "RECEIPT_SUBMITTED") && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {L(
                  "في انتظار تأكيد العربون من المنصة. لا يمكن بدء التصنيع حتى يتم تأكيد العربون.",
                  "Waiting for the platform to confirm the deposit. Manufacturing cannot start until the deposit is confirmed."
                )}
              </span>
            </div>
          )}
          {dep === "CONFIRMED" && (
            <div className="flex items-start gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950/30 dark:text-green-300">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{L("العربون محجوز لدى المنصة — يمكنك بدء التصنيع.", "Deposit secured by the platform — you can start manufacturing.")}</span>
            </div>
          )}
          {dep === "WAIVED" && (
            <div className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{L("تم إعفاء هذا الطلب من العربون — يمكنك بدء التصنيع.", "This order is exempt from a deposit — you can start manufacturing.")}</span>
            </div>
          )}
          {dep === "SETTLED" && (
            <div className="space-y-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {L("تمت تسوية العربون من قبل المنصة.", "The deposit has been settled by the platform.")}
                  {order.depositSettledAt ? (
                    <span className="text-emerald-700/80 dark:text-emerald-400/80" dir="ltr">
                      {" "}
                      ({new Date(order.depositSettledAt).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US")})
                    </span>
                  ) : null}
                </span>
              </div>
              {(() => {
                const deposit = Number(order.depositAmount ?? 0);
                const dues = Number(order.commissionAmount ?? 0);
                if (!deposit) return null;
                const payout = deposit - dues;
                return (
                  <dl className="grid grid-cols-1 gap-1 border-t border-emerald-200/60 pt-2 text-xs dark:border-emerald-800/60" dir="ltr">
                    <div className="flex items-center justify-between">
                      <dt>{L("العربون", "Deposit")}</dt>
                      <dd className="font-medium">{deposit.toLocaleString()} {order.currency}</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt>{L("مستحقات المنصة", "Platform dues")}</dt>
                      <dd className="font-medium">− {dues.toLocaleString()} {order.currency}</dd>
                    </div>
                    <div className="flex items-center justify-between border-t border-emerald-200/60 pt-1 font-semibold dark:border-emerald-800/60">
                      <dt>{L("صافي ما يُحوَّل إليك", "Net paid to you")}</dt>
                      <dd>{payout.toLocaleString()} {order.currency}</dd>
                    </div>
                  </dl>
                );
              })()}
            </div>
          )}
          {dep === "REFUNDED" && (
            <div className="flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-950/30 dark:text-blue-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{L("تم استرداد العربون للعميل من قبل المنصة.", "The deposit was refunded to the customer by the platform.")}</span>
            </div>
          )}
          {dep === "FORFEITED" && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{L("تمت مصادرة العربون من قبل المنصة.", "The deposit was forfeited by the platform.")}</span>
            </div>
          )}
        </Card>
      )}

      {/* status actions */}
      {NEXT[order.status]?.length > 0 && (
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{L("تحديث الحالة:", "Update status:")}</span>
            {NEXT[order.status].map((s) => {
              const blocked = s === "CONFIRMED" && depositGated;
              return (
                <Button
                  key={s}
                  size="sm"
                  variant={s === "CANCELLED" ? "destructive" : "default"}
                  disabled={!!busy || blocked}
                  onClick={() => advance(s)}
                >
                  {busy === s && <Loader2 className="h-4 w-4 animate-spin" />}
                  {blocked && <Lock className="h-3.5 w-3.5" />}
                  {label(s)}
                </Button>
              );
            })}
          </div>
          {depositGated && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {L(
                  "لا يمكنك بدء التصنيع (تأكيد الطلب) حتى تؤكد المنصة استلام العربون.",
                  "You cannot start manufacturing (confirm the order) until the platform confirms the deposit."
                )}
              </span>
            </div>
          )}
        </Card>
      )}

      {/* design summary */}
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <Package className="h-4 w-4 text-primary" />
          {L("تفاصيل التصميم", "Design details")}
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col items-center gap-2">
            <MiniPlan snap={snap} />
            <p className="text-sm font-medium" dir="ltr">
              {snap.dimensions?.widthMm} × {snap.dimensions?.depthMm} × {snap.dimensions?.heightMm} mm
            </p>
            <p className="text-xs text-muted-foreground">
              {(snap.doorPlacements ?? []).length} {L("باب", "door(s)")}
            </p>
          </div>
          <dl className="divide-y rounded-lg border">
            {selRows.map(([k, s]) => (
              <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="flex items-center gap-2 text-sm font-medium">
                  {s && <span className="h-4 w-4 rounded border" style={{ backgroundColor: swatchColor(s.name) }} />}
                  <span>{s ? (locale === "ar" && s.nameAr ? s.nameAr : s.name) : "—"}</span>
                  {s?.price ? <span className="text-xs text-muted-foreground" dir="ltr">+{s.price.toLocaleString()}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {order.notes && (
          <div className="mt-4 rounded-lg bg-muted/40 p-3 text-sm">
            <span className="text-xs text-muted-foreground">{L("ملاحظات العميل", "Customer notes")}: </span>
            {order.notes}
          </div>
        )}
      </Card>
    </div>
    </>
  );
}
