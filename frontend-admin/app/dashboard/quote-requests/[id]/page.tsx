"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  CreditCard,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  StickyNote,
  Truck,
  User,
  XCircle,
} from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import { formatCairoDate } from "@/lib/service-requests";
import { cn } from "@/lib/utils";
import {
  CANCELLABLE,
  NEXT_STATUS,
  ORDER_STATUSES,
  PAYMENT_PREFERENCE_LABELS,
  PRICEABLE,
  draftFrom,
  draftTotals,
  toSendQuoteInput,
  type DraftLine,
  type QuoteRequestDetail,
} from "@/lib/quote-requests";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, InfoList, InfoRow, LoadingState, Money, PageHeader, Section, useConfirm } from "@/components/admin";
import { QuoteStatus } from "@/components/quote-requests/quote-status";

const BACK = { backHref: "/dashboard/quote-requests", backLabel: "طلبات عرض السعر" };

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (typeof msg === "string" && msg) return msg;
  }
  return fallback;
}

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("المتصفح منع النسخ");
  }
}

export default function QuoteRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, reload } = useAsync<QuoteRequestDetail>(
    () => apiClient.getQuoteRequest(params.id),
    [params.id],
  );
  const [request, setRequest] = useState<QuoteRequestDetail | null>(null);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [terms, setTerms] = useState({ shipping: "", deliveryDays: "", validDays: "3", customerNote: "", adminNotes: "" });
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  // Every load (and every action's response) resets the draft to what is saved.
  const adopt = (r: QuoteRequestDetail) => {
    setRequest(r);
    setLines(draftFrom(r));
    setTerms({
      shipping: r.shippingFee != null ? String(r.shippingFee) : "",
      deliveryDays: r.deliveryDays != null ? String(r.deliveryDays) : "",
      validDays: "3",
      customerNote: r.customerNote ?? "",
      adminNotes: r.adminNotes ?? "",
    });
    setNotes(r.adminNotes ?? "");
  };
  useEffect(() => {
    if (data) adopt(data);
  }, [data]);
  useEffect(() => {
    if (error) toast.error(errorMessage(error, "تعذّر تحميل الطلب"));
  }, [error]);

  const totals = useMemo(() => draftTotals(lines, terms.shipping), [lines, terms.shipping]);

  if (loading && !request) {
    return (
      <div>
        <PageHeader title="طلب عرض سعر" {...BACK} />
        <LoadingState variant="detail" />
      </div>
    );
  }
  if (!request) {
    return (
      <div>
        <PageHeader title="طلب عرض سعر" {...BACK} />
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  }

  const editable = PRICEABLE.includes(request.status);
  const next = NEXT_STATUS[request.status];
  const setLine = (id: string, patch: Partial<DraftLine>) =>
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const send = async (confirmLowMargin = false) => {
    const body = toSendQuoteInput(lines, terms);
    if (!body) {
      toast.error("حط سعر بيع لكل الأصناف");
      return;
    }
    setSending(true);
    try {
      const res = await apiClient.sendQuote(request.id, { ...body, confirmLowMargin });
      adopt(res);
      toast.success(res.whatsappQueued ? "العرض اتبعت — وهيوصل العميل على واتساب تلقائي" : "العرض اتحفظ — ابعته للعميل على واتساب");
    } catch (err) {
      const payload = isAxiosError(err) ? (err.response?.data as { code?: string; margin?: number; floor?: number }) : undefined;
      if (payload?.code === "QUOTE_MARGIN_BELOW_FLOOR") {
        setSending(false);
        const { confirmed } = await confirm({
          title: "الهامش أقل من الحد الأدنى",
          description: `هامش العرض ${payload.margin?.toFixed(1)}% والحد الأدنى ${payload.floor}%. تبعته برضه؟`,
          confirmLabel: "ابعت برضه",
          cancelLabel: "راجع الأسعار",
        });
        if (confirmed) await send(true);
        return;
      }
      toast.error(errorMessage(err, "تعذّر إرسال العرض"));
    } finally {
      setSending(false);
    }
  };

  const run = async (key: string, action: () => Promise<QuoteRequestDetail>, done: string) => {
    setBusy(key);
    try {
      adopt(await action());
      toast.success(done);
    } catch (err) {
      toast.error(errorMessage(err, "تعذّر تنفيذ الإجراء"));
    } finally {
      setBusy(null);
    }
  };

  const moveNext = async () => {
    if (!next) return;
    const { confirmed } = await confirm({ title: next.label, description: `الطلب ${request.reference} هينتقل للمرحلة دي.`, confirmLabel: "تأكيد" });
    if (confirmed) await run("next", () => apiClient.updateQuoteRequestStatus(request.id, next.status), "اتحدّث");
  };
  const cancel = async () => {
    const { confirmed, reason } = await confirm({
      title: "إلغاء الطلب",
      description: "العميل هيشوف إن الطلب اتلغى.",
      tone: "destructive",
      withReason: true,
      reasonLabel: "السبب",
      confirmLabel: "ألغِ الطلب",
      cancelLabel: "تراجع",
    });
    if (confirmed) await run("cancel", () => apiClient.updateQuoteRequestStatus(request.id, "CANCELLED", reason || undefined), "اتلغى");
  };

  const marginLow = totals.marginPercent != null && totals.marginPercent < 10;

  return (
    <div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            طلب عرض سعر <bdi dir="ltr">{request.reference}</bdi>
          </span>
        }
        description={`وصل ${formatCairoDate(request.createdAt)} — مونترا هي اللي بتوفّر الطلب ده`}
        actions={<QuoteStatus status={request.status} />}
        {...BACK}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Section
            title={editable ? "التسعير" : "الأصناف والأسعار"}
            description={
              editable
                ? "سعّر كل صنف بعد ما تكلّم المصدر. التكلفة والمصدر داخليين — العميل بيشوف سعر البيع بس."
                : "العرض اتقفل — الأسعار دي اللي اتوافق عليها."
            }
            flush
          >
            <ul className="divide-y divide-border">
              {request.items.map((item) => {
                const line = lines.find((l) => l.id === item.id);
                if (!line) return null;
                return (
                  <li key={item.id} className="flex flex-col gap-3 p-4" data-testid="quote-line">
                    <div className="flex items-center gap-3">
                      <div className="size-14 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
                        {item.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.image} alt="" className="size-full object-contain" />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{item.itemNameAr || item.itemName}</p>
                        {item.itemNameAr ? <p className="text-xs text-muted-foreground">{item.itemName}</p> : null}
                      </div>
                      <span className="shrink-0 rounded-md bg-muted px-2 py-1 text-sm font-semibold">× {formatNumber(item.quantity)}</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label htmlFor={`cost-${item.id}`} className="text-xs">التكلفة للوحدة (داخلي)</Label>
                        <Input
                          id={`cost-${item.id}`}
                          inputMode="decimal"
                          dir="ltr"
                          disabled={!editable}
                          value={line.unitCost}
                          onChange={(e) => setLine(item.id, { unitCost: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`price-${item.id}`} className="text-xs">سعر البيع للوحدة</Label>
                        <Input
                          id={`price-${item.id}`}
                          inputMode="decimal"
                          dir="ltr"
                          disabled={!editable}
                          value={line.unitPrice}
                          onChange={(e) => setLine(item.id, { unitPrice: e.target.value })}
                          aria-invalid={editable && !line.unitPrice.trim() ? true : undefined}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`source-${item.id}`} className="text-xs">المصدر (داخلي)</Label>
                        <Input
                          id={`source-${item.id}`}
                          disabled={!editable}
                          placeholder="اسم المورد / التليفون"
                          value={line.sourceNote}
                          onChange={(e) => setLine(item.id, { sourceNote: e.target.value })}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title="شروط العرض">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="q-shipping">الشحن</Label>
                <Input id="q-shipping" inputMode="decimal" dir="ltr" disabled={!editable} placeholder="0 = مجاني" value={terms.shipping} onChange={(e) => setTerms({ ...terms, shipping: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="q-days">التوصيل خلال (يوم)</Label>
                <Input id="q-days" inputMode="numeric" dir="ltr" disabled={!editable} value={terms.deliveryDays} onChange={(e) => setTerms({ ...terms, deliveryDays: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="q-valid">العرض ساري (يوم)</Label>
                <Input id="q-valid" inputMode="numeric" dir="ltr" disabled={!editable} value={terms.validDays} onChange={(e) => setTerms({ ...terms, validDays: e.target.value })} />
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="q-note">ملاحظة للعميل</Label>
                <Textarea id="q-note" rows={2} disabled={!editable} placeholder="مثلاً: السعر شامل التركيب" value={terms.customerNote} onChange={(e) => setTerms({ ...terms, customerNote: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="q-admin">ملاحظات داخلية</Label>
                <Textarea id="q-admin" rows={2} disabled={!editable} value={terms.adminNotes} onChange={(e) => setTerms({ ...terms, adminNotes: e.target.value })} />
              </div>
            </div>

            <dl className="mt-4 grid gap-2 rounded-lg bg-muted/50 p-3 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">المنتجات</dt><dd><Money amount={totals.subtotal} decimals={2} /></dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">الشحن</dt><dd><Money amount={totals.shipping} decimals={2} /></dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">التكلفة</dt><dd>{totals.cost != null ? <Money amount={totals.cost} decimals={2} /> : "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">الربح</dt><dd>{totals.profit != null ? <Money amount={totals.profit} decimals={2} colored /> : "—"}</dd></div>
              <div className="flex justify-between gap-2 sm:col-span-2 border-t border-border pt-2">
                <dt className="font-semibold">الإجمالي للعميل</dt>
                <dd className="text-lg font-bold" data-testid="draft-total"><Money amount={totals.total} decimals={2} /></dd>
              </div>
              {totals.marginPercent != null ? (
                <div className={cn("flex items-center gap-1.5 sm:col-span-2", marginLow ? "text-warning" : "text-muted-foreground")}>
                  {marginLow ? <AlertTriangle className="size-4" /> : null}
                  الهامش {totals.marginPercent.toFixed(1)}% على التكلفة
                </div>
              ) : null}
            </dl>

            {editable ? (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button onClick={() => send()} disabled={sending || !totals.complete}>
                  {sending ? <Loader2 className="animate-spin" /> : <Send className="rtl:-scale-x-100" />}
                  {request.status === "NEW" ? "ابعت عرض السعر" : "حدّث العرض وابعته تاني"}
                </Button>
                {!totals.complete ? (
                  <span className="text-sm text-muted-foreground">فاضل {formatNumber(totals.missing)} صنف من غير سعر</span>
                ) : null}
              </div>
            ) : null}
          </Section>
        </div>

        <div className="flex flex-col gap-4">
          <Section title="العميل" icon={<User />}>
            <InfoList>
              <InfoRow label="الاسم" value={request.contactName} />
              <InfoRow label="الموبايل" value={request.phone} ltr copyable />
              {request.email ? <InfoRow label="الإيميل" value={request.email} ltr /> : null}
              <InfoRow label="العنوان" value={[request.address, request.city, request.governorate].filter(Boolean).join("، ")} stacked />
              <InfoRow label="الدفع المفضّل" value={PAYMENT_PREFERENCE_LABELS[request.paymentPreference]} />
              <InfoRow label="حساب" value={request.userId ? "عميل مسجّل" : "زائر"} />
            </InfoList>
            {request.notes ? (
              <p className="mt-3 whitespace-pre-line rounded-md bg-muted/50 p-3 text-sm">{request.notes}</p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href={`tel:${request.phone}`}>
                  <Phone /> اتصل
                </a>
              </Button>
              {request.locationUrl ? (
                <Button variant="outline" size="sm" asChild>
                  <a href={request.locationUrl} target="_blank" rel="noopener noreferrer">
                    <MapPin /> الموقع
                  </a>
                </Button>
              ) : null}
            </div>
          </Section>

          <Section title="واتساب" icon={<MessageCircle />} description="العميل مش بيوصله رسائل منّا غير لو كلّمنا الأول — فابعت العرض من رقمك.">
            <div className="flex flex-col gap-2">
              {request.whatsappMessage ? (
                <>
                  <Button asChild>
                    <a href={request.whatsappUrl} target="_blank" rel="noopener noreferrer">
                      <MessageCircle /> ابعت العرض على واتساب
                    </a>
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => copy(request.whatsappMessage!, "نص العرض اتنسخ")}>
                    <ClipboardCopy /> انسخ نص العرض
                  </Button>
                </>
              ) : (
                <Button variant="outline" asChild>
                  <a href={request.whatsappUrl} target="_blank" rel="noopener noreferrer">
                    <MessageCircle /> كلّم العميل على واتساب
                  </a>
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => copy(request.customerLink, "لينك المتابعة اتنسخ")}>
                <ExternalLink /> انسخ لينك متابعة العميل
              </Button>
            </div>
          </Section>

          <Section title="التنفيذ" icon={<Truck />}>
            <InfoList>
              {request.quotedAt ? <InfoRow label="اتبعت العرض" value={formatCairoDate(request.quotedAt)} /> : null}
              {request.validUntil ? <InfoRow label="ساري لحد" value={formatCairoDate(request.validUntil)} /> : null}
              {request.respondedAt ? <InfoRow label="رد العميل" value={formatCairoDate(request.respondedAt)} /> : null}
              {request.declineReason ? <InfoRow label="سبب الرفض" value={request.declineReason} stacked /> : null}
              {request.cancelReason ? <InfoRow label="سبب الإلغاء" value={request.cancelReason} stacked /> : null}
            </InfoList>
            <div className="mt-3 flex flex-col gap-2">
              {next ? (
                <Button onClick={moveNext} disabled={busy !== null}>
                  {busy === "next" ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                  {next.label}
                </Button>
              ) : null}
              {ORDER_STATUSES.includes(request.status) ? (
                <Button
                  variant={request.paidAt ? "outline" : "secondary"}
                  disabled={busy !== null}
                  onClick={() =>
                    run("paid", () => apiClient.setQuoteRequestPaid(request.id, !request.paidAt), request.paidAt ? "اتشال تسجيل الدفع" : "اتسجّل الدفع")
                  }
                >
                  {busy === "paid" ? <Loader2 className="animate-spin" /> : <CreditCard />}
                  {request.paidAt ? `اتدفع ${formatCairoDate(request.paidAt)} — تراجع` : "سجّل إن العميل دفع"}
                </Button>
              ) : null}
              {CANCELLABLE.includes(request.status) ? (
                <Button variant="ghost" className="text-destructive" disabled={busy !== null} onClick={cancel}>
                  <XCircle /> إلغاء الطلب
                </Button>
              ) : null}
            </div>
          </Section>

          {!editable ? (
            <Section title="ملاحظات داخلية" icon={<StickyNote />}>
              <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={busy !== null || notes === (request.adminNotes ?? "")}
                onClick={() => run("notes", () => apiClient.updateQuoteRequestNotes(request.id, notes), "الملاحظات اتحفظت")}
              >
                احفظ
              </Button>
            </Section>
          ) : null}
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
