"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { ArrowLeft, Banknote, Loader2, Package, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { RoleGate } from "@/components/RoleGate";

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
      reason = prompt(L("سبب الإلغاء", "Cancellation reason") + ":") || undefined;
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

  const confirmDeposit = async () => {
    setBusy("DEPOSIT");
    try {
      await apiClient.confirmCabinOrderDeposit(id);
      toast.success(L("تم تأكيد استلام العربون", "Deposit confirmed"));
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || L("فشل تأكيد العربون", "Failed to confirm deposit"));
    } finally {
      setBusy(null);
    }
  };

  const label = (s: string) =>
    ({ PENDING: L("قيد الانتظار", "Pending"), CONFIRMED: L("مؤكد", "Confirmed"), SHIPPED: L("تم الشحن", "Shipped"), DELIVERED: L("تم التسليم", "Delivered"), CANCELLED: L("ملغي", "Cancelled") }[s] ?? s);

  const depositLabel = (s: string) =>
    ({
      PENDING: L("بانتظار العربون", "Deposit pending"),
      CONFIRMED: L("تم استلام العربون", "Deposit received"),
      WAIVED: L("عربون معفى", "Deposit waived"),
    }[s] ?? s);

  const depositBadgeClass: Record<string, string> = {
    PENDING: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400",
    CONFIRMED: "border-green-300 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950/30 dark:text-green-400",
    WAIVED: "border-gray-300 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-900/30 dark:text-gray-400",
  };

  if (!order) return <p className="text-sm text-muted-foreground">{L("جارٍ التحميل…", "Loading…")}</p>;

  const snap = order.configSnapshot ?? {};
  const sel = snap.selections ?? {};
  const selRows: Array<[string, any]> = [
    [L("خامة الجدران", "Wall"), sel.wall],
    [L("السقف", "Ceiling"), sel.ceiling],
    [L("الأرضية / الرخامة", "Floor / Marble"), sel.floor],
    [L("نمط الباب", "Door style"), sel.doorStyle],
  ];

  return (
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

      {/* deposit */}
      {order.depositStatus && order.depositStatus !== "NOT_REQUIRED" && (
        <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2">
              <Banknote className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold">
                {L("العربون", "Deposit")}
                {order.depositPercent ? (
                  <span className="text-xs font-normal text-muted-foreground" dir="ltr"> ({order.depositPercent}%)</span>
                ) : null}
              </p>
              <p className="text-sm font-bold" dir="ltr">
                {(order.depositAmount ?? 0).toLocaleString()} {order.currency}
              </p>
            </div>
            <Badge variant="outline" className={depositBadgeClass[order.depositStatus] ?? ""}>
              {depositLabel(order.depositStatus)}
            </Badge>
          </div>

          {order.depositStatus === "PENDING" && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" disabled={!!busy}>
                  {busy === "DEPOSIT" && <Loader2 className="h-4 w-4 animate-spin" />}
                  {L("تأكيد استلام العربون", "Confirm deposit received")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{L("تأكيد استلام العربون", "Confirm deposit received")}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {L(
                      `هل تؤكد أنك استلمت عربون بقيمة ${(order.depositAmount ?? 0).toLocaleString()} ${order.currency} لهذا الطلب؟ لا يمكن التراجع عن هذا الإجراء.`,
                      `Do you confirm that you received a deposit of ${(order.depositAmount ?? 0).toLocaleString()} ${order.currency} for this order? This action cannot be undone.`
                    )}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{L("إلغاء", "Cancel")}</AlertDialogCancel>
                  <AlertDialogAction onClick={confirmDeposit}>
                    {L("تأكيد", "Confirm")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </Card>
      )}

      {/* status actions */}
      {NEXT[order.status]?.length > 0 && (
        <Card className="flex flex-wrap items-center gap-2 p-4">
          <span className="text-sm font-medium">{L("تحديث الحالة:", "Update status:")}</span>
          {NEXT[order.status].map((s) => (
            <Button
              key={s}
              size="sm"
              variant={s === "CANCELLED" ? "destructive" : "default"}
              disabled={!!busy}
              onClick={() => advance(s)}
            >
              {busy === s && <Loader2 className="h-4 w-4 animate-spin" />}
              {label(s)}
            </Button>
          ))}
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
  );
}
