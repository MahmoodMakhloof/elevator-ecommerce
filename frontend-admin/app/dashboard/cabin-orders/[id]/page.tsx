"use client";

import { arabicLabel, ADMIN_LOCALE } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Clock, Loader2, Package, Receipt, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import type { CabinOrder } from "@/lib/types/index";
import { cabinFinishGroupAr } from "@/lib/orders/cabin-finish-label";
import { CabinDeliveryAdminPanel } from "@/components/commerce/CabinDeliveryAdminPanel";
import { DateText } from "@/components/admin";

/** Width of the control panel opening (mirrors backend COP_WIDTH_MM). */
const COP_WIDTH_MM = 300;
const COP_WALL_AR: Record<string, string> = {
  FRONT: "الحيطة الأمامية",
  BACK: "الحيطة الخلفية",
  LEFT: "الحيطة اليسار",
  RIGHT: "الحيطة اليمين",
};

const badgeVariant: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "secondary",
  CONFIRMED: "default",
  SHIPPED: "default",
  DELIVERED: "default",
  CANCELLED: "destructive",
};

const depositBadgeClass: Record<string, string> = {
  PENDING: "bg-warning-soft text-warning-text border-warning/30",
  RECEIPT_SUBMITTED: "bg-info-soft text-info border-info/30",
  CONFIRMED: "bg-success-soft text-success border-success/30",
  SETTLED: "bg-success-soft text-success border-success/30",
  REFUNDED: "bg-info-soft text-info border-info/30",
  FORFEITED: "bg-destructive-soft text-destructive border-destructive/30",
  WAIVED: "bg-muted text-muted-foreground border-border",
  NOT_REQUIRED: "text-muted-foreground",
};

const depositLabel: Record<string, string> = {
  PENDING: "بانتظار التحويل",
  RECEIPT_SUBMITTED: "إيصال بانتظار المراجعة",
  CONFIRMED: "العربون محفوظ (Escrow)",
  SETTLED: "تمت التسوية للمصنع",
  REFUNDED: "تم رد العربون للعميل",
  FORFEITED: "تم تحويل العربون للمصنع",
  WAIVED: "تم إعفاء العربون",
  NOT_REQUIRED: "لا يوجد عربون",
};

const ELEVATOR_TYPE_AR: Record<string, string> = {
  PASSENGER: "مصعد ركاب",
  BED: "مصعد مستشفى / أسرّة",
  FREIGHT: "مصعد بضائع",
  HOME: "مصعد منزلي",
};

const DOOR_OPENING_AR: Record<string, string> = {
  CENTER: "فتح مركزي",
  SIDE_2: "فتح جانبي (ضلفتين)",
  SIDE_3: "فتح جانبي (3 ضلف)",
  VERTICAL_BIPARTING: "فتح رأسي (ضلفتين)",
  SWING: "باب مفصلي",
};

/**
 * Type, load and name frozen into the order at placement. Orders placed before
 * they were frozen fall back to the design row; no type at all means PASSENGER.
 */
type SpecSource = Record<string, unknown> | null | undefined;

function liftSpec(snap: SpecSource, design: SpecSource) {
  const pick = (k: string): unknown => (snap && k in snap ? snap[k] : design?.[k]);
  const type = pick("elevatorType");
  const load = Number(pick("ratedLoadKg"));
  const ratedLoadKg = Number.isFinite(load) && load > 0 ? Math.round(load) : null;
  const rawName = pick("name");
  const name = typeof rawName === "string" && rawName.trim() ? rawName.trim() : null;
  return {
    elevatorType: typeof type === "string" && ELEVATOR_TYPE_AR[type] ? type : "PASSENGER",
    ratedLoadKg,
    persons: ratedLoadKg != null ? Math.floor(ratedLoadKg / 75) : null,
    name,
  };
}

interface SnapshotDoor {
  wall: string;
  widthMm: number;
  heightMm?: number | null;
  opening?: string | null;
}

function swatchColor(name = ""): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 20%, 60%)`;
}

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
  const cop: { wall: string; offsetMm: number } | null = snap?.copPlacement ?? null;
  return (
    <svg viewBox={`0 0 ${VB} ${VB}`} className="h-44 w-44">
      <rect x={ox} y={oy} width={w} height={h} className="fill-muted/40 stroke-foreground/60" strokeWidth={2} rx={2} />
      {doors.map((dr, i) => {
        const len = dr.wall === "FRONT" || dr.wall === "BACK" ? d.widthMm : d.depthMm;
        const off = Math.min(dr.offsetMm, len - dr.widthMm) * scale;
        const wpx = dr.widthMm * scale;
        let x1 = ox, y1 = oy, x2 = ox, y2 = oy;
        if (dr.wall === "FRONT") { x1 = ox + off; y1 = oy + h; x2 = ox + off + wpx; y2 = oy + h; }
        else if (dr.wall === "BACK") { x1 = ox + off; y1 = oy; x2 = ox + off + wpx; y2 = oy; }
        else if (dr.wall === "LEFT") { x1 = ox; y1 = oy + off; x2 = ox; y2 = oy + off + wpx; }
        else { x1 = ox + w; y1 = oy + off; x2 = ox + w; y2 = oy + off + wpx; }
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-primary" strokeWidth={5} strokeLinecap="round" />;
      })}
      {/* control panel: a small block on the inside of its wall */}
      {cop && (() => {
        const t = 6;
        const off = cop.offsetMm * scale;
        const len = COP_WIDTH_MM * scale;
        const r =
          cop.wall === "FRONT" ? { x: ox + off, y: oy + h - t, w: len, h: t }
          : cop.wall === "BACK" ? { x: ox + off, y: oy, w: len, h: t }
          : cop.wall === "LEFT" ? { x: ox, y: oy + off, w: t, h: len }
          : { x: ox + w - t, y: oy + off, w: t, h: len };
        return <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={1} className="fill-amber-500" />;
      })()}
    </svg>
  );
}

const txTypeLabel: Record<string, string> = {
  RECEIVED: "استلام العربون",
  SETTLEMENT: "تسوية للمصنع",
  SETTLE: "تسوية للمصنع",
  DUES_COLLECTED: "تحصيل عمولة المنصة",
  REFUND: "رد للعميل",
  REFUNDED: "رد للعميل",
  FORFEIT: "تحويل للمصنع",
  FORFEITED: "تحويل للمصنع",
};

export default function AdminCabinOrderDetail() {
  const params = useParams();
  const id = params?.id as string;
  const [order, setOrder] = useState<CabinOrder | null>(null);
  const [processing, setProcessing] = useState(false);

  // dialog state
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [settleOpen, setSettleOpen] = useState(false);
  const [settleRef, setSettleRef] = useState("");
  const [settleNotes, setSettleNotes] = useState("");
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundRef, setRefundRef] = useState("");
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [forfeitRef, setForfeitRef] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelOutcome, setCancelOutcome] = useState<"REFUND" | "FORFEIT">("REFUND");

  const loadOrder = () => {
    if (id)
      apiClient
        .get(`/admin/cabin/orders/${id}`)
        .then((d: CabinOrder) => setOrder(d))
        .catch(() => setOrder(null));
  };

  useEffect(() => {
    loadOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const run = async (fn: () => Promise<unknown>, ok: string, fail: string) => {
    setProcessing(true);
    try {
      await fn();
      toast.success(ok);
      loadOrder();
      return true;
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.message || fail);
      return false;
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmDeposit = () =>
    run(() => apiClient.confirmCabinOrderDeposit(id), "تم تأكيد استلام العربون", "فشل تأكيد العربون");


  const handleRejectReceipt = async () => {
    if (!rejectReason.trim()) {
      toast.error("يرجى كتابة سبب الرفض");
      return;
    }
    const ok = await run(
      () => apiClient.rejectCabinOrderDepositReceipt(id, rejectReason.trim()),
      "تم رفض الإيصال",
      "فشل رفض الإيصال"
    );
    if (ok) {
      setRejectOpen(false);
      setRejectReason("");
    }
  };

  const handleSettle = async () => {
    if (!settleRef.trim()) {
      toast.error("يرجى إدخال رقم/مرجع التحويل");
      return;
    }
    const ok = await run(
      () =>
        apiClient.settleCabinOrderDeposit(id, {
          reference: settleRef.trim(),
          notes: settleNotes.trim() || undefined,
        }),
      "تمت تسوية العربون للمصنع",
      "فشل تسوية العربون"
    );
    if (ok) {
      setSettleOpen(false);
      setSettleRef("");
      setSettleNotes("");
    }
  };

  const handleRefund = async () => {
    if (!refundRef.trim()) {
      toast.error("يرجى إدخال رقم/مرجع التحويل");
      return;
    }
    let result: { walletRefunded?: number; transferRefundDue?: number } | null = null;
    const ok = await run(
      async () => {
        result = await apiClient.refundCabinOrderDeposit(id, { reference: refundRef.trim() });
      },
      "تم رد العربون للعميل",
      "فشل رد العربون"
    );
    const r = result as { walletRefunded?: number; transferRefundDue?: number } | null;
    if (ok && r) {
      // Finance transfers ONLY transferRefundDue by bank: the wallet part is already back.
      toast.success(
        `أُعيد ${Number(r.walletRefunded ?? 0).toLocaleString(ADMIN_LOCALE)} ${arabicLabel(cur)} إلى محفظة العميل. ` +
          `على المالية تحويل ${Number(r.transferRefundDue ?? 0).toLocaleString(ADMIN_LOCALE)} ${arabicLabel(cur)} فقط بالتحويل البنكي.`,
        { duration: 10000 }
      );
    }
    if (ok) {
      setRefundOpen(false);
      setRefundRef("");
    }
  };

  const handleForfeit = async () => {
    if (!forfeitRef.trim()) {
      toast.error("يرجى إدخال رقم/مرجع التحويل");
      return;
    }
    const ok = await run(
      () => apiClient.forfeitCabinOrderDeposit(id, { reference: forfeitRef.trim() }),
      "تم تحويل العربون للمصنع",
      "فشل تحويل العربون"
    );
    if (ok) {
      setForfeitOpen(false);
      setForfeitRef("");
    }
  };

  const handleCancelOrder = async () => {
    if (!cancelReason.trim()) {
      toast.error("يرجى كتابة سبب الإلغاء");
      return;
    }
    const ok = await run(
      () =>
        apiClient.cancelCabinOrder(id, {
          reason: cancelReason.trim(),
          ...(order && (order.manufacturer || order.assignmentState === "ASSIGNED")
            ? { outcome: cancelOutcome }
            : {}),
        }),
      "تم إلغاء الطلب",
      "فشل إلغاء الطلب"
    );
    if (ok) {
      setCancelOpen(false);
      setCancelReason("");
      setCancelOutcome("REFUND");
    }
  };

  if (!order) return <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>;

  const snap = order.configSnapshot ?? {};
  const legacySelections = Object.entries(snap.selections ?? {}).map(([group, option]: [string, any]) => ({ groupName: group, groupNameAr: group, optionName: option?.name, optionNameAr: option?.nameAr }));
  const designLines = snap.lines?.length ? snap.lines : legacySelections;
  const designType = liftSpec(snap, (order as { cabinDesign?: SpecSource }).cabinDesign).elevatorType;
  const rows: Array<[string, any]> = designLines.map((line: any) => [
    cabinFinishGroupAr(designType, line),
    { name: line.optionName, nameAr: line.optionNameAr },
  ]);

  const cur = order.currency;
  const deposit = order.depositAmount ?? 0;
  // The wallet paid part of the deposit; finance verifies / refunds by bank only the rest.
  const walletPart = Number(order.walletPaidAmount ?? 0);
  const transferPart = Math.max(0, Math.round((Number(deposit) - walletPart) * 100) / 100);
  const duesKnown = order.status === "DELIVERED" && order.commissionAmount != null;
  const dues = order.commissionAmount ?? 0;
  const payout = deposit - dues;

  const ds = order.depositStatus;
  const awaitingVerification = ds === "RECEIPT_SUBMITTED" || ds === "PENDING";
  const showSettle = ds === "CONFIRMED" && order.status === "DELIVERED";
  const showCancelActions = ds === "CONFIRMED" && order.status === "CANCELLED";
  // Only an admin cancel with the customer at fault forfeits; everything else —
  // including a factory walking away from a job it accepted — is a refund.
  const refundable = order.cancellationOutcome !== "FORFEIT";
  const assigned = !!order.manufacturer || order.assignmentState === "ASSIGNED";
  const cancellable = order.status !== "CANCELLED" && order.status !== "DELIVERED";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link href="/dashboard/cabin-orders" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> رجوع
        </Link>
        <div className="flex items-center gap-2">
          {cancellable && (
            <Button size="sm" variant="outline" disabled={processing} onClick={() => setCancelOpen(true)}>
              إلغاء الطلب
            </Button>
          )}
          <Badge variant={badgeVariant[order.status] ?? "secondary"}>{arabicLabel(order.status)}</Badge>
        </div>
      </div>

      {order.status === "CANCELLED" && (
        <Card className="space-y-1 p-4 text-sm">
          <p className="font-semibold">
            {order.cancelledBy === "MANUFACTURER"
              ? "ألغاه المصنع"
              : order.cancelledBy === "ADMIN"
                ? "ألغته الإدارة"
                : order.cancelledBy === "CUSTOMER"
                  ? "ألغاه العميل قبل قبول المصنع"
                  : order.cancelledBy === "SYSTEM"
                    ? "أُلغي تلقائيًا: لم يصل العربون في الموعد"
                    : "ملغي"}
            {" · "}
            {refundable ? "العربون يُرد للعميل" : "العربون يُحوَّل للمصنع (خطأ العميل)"}
          </p>
          {order.cancellationReason && (
            <p className="text-xs text-muted-foreground">السبب: {order.cancellationReason}</p>
          )}
        </Card>
      )}

      {order.financeRefundDueAt && (
        <div role="alert" className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-warning/40 bg-warning-soft p-4 text-sm">
          <div className="flex min-w-0 items-start gap-3">
            <Clock className="mt-0.5 size-5 shrink-0 text-warning-text" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-warning-text">على المالية رد العربون بالتحويل البنكي</p>
              <p className="text-xs text-muted-foreground">
                مستحق منذ <DateText value={order.financeRefundDueAt} withTime />
                {transferPart > 0 && (
                  <>
                    {" "}· المبلغ المستحق بالتحويل: {transferPart.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)}
                  </>
                )}
                {walletPart > 0 ? " · جزء المحفظة عاد إلى العميل تلقائيًا" : ""}
              </p>
            </div>
          </div>
          {showCancelActions && refundable && (
            <Button size="sm" disabled={processing} onClick={() => setRefundOpen(true)}>
              تسجيل رد العربون
            </Button>
          )}
        </div>
      )}

      <Card className="grid gap-4 p-5 sm:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground">الطلب رقم </p>
          <p className="font-mono font-semibold">{order.orderNumber}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">الشركة المصنعة</p>
          <p className="text-sm font-medium">
            {order.manufacturer?.companyName ?? (
              <span className="text-muted-foreground">لم يتم الإسناد بعد</span>
            )}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">العميل</p>
          <p className="text-sm font-medium">{order.user?.name}</p>
          {(order.user?.phone || order.user?.email) && (
            <p className="text-xs text-muted-foreground">{order.user?.phone || order.user?.email}</p>
          )}
        </div>
        <div>
          <p className="text-xs text-muted-foreground">الإجمالي / الصافي</p>
          <p className="text-sm font-semibold">
            {order.total?.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)}
          </p>
          <p className="text-xs text-muted-foreground">
            الصافي {order.manufacturerPrice?.toLocaleString(ADMIN_LOCALE)} · هامش الربح {order.platformMarkup?.toLocaleString(ADMIN_LOCALE)}
          </p>
        </div>
      </Card>

      <AssignmentPanel order={order} onChanged={loadOrder} />

      <CabinDeliveryAdminPanel orderId={order.id} onChanged={loadOrder} />

      {/* Deposit escrow panel */}
      {order.depositStatus && (
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" /> العربون المحجوز
          </div>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {ds !== "NOT_REQUIRED" && (
                  <p className="text-sm font-semibold">
                    {deposit.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)}
                    {order.depositPercent != null && (
                      <span className="ms-1 text-xs font-normal text-muted-foreground">
                        ({Math.round((order.depositPercent ?? 0) * 100)}%)
                      </span>
                    )}
                  </p>
                )}
                <Badge variant="outline" className={depositBadgeClass[ds] ?? ""}>
                  {depositLabel[ds] ?? ds}
                </Badge>
              </div>
              {walletPart > 0 && (
                <p className="text-xs text-muted-foreground">
                  من المحفظة: {walletPart.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)} · بالتحويل البنكي:{" "}
                  {transferPart.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)}
                  {order.walletRefundedAt
                    ? " · أُعيد جزء المحفظة إلى محفظة العميل"
                    : order.walletRefundPending
                      ? " · رد جزء المحفظة قيد التنفيذ"
                      : ""}
                </p>
              )}
              {order.depositReference && (
                <p className="text-xs text-muted-foreground">
                  مرجع التحويل: <span className="font-mono">{order.depositReference}</span>
                </p>
              )}
              {order.depositConfirmedAt && (
                <p className="text-xs text-muted-foreground">
                  تم التأكيد: {new Date(order.depositConfirmedAt).toLocaleString(ADMIN_LOCALE)}
                </p>
              )}
              {order.depositSettledAt && (
                <p className="text-xs text-muted-foreground">
                  تمت التسوية: {new Date(order.depositSettledAt).toLocaleString(ADMIN_LOCALE)}
                </p>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {awaitingVerification && (
                <>
                  <Button size="sm" disabled={processing} onClick={handleConfirmDeposit}>
                    {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : "تأكيد استلام المبلغ"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={processing}
                    onClick={() => setRejectOpen(true)}
                  >
                    رفض الإيصال
                  </Button>
                </>
              )}

              {showSettle && (
                <Button size="sm" disabled={processing} onClick={() => setSettleOpen(true)}>
                  تسوية للمصنع
                </Button>
              )}

              {showCancelActions && refundable && (
                <Button size="sm" disabled={processing} onClick={() => setRefundOpen(true)}>
                  رد العربون للعميل
                </Button>
              )}
              {showCancelActions && !refundable && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={processing}
                  onClick={() => setForfeitOpen(true)}
                >
                  تحويل العربون للمصنع
                </Button>
              )}
            </div>
          </div>

          {/* Receipt image */}
          {order.depositReceiptUrl && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">إيصال التحويل من العميل</p>
              <a href={order.depositReceiptUrl} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={order.depositReceiptUrl}
                  alt="إيصال العربون"
                  className="max-h-72 rounded-lg border object-contain"
                />
              </a>
            </div>
          )}

          {/* Settlement breakdown preview when confirmed + delivered */}
          {showSettle && (
            <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">العربون المحفوظ</p>
                <p className="font-semibold">{deposit.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">عمولة المنصة</p>
                <p className="font-semibold">{duesKnown ? `${dues.toLocaleString(ADMIN_LOCALE)} ${arabicLabel(cur)}` : "لم يُحدد بعد"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">صافي مستحقات المصنع</p>
                <p className="font-semibold text-primary">
                  {duesKnown ? `${payout.toLocaleString(ADMIN_LOCALE)} ${arabicLabel(cur)}` : "لم يُحدد بعد"}
                </p>
              </div>
            </div>
          )}

          {/* Transactions history */}
          {order.depositTransactions && order.depositTransactions.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Receipt className="h-3.5 w-3.5" /> سجل حركات العربون
              </div>
              <div className="divide-y rounded-lg border">
                {order.depositTransactions.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <div>
                      <span className="font-medium">{txTypeLabel[t.type] ?? t.type}</span>
                      {t.reference && (
                        <span className="ms-2 font-mono text-xs text-muted-foreground">{t.reference}</span>
                      )}
                      <div className="text-xs text-muted-foreground">
                        {new Date(t.createdAt).toLocaleString(ADMIN_LOCALE)}
                      </div>
                    </div>
                    <div className="text-end">
                      <span className="font-semibold">{t.amount?.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)}</span>
                      {t.duesCollected != null && t.duesCollected > 0 && (
                        <div className="text-xs text-muted-foreground">
                          عمولة: {t.duesCollected.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <Package className="h-4 w-4 text-primary" /> تفاصيل التصميم
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col items-center gap-2">
            <MiniPlan snap={snap} />
            <p className="text-sm font-medium">
              {snap.dimensions?.widthMm} × {snap.dimensions?.depthMm} × {snap.dimensions?.heightMm} مم
            </p>
            <p className="text-xs text-muted-foreground">{(snap.doorPlacements ?? []).length} أبواب</p>
            {(() => {
              const spec = liftSpec(snap, (order as { cabinDesign?: SpecSource }).cabinDesign);
              return (
                <div className="w-full space-y-1 rounded-lg border px-3 py-2 text-xs">
                  {spec.name && (
                    <p><span className="text-muted-foreground">اسم التصميم:</span> <span className="font-medium">{spec.name}</span></p>
                  )}
                  <p><span className="text-muted-foreground">نوع المصعد:</span> <span className="font-medium">{ELEVATOR_TYPE_AR[spec.elevatorType]}</span></p>
                  <p>
                    <span className="text-muted-foreground">الحمولة المقررة:</span>{" "}
                    <span className="font-medium">
                      {spec.ratedLoadKg != null
                        ? `${spec.ratedLoadKg.toLocaleString(ADMIN_LOCALE)} كجم${spec.elevatorType !== "FREIGHT" && spec.persons ? ` (${spec.persons.toLocaleString(ADMIN_LOCALE)} أشخاص)` : ""}`
                        : "غير محددة"}
                    </span>
                  </p>
                  {((snap.doorPlacements ?? []) as SnapshotDoor[]).map((dr, i) => (
                    <p key={i}>
                      <span className="text-muted-foreground">باب {(i + 1).toLocaleString(ADMIN_LOCALE)} ({COP_WALL_AR[dr.wall] ?? dr.wall}):</span>{" "}
                      <span className="font-medium">
                        {dr.opening
                          ? // Only a HOME car carries its own leaves; otherwise the opening is the landing door's.
                            `${spec.elevatorType === "HOME" ? "" : "باب الدور: "}${DOOR_OPENING_AR[dr.opening] ?? dr.opening}`
                          : "فتح غير محدد"}{" "}
                        —{" "}
                        {Number(dr.widthMm).toLocaleString(ADMIN_LOCALE)}
                        {dr.heightMm ? ` × ${Number(dr.heightMm).toLocaleString(ADMIN_LOCALE)}` : ""} مم
                      </span>
                    </p>
                  ))}
                </div>
              );
            })()}
            {snap.copPlacement ? (
              <p className="text-xs text-muted-foreground">
                <span className="inline-block h-2 w-2 rounded-sm bg-warning align-middle" /> لوحة التحكم:{" "}
                {COP_WALL_AR[snap.copPlacement.wall] ?? snap.copPlacement.wall}، على بعد{" "}
                {Number(snap.copPlacement.offsetMm).toLocaleString(ADMIN_LOCALE)} مم من ركن الحيطة
              </p>
            ) : null}
          </div>
          <dl className="divide-y rounded-lg border">
            {rows.map(([k, s]) => (
              <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="flex items-center gap-2 text-sm font-medium">
                  {s && <span className="h-4 w-4 rounded border" style={{ backgroundColor: swatchColor(s.name) }} />}
                  <span>{s?.nameAr || s?.name || "—"}</span>
                  {s?.price ? <span className="text-xs text-muted-foreground">+{s.price.toLocaleString(ADMIN_LOCALE)}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </Card>

      {/* Reject receipt dialog */}
      <Dialog open={rejectOpen} onOpenChange={(o) => { if (!o) { setRejectOpen(false); setRejectReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>رفض إيصال العربون</DialogTitle>
            <DialogDescription>
              سيتم إخطار العميل بإعادة إرفاق إيصال صحيح. اكتب سبب الرفض.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reject-reason">سبب الرفض</Label>
            <Textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="مثال: المبلغ المحوّل غير مطابق / الإيصال غير واضح"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejectOpen(false); setRejectReason(""); }} disabled={processing}>
              إلغاء
            </Button>
            <Button variant="destructive" onClick={handleRejectReceipt} disabled={processing}>
              {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : "تأكيد الرفض"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Settle dialog */}
      <Dialog open={settleOpen} onOpenChange={(o) => { if (!o) setSettleOpen(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تسوية العربون للمصنع</DialogTitle>
            <DialogDescription>
              سيتم تحويل صافي العربون للمصنع بعد خصم عمولة المنصة.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">العربون المحفوظ</p>
              <p className="font-semibold">{deposit.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">عمولة المنصة</p>
              <p className="font-semibold">{duesKnown ? `${dues.toLocaleString(ADMIN_LOCALE)} ${arabicLabel(cur)}` : "لم يُحدد بعد"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">صافي مستحقات المصنع</p>
              <p className="font-semibold text-primary">{duesKnown ? `${payout.toLocaleString(ADMIN_LOCALE)} ${arabicLabel(cur)}` : "لم يُحدد بعد"}</p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="settle-ref">رقم/مرجع التحويل *</Label>
            <Input
              id="settle-ref"
              value={settleRef}
              onChange={(e) => setSettleRef(e.target.value)}
              placeholder="رقم العملية البنكية / Instapay"
            />
            <Label htmlFor="settle-notes">ملاحظات (اختياري)</Label>
            <Textarea
              id="settle-notes"
              value={settleNotes}
              onChange={(e) => setSettleNotes(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSettleOpen(false)} disabled={processing}>
              إلغاء
            </Button>
            <Button onClick={handleSettle} disabled={processing}>
              {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : "تأكيد التسوية"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Refund dialog */}
      <Dialog open={refundOpen} onOpenChange={(o) => { if (!o) setRefundOpen(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>رد العربون للعميل</DialogTitle>
            <DialogDescription>
              {walletPart > 0
                ? `يعود جزء المحفظة (${walletPart.toLocaleString(ADMIN_LOCALE)} ${arabicLabel(cur)}) إلى محفظة العميل تلقائيًا. حوِّل بالبنك ${transferPart.toLocaleString(ADMIN_LOCALE)} ${arabicLabel(cur)} فقط، لا كامل العربون.`
                : `سيتم رد كامل العربون (${deposit.toLocaleString(ADMIN_LOCALE)} ${arabicLabel(cur)}) للعميل.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="refund-ref">رقم/مرجع التحويل *</Label>
            <Input
              id="refund-ref"
              value={refundRef}
              onChange={(e) => setRefundRef(e.target.value)}
              placeholder="رقم العملية البنكية / Instapay"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRefundOpen(false)} disabled={processing}>
              إلغاء
            </Button>
            <Button onClick={handleRefund} disabled={processing}>
              {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : "تأكيد الرد"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel order dialog */}
      <Dialog open={cancelOpen} onOpenChange={(o) => { if (!o) setCancelOpen(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إلغاء طلب الكابينة</DialogTitle>
            <DialogDescription>
              {assigned
                ? "المصنع قبل الطلب بالفعل. حدد مصير العربون: رده للعميل، أو تحويله للمصنع فقط لو الإلغاء بسبب العميل."
                : "لم يقبل أي مصنع الطلب بعد، لذلك سيتم رد العربون للعميل بالكامل."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {assigned && (
              <div className="space-y-2">
                <Label>مصير العربون</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant={cancelOutcome === "REFUND" ? "default" : "outline"}
                    onClick={() => setCancelOutcome("REFUND")}
                  >
                    رد العربون للعميل
                  </Button>
                  <Button
                    type="button"
                    variant={cancelOutcome === "FORFEIT" ? "destructive" : "outline"}
                    onClick={() => setCancelOutcome("FORFEIT")}
                  >
                    تحويله للمصنع (خطأ العميل)
                  </Button>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="cancel-reason">سبب الإلغاء *</Label>
              <Textarea
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="يظهر السبب للعميل"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)} disabled={processing}>
              رجوع
            </Button>
            <Button variant="destructive" onClick={handleCancelOrder} disabled={processing}>
              {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : "تأكيد الإلغاء"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Forfeit dialog */}
      <Dialog open={forfeitOpen} onOpenChange={(o) => { if (!o) setForfeitOpen(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تحويل العربون للمصنع</DialogTitle>
            <DialogDescription>
              تم الإلغاء بخطأ من العميل، سيتم تحويل العربون ({deposit.toLocaleString(ADMIN_LOCALE)} {arabicLabel(cur)}) للمصنع كتعويض.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="forfeit-ref">رقم/مرجع التحويل *</Label>
            <Input
              id="forfeit-ref"
              value={forfeitRef}
              onChange={(e) => setForfeitRef(e.target.value)}
              placeholder="رقم العملية البنكية / Instapay"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setForfeitOpen(false)} disabled={processing}>
              إلغاء
            </Button>
            <Button variant="destructive" onClick={handleForfeit} disabled={processing}>
              {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : "تأكيد التحويل"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}


const OFFER_STATUS_LABEL: Record<string, string> = {
  PENDING: "بانتظار الرد",
  ACCEPTED: "وافق",
  REJECTED: "رفض",
  TIMEOUT: "مردّش",
  SKIPPED: "اتخطى — مابقاش مؤهل",
};

const OFFER_STATUS_CLASS: Record<string, string> = {
  PENDING: "bg-info-soft text-info border-info/30",
  ACCEPTED: "bg-success-soft text-success border-success/30",
  REJECTED: "bg-destructive-soft text-destructive border-destructive/30",
  TIMEOUT: "bg-warning-soft text-warning-text border-warning/30",
  SKIPPED: "bg-muted text-muted-foreground border-border",
};

/**
 * Who was asked, in what order, and what they said.
 *
 * The customer's price was fixed at placement from the most expensive factory in
 * this chain, so every row here was affordable when the order was taken. That is
 * why walking down the chain never costs the customer anything.
 */
function AssignmentPanel({ order, onChanged }: { order: any; onChanged: () => void }) {
  const [assigning, setAssigning] = useState(false);
  const [factoryNames, setFactoryNames] = useState<Record<string, string>>({});
  const chain: any[] = Array.isArray(order.chainSnapshot) ? order.chainSnapshot : [];
  const attempts: any[] = order.assignments ?? [];

  const byManufacturer = new Map(attempts.map((a: any) => [a.manufacturerId, a]));
  const escalated = order.assignmentState === "ESCALATED";

  // chainSnapshot stores ids only, and a factory that has not answered yet has
  // no assignment row to join a name from — so a raw UUID used to sit in the
  // list until it replied. Look the names up once instead.
  useEffect(() => {
    if (!chain.length) return;
    let cancelled = false;
    apiClient
      .getCabinManufacturers()
      .then((list: any) => {
        if (cancelled || !Array.isArray(list)) return;
        setFactoryNames(
          Object.fromEntries(
            list
              .filter((m: any) => m?.id && m?.companyName)
              .map((m: any) => [m.id as string, m.companyName as string])
          )
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chain.length]);

  /** Name if we know it; otherwise say what the row actually is, never a UUID. */
  const factoryLabel = (member: any, attempt: any) =>
    attempt?.manufacturer?.companyName ??
    factoryNames[member.manufacturerId] ??
    "مصنع مستني الرد";

  const assign = async (manufacturerId: string, quotedCost: number) => {
    if (
      !confirm(
        `إسناد هذا الطلب بسعر ${quotedCost.toLocaleString(ADMIN_LOCALE)} ${arabicLabel(order.currency)}? ` +
          `يصبح هامش الربح ${(order.total - quotedCost).toLocaleString(ADMIN_LOCALE)}.`,
      )
    )
      return;
    setAssigning(true);
    try {
      await apiClient.assignCabinOrder(order.id, manufacturerId, quotedCost);
      toast.success("تم إسناد الطلب");
      onChanged();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "فشل الإسناد");
    } finally {
      setAssigning(false);
    }
  };

  if (!chain.length && !attempts.length) return null;

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">تسلسل إسناد المصنع</p>
        {escalated && (
          <Badge variant="outline" className="bg-destructive-soft text-destructive border-destructive/30">
            محتاج إسناد يدوي
          </Badge>
        )}
      </div>

      {escalated && (
        <p className="rounded-md border border-destructive/30 bg-destructive-soft p-3 text-sm text-destructive">
          كل المصانع المرشحة رفضت أو لم ترد. اختر مصنعًا من القائمة — السعر المعروض أمام كل مصنع هو
          ما سيحصل عليه المصنع، ويكون الربح الفرق بينه وبين إجمالي الطلب.
        </p>
      )}

      <div className="space-y-2">
        {chain.map((member: any, index: number) => {
          const attempt = byManufacturer.get(member.manufacturerId);
          const margin = order.total - member.cost;
          return (
            <div
              key={member.manufacturerId}
              className="flex flex-wrap items-center gap-3 rounded-md border p-3"
            >
              <span className="w-6 text-center text-sm font-semibold text-muted-foreground tabular-nums">
                {index + 1}
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {factoryLabel(member, attempt)}
                </p>
                {attempt?.rejectionReason && (
                  <p className="truncate text-xs text-muted-foreground">
                    &ldquo;{attempt.rejectionReason}&rdquo;
                  </p>
                )}
              </div>

              <div className="text-end">
                <p className="text-sm font-semibold tabular-nums" dir="ltr">
                  {member.cost?.toLocaleString(ADMIN_LOCALE)} {arabicLabel(order.currency)}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums" dir="ltr">
                  هامش الربح {margin.toLocaleString(ADMIN_LOCALE)}
                </p>
              </div>

              {attempt ? (
                <Badge variant="outline" className={OFFER_STATUS_CLASS[attempt.status] ?? ""}>
                  {OFFER_STATUS_LABEL[attempt.status] ?? attempt.status}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  ماتعرضش عليه
                </Badge>
              )}

              {escalated && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={assigning}
                  onClick={() => assign(member.manufacturerId, member.cost)}
                >
                  إسناد
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
