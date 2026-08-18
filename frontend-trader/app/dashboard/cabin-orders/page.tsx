"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { ClipboardList, ChevronRight, Clock, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { RoleGate } from "@/components/RoleGate";

const STATUSES = ["", "PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];

const statusBadge: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "secondary",
  CONFIRMED: "default",
  SHIPPED: "default",
  DELIVERED: "default",
  CANCELLED: "destructive",
};

export default function CabinOrdersPage() {
  return (
    <RoleGate allow={["CABIN_MANUFACTURER"]}>
      <Inner />
    </RoleGate>
  );
}

function Inner() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [orders, setOrders] = useState<any[] | null>(null);
  const [filter, setFilter] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    apiClient.getCabinOrders(filter || undefined).then(setOrders).catch(() => setOrders([]));
  }, [filter, refresh]);

  const label = (s: string) =>
    ({
      PENDING: L("قيد الانتظار", "Pending"),
      CONFIRMED: L("مؤكد", "Confirmed"),
      SHIPPED: L("تم الشحن", "Shipped"),
      DELIVERED: L("تم التسليم", "Delivered"),
      CANCELLED: L("ملغي", "Cancelled"),
    }[s] ?? s);

  const depositBadge = (o: any) => {
    if (!o.depositStatus || o.depositStatus === "NOT_REQUIRED") return null;
    const amount = (o.depositAmount ?? 0).toLocaleString();
    const cls: Record<string, string> = {
      PENDING: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400",
      RECEIPT_SUBMITTED: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400",
      CONFIRMED: "border-green-300 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950/30 dark:text-green-400",
      SETTLED: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400",
      REFUNDED: "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-400",
      FORFEITED: "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400",
      WAIVED: "border-gray-300 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-900/30 dark:text-gray-400",
    };
    const txt: Record<string, string> = {
      PENDING: L("بانتظار العربون", "Deposit pending"),
      RECEIPT_SUBMITTED: L("بانتظار مراجعة المنصة", "Awaiting review"),
      CONFIRMED: L("محجوز لدى المنصة", "Deposit held"),
      SETTLED: L("تمت التسوية", "Settled"),
      REFUNDED: L("تم الاسترداد", "Refunded"),
      FORFEITED: L("مصادَر", "Forfeited"),
      WAIVED: L("عربون معفى", "Deposit waived"),
    };
    return (
      <Badge variant="outline" className={cls[o.depositStatus] ?? ""}>
        <span dir="ltr">{amount}</span>
        <span className="mx-1">·</span>
        {txt[o.depositStatus] ?? o.depositStatus}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ClipboardList className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">{L("طلبات الكابينة", "Cabin Orders")}</h1>
      </div>

      <OfferInbox onAnswered={() => setRefresh((n) => n + 1)} />

      <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button
            key={s || "all"}
            onClick={() => setFilter(s)}
            className={`rounded-full border px-3 py-1 text-sm ${
              filter === s ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            {s ? label(s) : L("الكل", "All")}
          </button>
        ))}
      </div>

      {!orders && <p className="text-sm text-muted-foreground">{L("جارٍ التحميل…", "Loading…")}</p>}
      {orders && orders.length === 0 && (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          {L("لا توجد طلبات.", "No orders.")}
        </Card>
      )}

      <div className="space-y-3">
        {orders?.map((o) => (
          <Link key={o.id} href={`/dashboard/cabin-orders/${o.id}`}>
            <Card className="flex items-center justify-between p-4 transition-shadow hover:shadow-md">
              <div>
                <p className="font-mono text-sm font-semibold" dir="ltr">{o.orderNumber}</p>
                <p className="text-xs text-muted-foreground">
                  {o.user?.name} ·{" "}
                  <span dir="ltr">
                    {o.configSnapshot?.dimensions?.widthMm}×{o.configSnapshot?.dimensions?.depthMm}×
                    {o.configSnapshot?.dimensions?.heightMm} mm
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold" dir="ltr">
                  {o.total?.toLocaleString()} {o.currency}
                </span>
                {depositBadge(o)}
                <Badge variant={statusBadge[o.status] ?? "secondary"}>{label(o.status)}</Badge>
                <ChevronRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** How long is left to answer, in the words a person would actually use. */
function timeLeft(deadline: string | null, locale: string): { text: string; urgent: boolean } {
  const ar = locale === "ar";
  if (!deadline) return { text: ar ? "من غير موعد نهائي" : "No deadline", urgent: false };

  const ms = new Date(deadline).getTime() - Date.now();
  if (ms <= 0) return { text: ar ? "الموعد فات" : "Deadline passed", urgent: true };

  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return { text: ar ? `فاضل ${days} يوم` : `${days}d left`, urgent: false };
  }
  if (hours >= 1) return { text: ar ? `فاضل ${hours} ساعة` : `${hours}h left`, urgent: hours < 4 };

  const minutes = Math.max(1, Math.floor(ms / 60_000));
  return { text: ar ? `فاضل ${minutes} دقيقة` : `${minutes}m left`, urgent: true };
}

/**
 * Work being offered to this factory, waiting on an answer.
 *
 * These orders have no manufacturer yet, so they never appear in the list below.
 * If nobody answers before the deadline the order moves to the next factory, so
 * the deadline is the most important thing on the card after the money.
 */
function OfferInbox({ onAnswered }: { onAnswered: () => void }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const [offers, setOffers] = useState<any[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declining, setDeclining] = useState<any | null>(null);

  const load = () => {
    apiClient.getOfferedCabinOrders().then(setOffers).catch(() => setOffers([]));
  };

  useEffect(load, []);

  const accept = async (offer: any) => {
    setBusyId(offer.order.id);
    try {
      await apiClient.acceptCabinOrder(offer.order.id);
      toast.success(L("خدت الطلب — ابدأ التصنيع", "Order taken — you can start production"));
      load();
      onAnswered();
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message ??
          L("مانفعش ناخد الطلب", "Could not take this order"),
      );
    } finally {
      setBusyId(null);
    }
  };

  if (!offers || offers.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">
        {L("شغل معروض عليك", "Offered to you")}{" "}
        <span className="text-muted-foreground">({offers.length})</span>
      </h2>

      {offers.map((offer) => {
        const left = timeLeft(offer.respondBy, locale);
        const dims = offer.order?.cabinDesign;
        return (
          <Card key={offer.offerId} className="space-y-3 border-primary/30 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-sm font-semibold" dir="ltr">
                  {offer.order?.orderNumber}
                </p>
                <p className="text-xs text-muted-foreground">
                  {offer.order?.user?.name}
                  {dims && (
                    <>
                      {" · "}
                      <span dir="ltr">
                        {dims.widthMm}×{dims.depthMm}×{dims.heightMm} mm
                      </span>
                    </>
                  )}
                </p>
              </div>

              <div className="text-end">
                <p className="text-lg font-bold tabular-nums" dir="ltr">
                  {offer.yourPrice?.toLocaleString()} {offer.order?.currency ?? "EGP"}
                </p>
                <p className="text-xs text-muted-foreground">{L("اللي هتاخده", "You get paid")}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span
                className={`inline-flex items-center gap-1.5 text-xs ${
                  left.urgent ? "font-semibold text-destructive" : "text-muted-foreground"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {left.text}
                <span className="text-muted-foreground">
                  {L("· بعدها بيروح لمصنع تاني", "· then it goes to another factory")}
                </span>
              </span>

              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setDeclining(offer)}>
                  {L("اعتذر", "Decline")}
                </Button>
                <Button
                  size="sm"
                  onClick={() => accept(offer)}
                  disabled={busyId === offer.order.id}
                >
                  {busyId === offer.order.id && <Loader2 className="h-4 w-4 animate-spin" />}
                  {L("خد الطلب", "Take it")}
                </Button>
              </div>
            </div>
          </Card>
        );
      })}

      {declining && (
        <DeclineDialog
          offer={declining}
          onClose={() => setDeclining(null)}
          onDeclined={() => {
            setDeclining(null);
            load();
            onAnswered();
          }}
        />
      )}
    </section>
  );
}

/**
 * Declining asks for a reason. Admins read these to spot a factory that is
 * chronically unable to take the work it is priced for.
 */
function DeclineDialog({
  offer,
  onClose,
  onDeclined,
}: {
  offer: any;
  onClose: () => void;
  onDeclined: () => void;
}) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!reason.trim()) {
      toast.error(L("اكتب السبب", "Give a reason"));
      return;
    }
    setSaving(true);
    try {
      await apiClient.rejectCabinOrder(offer.order.id, reason.trim());
      toast.success(L("اعتذرت عن الطلب", "You declined the order"));
      onDeclined();
    } catch {
      toast.error(L("مانفعش نسجّل الاعتذار", "Could not record your decline"));
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={L("اعتذار عن الطلب", "Decline this order")}>
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {L(
            "الطلب هيتحوّل لمصنع تاني على طول، والعميل مش هيشوف السبب. الاعتذار المتكرر بيقلّل ترتيبك في إسناد الطلبات.",
            "The order moves to another factory straight away and the customer never sees your reason. Declining often lowers your ranking for future work.",
          )}
        </p>
        <label className="block text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">
            {L("ليه مش قادر تنفّذه؟", "Why can you not take it?")}
          </span>
          <textarea
            className="min-h-24 w-full rounded-md border bg-background p-3 text-sm"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={L("مثلاً: الاستانلس خلص الشهر ده", "For example: out of stainless this month")}
          />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            {L("رجوع", "Back")}
          </Button>
          <Button variant="destructive" onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {L("أكّد الاعتذار", "Confirm decline")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
