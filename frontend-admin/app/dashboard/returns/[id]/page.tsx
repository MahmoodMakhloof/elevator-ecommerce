"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  CheckCircle,
  ClipboardList,
  Loader2,
  MessageSquare,
  Package,
  ShieldCheck,
  Store,
  User,
  Wallet,
  XCircle,
} from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { arabicErrorMessage, arabicLabel } from "@/lib/i18n";
import { formatMoney, formatNumber } from "@/lib/format/format";
import type { Tone } from "@/lib/status/status-tones";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DateText,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  Money,
  PageHeader,
  Section,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

const REFUND_METHODS = ["WALLET", "BANK_TRANSFER", "INSTAPAY", "CASH"];
const NEEDS_REFERENCE = ["BANK_TRANSFER", "INSTAPAY"];

/** Same local override as the returns list: PROCESSING waits on the admin. */
const RETURN_STATUS_TONES: Partial<Record<string, Tone>> = { PROCESSING: "warning" };

/** Forward moves an admin can push for a stuck return (the supplier normally does these). */
const FORWARD_LABELS: Record<string, string> = {
  UNDER_REVIEW: "نقل إلى قيد المراجعة",
  APPROVED: "الموافقة بدلًا من المورد",
  PROCESSING: "تأكيد استلام الأصناف",
};

type ApiError = { response?: { data?: { message?: unknown }; status?: number } };

export default function ReturnDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const [saving, setSaving] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [refundMethod, setRefundMethod] = useState("WALLET");
  const [refundReference, setRefundReference] = useState("");
  const { confirm, confirmDialog } = useConfirm();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: ret, error, loading, reload } = useAsync<any>(() => apiClient.getAdminReturn(id), [id]);

  useEffect(() => {
    if (!error) return;
    const err = error as ApiError;
    toast.error(arabicErrorMessage(err?.response?.data?.message, err?.response?.status));
  }, [error]);

  const changeStatus = async (status: string) => {
    if (!ret) return;
    const isRefund = status === "COMPLETED" && ret.returnType === "REFUND_ONLY";
    if (isRefund && NEEDS_REFERENCE.includes(refundMethod) && !refundReference.trim()) {
      toast.error("أدخل مرجع التحويل قبل إكمال المرتجع");
      return;
    }
    if ((status === "REJECTED" || status === "CANCELLED") && !notes.trim()) {
      toast.error("اكتب سبب الرفض أو الإلغاء في الملاحظات");
      return;
    }
    const description =
      status === "COMPLETED"
        ? isRefund
          ? `سيتم رد ${formatMoney(ret.refundableAmount || 0)} للعميل (${arabicLabel(refundMethod)}) وعكس عمولة المنصة.`
          : "تأكيد تسليم الصنف البديل للعميل وإكمال المرتجع."
        : `ستتغير حالة المرتجع إلى «${arabicLabel(status)}».`;
    const destructive = status === "REJECTED" || status === "CANCELLED";
    const { confirmed } = await confirm({
      title:
        status === "COMPLETED"
          ? "إكمال المرتجع؟"
          : status === "REJECTED"
            ? "رفض المرتجع؟"
            : status === "CANCELLED"
              ? "إلغاء المرتجع؟"
              : "تغيير حالة المرتجع؟",
      description,
      confirmLabel: status === "REJECTED" ? "رفض" : "تأكيد",
      cancelLabel: "رجوع",
      tone: destructive ? "destructive" : "default",
    });
    if (!confirmed) return;

    setSaving(status);
    try {
      await apiClient.adminUpdateReturnStatus(ret.id, {
        status,
        notes: notes.trim() || undefined,
        ...(isRefund ? { refundMethod, refundReference: refundReference.trim() || undefined } : {}),
      });
      toast.success("تم تحديث حالة المرتجع");
      setNotes("");
      setRefundReference("");
      await reload();
    } catch (e) {
      const err = e as ApiError;
      toast.error(arabicErrorMessage(err?.response?.data?.message, err?.response?.status));
    } finally {
      setSaving(null);
    }
  };

  if (loading && !ret) {
    return (
      <div>
        <PageHeader title="تفاصيل المرتجع" backHref="/dashboard/returns" backLabel="المرتجعات" />
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (!ret) {
    return (
      <div>
        <PageHeader title="تفاصيل المرتجع" backHref="/dashboard/returns" backLabel="المرتجعات" />
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  }

  const allowed: string[] = ret.allowedTransitions || [];
  const canComplete = allowed.includes("COMPLETED");
  const forwardMoves = allowed.filter((s) => FORWARD_LABELS[s]);
  const isTerminal = allowed.length === 0;
  const spin = <Loader2 className="animate-spin" aria-hidden="true" />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="mb-0 md:mb-0"
        title="تفاصيل المرتجع"
        description={<bdi dir="ltr">{ret.returnNumber}</bdi>}
        backHref="/dashboard/returns"
        backLabel="المرتجعات"
        meta={<StatusBadge status={ret.status} tone={RETURN_STATUS_TONES[ret.status]} />}
      />

      {ret.escalatedAt ? (
        <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft p-3 text-sm text-warning-text">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            تم تصعيده للإدارة بتاريخ <DateText value={ret.escalatedAt} withTime /> لتأخر مراجعة المورد
          </span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="حالة المرتجع" icon={<ClipboardList />}>
          <InfoList>
            <InfoRow label="الحالة" value={<StatusBadge status={ret.status} tone={RETURN_STATUS_TONES[ret.status]} />} />
            <InfoRow
              label="النوع"
              value={
                <span className="flex flex-wrap items-center gap-2">
                  {arabicLabel(ret.returnType)}
                  {ret.isShippingError ? <Badge variant="danger">شحن خاطئ</Badge> : null}
                </span>
              }
            />
            <InfoRow label="تاريخ الطلب" value={<DateText value={ret.requestedAt} withTime />} />
            {ret.reviewedAt ? <InfoRow label="تاريخ المراجعة" value={<DateText value={ret.reviewedAt} withTime />} /> : null}
            {ret.completedAt ? <InfoRow label="تاريخ الإكمال" value={<DateText value={ret.completedAt} withTime />} /> : null}
          </InfoList>
        </Section>

        <Section title="العميل" icon={<User />}>
          <InfoList>
            <InfoRow label="الاسم" value={ret.user?.name || "عميل"} />
            <InfoRow label="البريد الإلكتروني" value={ret.user?.email} ltr copyable />
            <InfoRow label="الهاتف" value={ret.user?.phone} ltr copyable />
            <InfoRow
              label="الطلب"
              value={
                <span className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/dashboard/orders/${ret.orderId}`} className="text-primary hover:underline">
                    <bdi dir="ltr">{ret.order?.orderNumber || ret.orderId?.slice(-6)}</bdi>
                  </Link>
                  <span className="text-muted-foreground">({arabicLabel(ret.order?.paymentStatus)})</span>
                </span>
              }
            />
          </InfoList>
        </Section>

        <Section
          title="المورد"
          icon={<Store />}
          actions={
            ret.traderId ? (
              <Button asChild variant="link" size="sm" className="h-auto p-0">
                <Link href={`/dashboard/traders/${ret.traderId}`}>عرض المورد</Link>
              </Button>
            ) : null
          }
        >
          <InfoList>
            <InfoRow label="الاسم" value={ret.trader?.companyName || ret.trader?.user?.name || "غير معروف"} />
            <InfoRow label="التواصل" value={ret.trader?.phone || ret.trader?.user?.email} ltr />
          </InfoList>
          {ret.siblingReturns?.length > 0 ? (
            <div className="mt-3 flex flex-col gap-1.5 border-t border-border pt-3">
              <p className="text-xs font-semibold text-muted-foreground">مرتجعات أخرى من نفس الطلب:</p>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {ret.siblingReturns.map((s: any) => (
                <Link
                  key={s.id}
                  href={`/dashboard/returns/${s.id}`}
                  className="flex items-center justify-between gap-2 rounded-sm text-xs hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0 truncate">
                    <bdi dir="ltr">{s.returnNumber}</bdi> — {s.traderName || "مورد"}
                  </span>
                  <StatusBadge status={s.status} tone={RETURN_STATUS_TONES[s.status]} />
                </Link>
              ))}
            </div>
          ) : null}
        </Section>
      </div>

      <Section title="سبب المرتجع" icon={<MessageSquare />}>
        <div className="flex flex-col gap-3">
          <p className="text-sm">{ret.reason}</p>
          {ret.notes ? (
            <div className="rounded-md border border-border bg-muted p-3">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">الملاحظات:</p>
              <p className="whitespace-pre-wrap text-sm">{ret.notes}</p>
            </div>
          ) : null}
        </div>
      </Section>

      <Section title="الأصناف المرتجعة" icon={<Package />}>
        <ul className="flex flex-col divide-y divide-border">
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {ret.returnItems?.map((item: any) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{item.orderItem?.item?.nameAr || item.orderItem?.item?.name || "صنف"}</p>
                <p className="text-sm text-muted-foreground">الكمية: {formatNumber(item.quantity)}</p>
                {item.reason ? <p className="text-xs text-muted-foreground">السبب: {item.reason}</p> : null}
                {item.exchangeItem ? (
                  <p className="mt-1 text-xs">
                    البديل: {item.exchangeItem.nameAr || item.exchangeItem.name} ×{" "}
                    {formatNumber(item.exchangeQuantity || 1)}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col items-end gap-0.5 text-sm">
                <p>
                  سعر العميل: <Money amount={Number(item.orderItem?.price || 0)} />
                </p>
                {item.orderItem?.internalSupplierPrice != null ? (
                  <p className="text-muted-foreground">
                    سعر المورد: <Money amount={Number(item.orderItem.internalSupplierPrice)} />
                  </p>
                ) : null}
                <p className="font-semibold">
                  المجموع: <Money amount={Number(item.orderItem?.price || 0) * item.quantity} />
                </p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-end border-t border-border pt-3 text-base font-semibold">
          قيمة المرتجع:&nbsp;<Money amount={ret.refundableAmount || 0} />
        </div>
      </Section>

      {ret.refundedAt ? (
        <Section title="رد المبلغ للعميل" icon={<Wallet />} className="border-success/40">
          <InfoList className="md:grid md:grid-cols-2 md:gap-x-8 md:divide-y-0">
            <InfoRow label="المبلغ" value={<Money amount={Number(ret.refundAmount || 0)} />} />
            <InfoRow label="الطريقة" value={arabicLabel(ret.refundMethod)} />
            <InfoRow label="المرجع" value={ret.refundReference} ltr copyable />
            <InfoRow label="التاريخ" value={<DateText value={ret.refundedAt} withTime />} />
          </InfoList>
        </Section>
      ) : null}

      {!isTerminal ? (
        <Section
          title="إجراءات الإدارة"
          icon={<ShieldCheck />}
          className="border-primary/30"
          description={
            ret.status === "PROCESSING"
              ? "استلم المورد الأصناف. راجع الحالة ثم أكمل المرتجع."
              : "المرتجع ما زال لدى المورد. يمكنك دفعه للأمام إذا تأخر، أو رفضه/إلغاؤه."
          }
        >
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="notes">ملاحظات (مطلوبة عند الرفض أو الإلغاء)</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="اكتب ملاحظات الإدارة..."
              />
            </div>

            {canComplete && ret.returnType === "REFUND_ONLY" ? (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="refundMethod">طريقة رد المبلغ</Label>
                  <Select value={refundMethod} onValueChange={setRefundMethod}>
                    <SelectTrigger id="refundMethod">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {REFUND_METHODS.map((m) => (
                        <SelectItem key={m} value={m}>
                          {arabicLabel(m)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {refundMethod === "WALLET" ? (
                    <p className="text-xs text-muted-foreground">سيُضاف المبلغ تلقائيًا إلى محفظة العميل.</p>
                  ) : null}
                  {ret.order?.paymentStatus !== "PAID" ? (
                    <p className="text-xs text-warning-text">الطلب غير مدفوع، لذلك لن يُسجل رد مبلغ.</p>
                  ) : null}
                </div>
                {refundMethod !== "WALLET" ? (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="refundReference">
                      مرجع التحويل {NEEDS_REFERENCE.includes(refundMethod) ? "(مطلوب)" : "(اختياري)"}
                    </Label>
                    <Input
                      id="refundReference"
                      dir="ltr"
                      value={refundReference}
                      onChange={(e) => setRefundReference(e.target.value)}
                      placeholder="رقم العملية أو الإيصال"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-3">
              {canComplete ? (
                <Button variant="electric" onClick={() => changeStatus("COMPLETED")} disabled={!!saving}>
                  {saving === "COMPLETED" ? spin : <CheckCircle aria-hidden="true" />}
                  {ret.returnType === "REFUND_ONLY" ? "إكمال المرتجع ورد المبلغ" : "إكمال المرتجع (تم تسليم البديل)"}
                </Button>
              ) : null}
              {forwardMoves.map((s) => (
                <Button key={s} variant="outline" onClick={() => changeStatus(s)} disabled={!!saving}>
                  {saving === s ? spin : <ArrowUpRight aria-hidden="true" />}
                  {FORWARD_LABELS[s]}
                </Button>
              ))}
              {allowed.includes("REJECTED") ? (
                <Button variant="destructive" onClick={() => changeStatus("REJECTED")} disabled={!!saving}>
                  {saving === "REJECTED" ? spin : <XCircle aria-hidden="true" />}
                  رفض المرتجع
                </Button>
              ) : null}
              {allowed.includes("CANCELLED") ? (
                <Button variant="outline" onClick={() => changeStatus("CANCELLED")} disabled={!!saving}>
                  {saving === "CANCELLED" ? spin : <Ban aria-hidden="true" />}
                  إلغاء المرتجع
                </Button>
              ) : null}
            </div>
          </div>
        </Section>
      ) : null}

      {confirmDialog}
    </div>
  );
}
