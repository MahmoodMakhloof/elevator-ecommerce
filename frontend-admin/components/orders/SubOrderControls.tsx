"use client";

import { useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { Ban, CheckCircle2, Loader2, Repeat, ShieldAlert, ShieldCheck, ShieldX, Truck, UserMinus, UserPlus, XCircle, type LucideIcon } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Action = "assign" | "reassign" | "unassign" | "ship" | "deliver" | "fail" | "cancel" | "confirmFault" | "dismissFault";

interface AvailableTrader {
  id: string;
  companyName?: string;
  user?: { name?: string };
  isCurrent?: boolean;
  traderCost?: number;
  platformMargin?: number;
  /** Supplier selection (docs/SUPPLIER_SELECTION.md): position, why, and failed soft gates. */
  rank?: number;
  recommended?: boolean;
  eligible?: boolean;
  selectionReason?: "PRICED" | "FALLBACK";
  reasonLabel?: { ar: string; en: string };
  skips?: Array<{ code: string; ar: string; en: string }>;
}

/** Statuses the backend lets the admin act on — mirrors sub-orders.service. */
const HAS_TRADER_BEFORE_SHIPPING = ["ASSIGNED", "ACCEPTED", "RE_SCHEDULED"];
const CANCELLABLE = ["PENDING", "CONFIRMED", "ASSIGNED", "ACCEPTED", "RE_SCHEDULED", "DELIVERY_FAILED"];

const SHIPPING_CLASSES: Array<[string, string]> = [
  ["SMALL", "صغيرة"],
  ["MEDIUM", "متوسطة (تروسيكل)"],
  ["LARGE", "كبيرة"],
  ["VERY_LARGE", "كبيرة جدًا"],
];

const FAILURE_REASONS: Array<[string, string]> = [
  ["CLIENT_NOT_AVAILABLE", "العميل غير متاح"],
  ["CLIENT_REFUSED", "رفض العميل الاستلام"],
  ["PAYMENT_NOT_READY", "المبلغ غير جاهز"],
  ["SITE_NOT_READY", "الموقع غير جاهز"],
  ["OTHER", "سبب آخر"],
];

const TITLES: Record<Action, { title: string; description: string; confirm: string }> = {
  assign: {
    title: "إسناد الطلب لتاجر",
    description: "التجار مرتبون كما يختارهم النظام: صاحب السعر المعروض أولًا، ثم أرخص مورّد مؤهَّل. الإسناد اليدوي تجاوز مسجَّل، ويُخصم المخزون من التاجر فورًا.",
    confirm: "إسناد",
  },
  reassign: {
    title: "تغيير التاجر",
    description: "سيُسحب الطلب من التاجر الحالي ويُرسل إلى التاجر الجديد، ويعود المخزون إلى الأول. سيصل إشعار إلى التاجر الحالي.",
    confirm: "تغيير التاجر",
  },
  unassign: {
    title: "إلغاء الإسناد",
    description: "سيعود الطلب إلى «بانتظار إسناد» ويعود المخزون إلى التاجر. سيحاول النظام إسناده مرة أخرى تلقائيًا، أو يمكنك إسناده بنفسك.",
    confirm: "إلغاء الإسناد",
  },
  ship: {
    title: "تسجيل الشحن",
    description: "سجّل أن التاجر شحن الطلب. اختر حجم الشحنة لتُحتسب تكلفة الشحن.",
    confirm: "تم الشحن",
  },
  deliver: {
    title: "تسجيل التسليم",
    description: "سجّل أن العميل استلم الطلب. تُحتسب العمولة على التاجر بعد التسليم.",
    confirm: "تم التسليم",
  },
  fail: {
    title: "تعذر التسليم",
    description: "سجّل سبب عدم التسليم. يمكنك إعادة الجدولة بعد ذلك.",
    confirm: "تسجيل تعذر التسليم",
  },
  confirmFault: {
    title: "تأكيد إن التعذر بسبب العميل",
    description: "أفاد المورّد بأن التسليم فشل بسبب العميل. يحتسب التأكيد هذه المرة على العميل (وقد يصل الأمر إلى إيقاف حسابه) ويطبّق أي غرامة. تأكد من المورّد أو العميل أولًا.",
    confirm: "تأكيد",
  },
  dismissFault: {
    title: "رفض ادعاء المورد",
    description: "لن يُحاسب العميل على هذه المرة ولن تُطبّق عليه أي غرامة.",
    confirm: "رفض الادعاء",
  },
  cancel: {
    title: "إلغاء الطلب الفرعي",
    description: "الإلغاء نهائي. يعود المخزون إلى التاجر، وسيصل إشعار إلى التاجر والعميل.",
    confirm: "إلغاء الطلب الفرعي",
  },
};

const errorMessage = (error: unknown, fallback: string) => {
  const message = isAxiosError(error) ? error.response?.data?.message : undefined;
  return Array.isArray(message) ? message.join("، ") : message || fallback;
};

const traderLabel = (t: AvailableTrader) => t.companyName || t.user?.name || t.id.slice(0, 8);

/** The fields of a sub-order these controls read. */
export interface ControllableSubOrder {
  id: string;
  status: string;
  traderId?: string | null;
  /** Set by a delivery-failure report; penaltyStatus PENDING_REVIEW awaits an admin. */
  deliveryFailureReason?: { penaltyStatus?: string; reason?: string } | null;
}

export function SubOrderControls({ subOrder, onChanged }: { subOrder: ControllableSubOrder; onChanged: () => void }) {
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [shippingClass, setShippingClass] = useState("SMALL");
  const [failureReason, setFailureReason] = useState("CLIENT_NOT_AVAILABLE");
  const [traders, setTraders] = useState<AvailableTrader[] | null>(null);
  const [traderId, setTraderId] = useState("");
  const [busy, setBusy] = useState(false);

  const status: string = subOrder.status;
  const hasTrader = Boolean(subOrder.traderId);
  const beforeShipping = hasTrader && HAS_TRADER_BEFORE_SHIPPING.includes(status);
  // A supplier's customer-fault claim does nothing until an admin rules on it.
  const faultPending = subOrder.deliveryFailureReason?.penaltyStatus === "PENDING_REVIEW";

  const open = async (next: Action) => {
    setAction(next);
    setReason("");
    setNotes("");
    setTraderId("");
    if (next === "assign" || next === "reassign") {
      setTraders(null);
      try {
        const list: AvailableTrader[] = await apiClient.getAvailableTradersForSubOrder(subOrder.id);
        setTraders(list.filter((t) => !t.isCurrent && t.id !== subOrder.traderId));
      } catch (error) {
        setTraders([]);
        toast.error(errorMessage(error, "تعذر تحميل التجار"));
      }
    }
  };

  // A manual assignment overrides the supplier selection: always say why (audit).
  const needsReason = action === "assign" || action === "reassign" || action === "unassign" || action === "cancel";
  const needsTrader = action === "assign" || action === "reassign";
  const canSubmit =
    !busy &&
    (!needsReason || reason.trim().length >= 2) &&
    (!needsTrader || Boolean(traderId)) &&
    (action !== "fail" || failureReason !== "OTHER" || notes.trim().length > 0);

  const submit = async () => {
    if (!action || !canSubmit) return;
    setBusy(true);
    try {
      switch (action) {
        case "assign":
          await apiClient.assignSubOrder(subOrder.id, traderId, reason.trim());
          break;
        case "reassign":
          await apiClient.reassignSubOrder(subOrder.id, traderId, reason.trim());
          break;
        case "unassign":
          await apiClient.unassignSubOrder(subOrder.id, reason.trim());
          break;
        case "ship":
          await apiClient.adminUpdateSubOrderStatus(subOrder.id, { status: "SHIPPED", shippingClass });
          break;
        case "deliver":
          await apiClient.adminUpdateSubOrderStatus(subOrder.id, { status: "DELIVERED" });
          break;
        case "fail":
          await apiClient.reportSubOrderDeliveryFailure(subOrder.id, failureReason, notes.trim() || undefined);
          break;
        case "cancel":
          await apiClient.adminUpdateSubOrderStatus(subOrder.id, { status: "CANCELLED", reason: reason.trim() });
          break;
        case "confirmFault":
        case "dismissFault":
          await apiClient.reviewCustomerFaultPenalty(
            subOrder.id,
            action === "confirmFault" ? "CONFIRM" : "DISMISS",
            notes.trim() || undefined,
          );
          break;
      }
      toast.success("تم");
      setAction(null);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, "تعذر تنفيذ العملية"));
    } finally {
      setBusy(false);
    }
  };

  const buttons: Array<{ key: Action; label: string; icon: LucideIcon; className?: string; show: boolean }> = [
    { key: "assign", label: "إسناد لتاجر", icon: UserPlus, className: "bg-blue-600 hover:bg-blue-700 text-white", show: !hasTrader && status === "CONFIRMED" },
    { key: "ship", label: "تم الشحن", icon: Truck, show: hasTrader && ["ASSIGNED", "ACCEPTED"].includes(status) },
    { key: "deliver", label: "تم التسليم", icon: CheckCircle2, className: "bg-green-600 hover:bg-green-700 text-white", show: status === "SHIPPED" },
    { key: "fail", label: "تعذر التسليم", icon: XCircle, show: status === "SHIPPED" },
    { key: "reassign", label: "تغيير التاجر", icon: Repeat, show: beforeShipping },
    { key: "unassign", label: "إلغاء الإسناد", icon: UserMinus, show: beforeShipping },
    { key: "confirmFault", label: "تأكيد إنه خطأ العميل", icon: ShieldCheck, className: "bg-amber-600 hover:bg-amber-700 text-white", show: faultPending },
    { key: "dismissFault", label: "رفض ادعاء المورد", icon: ShieldX, show: faultPending },
    { key: "cancel", label: "إلغاء", icon: Ban, className: "text-red-600 border-red-300 hover:bg-red-50", show: CANCELLABLE.includes(status) },
  ];
  const visible = buttons.filter((b) => b.show);
  if (visible.length === 0) return null;

  const copy = action ? TITLES[action] : null;
  const selected = traders?.find((t) => t.id === traderId);

  return (
    <>
      {faultPending && (
        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>المورد سجّل إن التسليم فشل بسبب العميل. محتاج مراجعتك قبل ما يتحسب على العميل.</span>
        </div>
      )}
      <div className="flex flex-wrap gap-2 pt-2 border-t">
        {visible.map(({ key, label, icon: Icon, className }) => (
          <Button key={key} size="sm" variant={className?.includes("text-white") ? "default" : "outline"} className={className} onClick={() => open(key)}>
            <Icon className="h-4 w-4 me-1" />
            {label}
          </Button>
        ))}
      </div>

      <Dialog open={action !== null} onOpenChange={(o) => !o && !busy && setAction(null)}>
        <DialogContent dir="rtl">
          {copy && (
            <DialogHeader>
              <DialogTitle>{copy.title}</DialogTitle>
              <DialogDescription>{copy.description}</DialogDescription>
            </DialogHeader>
          )}

          <div className="space-y-4 py-2">
            {needsTrader && (
              <div className="space-y-2">
                <Label>التاجر</Label>
                {traders === null ? (
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                ) : traders.length === 0 ? (
                  <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-3">
                    لا يوجد تاجر آخر لديه كل الأصناف بالكمية المطلوبة حاليًا.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {traders.map((t) => {
                      const losing = (t.platformMargin ?? 0) < 0;
                      return (
                        <label
                          key={t.id}
                          className={`flex items-center justify-between gap-3 rounded-md border p-3 cursor-pointer ${traderId === t.id ? "border-blue-500 bg-blue-50" : ""} ${losing ? "opacity-60" : ""}`}
                        >
                          <span className="flex items-center gap-2">
                            <input type="radio" name="trader" value={t.id} checked={traderId === t.id} disabled={losing} onChange={() => setTraderId(t.id)} />
                            <span className="flex flex-col">
                              <span className="font-medium">
                                {t.rank ? <span className="text-muted-foreground me-1">{t.rank}.</span> : null}
                                {traderLabel(t)}
                                {t.recommended ? (
                                  <span className="ms-2 rounded bg-green-100 px-1.5 py-0.5 text-[11px] text-green-800">اختيار النظام</span>
                                ) : null}
                              </span>
                              {t.reasonLabel ? <span className="text-xs text-muted-foreground">{t.reasonLabel.ar}</span> : null}
                              {t.skips && t.skips.length > 0 ? (
                                <span className="text-xs text-amber-700">
                                  غير مؤهَّل تلقائيًا: {t.skips.map((k) => k.ar).join("، ")}
                                </span>
                              ) : null}
                            </span>
                          </span>
                          {t.traderCost !== undefined && (
                            <span className="text-xs text-end">
                              <span className="block">سعر التاجر: {formatCurrency(t.traderCost)}</span>
                              <span className={`block ${losing ? "text-red-600" : "text-green-700"}`}>
                                {losing ? `خسارة ${formatCurrency(-(t.platformMargin ?? 0))}` : `ربح المنصة ${formatCurrency(t.platformMargin ?? 0)}`}
                              </span>
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}
                {selected && (selected.platformMargin ?? 0) >= 0 && (
                  <p className="text-xs text-muted-foreground">سيُسند إلى {traderLabel(selected)}.</p>
                )}
              </div>
            )}

            {action === "ship" && (
              <div className="space-y-2">
                <Label htmlFor="shippingClass">حجم الشحنة</Label>
                <select id="shippingClass" className="w-full rounded-md border px-3 py-2 text-sm bg-background" value={shippingClass} onChange={(e) => setShippingClass(e.target.value)}>
                  {SHIPPING_CLASSES.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            )}

            {action === "fail" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="failureReason">السبب</Label>
                  <select id="failureReason" className="w-full rounded-md border px-3 py-2 text-sm bg-background" value={failureReason} onChange={(e) => setFailureReason(e.target.value)}>
                    {FAILURE_REASONS.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="failureNotes">ملاحظات {failureReason === "OTHER" ? "(مطلوبة)" : "(اختياري)"}</Label>
                  <Textarea id="failureNotes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
              </>
            )}

            {(action === "confirmFault" || action === "dismissFault") && (
              <div className="space-y-2">
                <Label htmlFor="reviewNote">ملاحظة (اختياري — تُسجَّل مع القرار)</Label>
                <Textarea id="reviewNote" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
              </div>
            )}

            {needsReason && (
              <div className="space-y-2">
                <Label htmlFor="actionReason">السبب (مطلوب — يظهر في تاريخ الطلب)</Label>
                <Textarea id="actionReason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثلًا: التاجر لا يرد" />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setAction(null)} disabled={busy}>
              رجوع
            </Button>
            <Button
              onClick={submit}
              disabled={!canSubmit}
              className={action === "cancel" || action === "unassign" ? "bg-red-600 hover:bg-red-700 text-white" : undefined}
            >
              {busy && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
              {copy?.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
