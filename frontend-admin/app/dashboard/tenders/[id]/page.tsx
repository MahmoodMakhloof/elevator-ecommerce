"use client";

import { useTenderServiceLabel } from "@/lib/tender-services";
import { useState } from "react";
import { useParams } from "next/navigation";
import { EyeOff, Eye, FileText, Loader2, Lock, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { DateText, ErrorState, InfoList, InfoRow, LoadingState, PageHeader, Section, StatusBadge, useConfirm } from "@/components/admin";
import {
  TENDER_PAYMENT_METHOD_LABELS,
  TENDER_PAYMENT_PURPOSE_LABELS,
  TENDER_PAYMENT_STATUS_LABELS,
  TENDER_STATUS_LABELS,
  fmtAmount,
  tendersAdminApi,
} from "@/lib/tenders";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** One tender: details, who joined and whether they bid (amounts only after close), fees, moderation. */
export default function TenderAdminDetailPage() {
  const serviceLabel = useTenderServiceLabel();
  const { id } = useParams<{ id: string }>();
  const { data: t, error, loading, reload } = useAsync(() => tendersAdminApi.get(id), [id]);
  const { confirm, confirmDialog } = useConfirm();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      reload();
    } catch (err) {
      toast.error(apiErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  const openFile = async (url: string) => {
    try {
      const r = await tendersAdminApi.fileLink(url);
      window.open(r.url, "_blank", "noopener");
    } catch (err) {
      toast.error(apiErrorText(err));
    }
  };

  if (loading && !t) return <LoadingState variant="detail" />;
  if (error && !t) return <ErrorState error={error} onRetry={reload} />;
  if (!t) return null;
  const money = (n: number) => fmtAmount(n, t.currency);

  const hide = async () => {
    const { confirmed, reason } = await confirm({ title: "إخفاء المناقصة؟", description: "لا تستقبل شركات أو عروضًا جديدة وهي مخفية، ويُبلَّغ العميل بالسبب.", confirmLabel: "إخفاء", tone: "destructive", reasonRequired: true, reasonLabel: "السبب" });
    if (confirmed && reason?.trim()) void run(() => tendersAdminApi.hide(t.id, reason.trim()), "أُخفيت المناقصة");
  };
  const cancel = async () => {
    const policy = t.cancelPolicy;
    const { confirmed, reason } = await confirm({
      title: "إلغاء المناقصة؟",
      description: `تُرد رسوم دخول كل الشركات المنضمة. رسوم الإنشاء ${policy?.refundCreation ? "تُرد للعميل (لم تنضم أي شركة)" : "لا تُرد (انضمت شركات)"}. لا يمكن التراجع.`,
      confirmLabel: "إلغاء المناقصة",
      tone: "destructive",
      reasonRequired: true,
      reasonLabel: "السبب (يراه العميل)",
    });
    if (confirmed && reason?.trim()) void run(() => tendersAdminApi.cancel(t.id, reason.trim()), "أُلغيت المناقصة");
  };

  return (
    <div className="space-y-6">
      {confirmDialog}
      <PageHeader
        backHref="/dashboard/tenders"
        backLabel="المناقصات"
        title={t.title}
        description={`${t.reference} · ${(t.services as string[]).map((s) => serviceLabel(s)).join("، ")}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {t.hidden ? (
              <Button variant="outline" disabled={busy} onClick={() => void run(() => tendersAdminApi.unhide(t.id), "أُظهرت المناقصة")}><Eye aria-hidden="true" />إظهار</Button>
            ) : (
              <Button variant="outline" disabled={busy} onClick={() => void hide()}><EyeOff aria-hidden="true" />إخفاء</Button>
            )}
            {t.canCancel && (
              <Button variant="destructive" disabled={busy} onClick={() => void cancel()}>
                {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <XCircle aria-hidden="true" />}
                إلغاء مع الاسترداد
              </Button>
            )}
          </div>
        }
      />

      <Section title="البيانات">
        <InfoList>
          <InfoRow label="الحالة" value={<><StatusBadge status={t.status} label={TENDER_STATUS_LABELS[t.status]} />{t.hidden && <span className="ms-2 text-destructive">مخفية: {t.hideReason}</span>}</>} />
          <InfoRow label="العميل" value={<>{t.customer?.proCompanyName || t.customer?.name} <bdi dir="ltr" className="text-muted-foreground">{t.customer?.loginPhone ?? t.customer?.phone ?? ""}</bdi></>} />
          <InfoRow
            label="سجل العميل"
            value={t.customer?.record ? `${t.customer.record.published} منشورة · رُسّيت ${t.customer.record.awarded} · أُلغيت ${t.customer.record.cancelled} · نسبة الترسية ${t.customer.record.awardRate ?? "—"}%${t.customer.record.reliability?.average ? ` · تقييم الشركات ${t.customer.record.reliability.average}/5` : ""}` : "—"}
          />
          <InfoRow
            label="حجم المشروع"
            value={[t.scale?.buildingType, t.scale?.floors ? `${t.scale.floors} دور` : null, t.scale?.elevatorsCount ? `${t.scale.elevatorsCount} مصعد` : null, t.scale?.valueBand].filter(Boolean).join(" · ") || "—"}
          />
          {t.followUp && (
            <InfoRow label="«المشروع ماشي؟»" value={`العميل: ${t.followUp.mine ?? "—"} · الشركة: ${t.followUp.company ?? "—"}${t.companyReview ? ` · تقييم الشركة للعميل ${t.companyReview.rating}/5` : ""}`} />
          )}
          <InfoRow label="الدولة / المنطقة" value={<>{t.countryCode} {t.region?.nameAr ? `— ${t.region.nameAr}` : ""}</>} />
          <InfoRow label="الموعد النهائي" value={<><DateText value={t.deadline} withTime /></>} />
          <InfoRow label="رسوم الإنشاء / الدخول" value={<>{money(t.creationFee)} / {money(t.entryFee)}</>} />
          {t.cancelReason && <InfoRow label="سبب الإلغاء" value={<>{t.cancelReason} ({t.cancelledBy === "ADMIN" ? "الإدارة" : "العميل"})</>} />}
        </InfoList>
        {t.description && <p className="mt-4 whitespace-pre-line text-sm">{t.description}</p>}
        {t.files?.length > 0 && (
          <ul className="mt-3 space-y-1">
            {t.files.map((f: any) => (
              <li key={f.url}><button type="button" className="inline-flex items-center gap-1 text-sm text-primary hover:underline" onClick={() => void openFile(f.url)}><FileText className="size-4" aria-hidden="true" />{f.name}</button></li>
            ))}
          </ul>
        )}
        {t.items?.length > 0 && (
          <table className="mt-3 w-full text-sm">
            <tbody>{t.items.map((it: any) => (<tr key={it.id} className="border-b"><td className="p-1">{it.name}</td><td className="p-1 text-end">{it.quantity} {it.unit ?? ""}</td></tr>))}</tbody>
          </table>
        )}
      </Section>

      <Section title={`الشركات المنضمة (${t.participantsCount}) والعروض (${t.bidsCount})`}>
        {!t.bidsRevealed && (
          <p className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground"><Lock className="size-4" aria-hidden="true" />العروض مغلقة حتى الموعد النهائي: لا تظهر قيمتها لأحد، ولا للإدارة.</p>
        )}
        <table className="w-full text-sm">
          <thead><tr className="border-b text-muted-foreground"><th className="p-1 text-start">الشركة</th><th className="p-1 text-start">النوع</th><th className="p-1 text-start">الحالة</th><th className="p-1 text-start">العرض</th></tr></thead>
          <tbody>
            {t.participants.map((p: any) => {
              const bid = t.bids?.find((b: any) => b.participantId === p.id);
              return (
                <tr key={p.id} className="border-b">
                  <td className="p-1">{p.user?.proCompanyName || p.user?.name || "—"}</td>
                  <td className="p-1">{p.kind === "TRADER" ? "تاجر" : "شركة"}</td>
                  <td className="p-1">{p.status === "JOINED" ? "منضمة" : p.status === "REFUNDED" ? "مُستردة الرسوم" : "بانتظار الدفع"}</td>
                  <td className="p-1">
                    {bid ? (
                      <span>
                        <span className="font-semibold">{money(bid.totalAmount)}{bid.isWinner && " 🏆"}</span>
                        {Array.isArray(bid.breakdown) && bid.breakdown.length > 0 && (
                          <span className="block text-xs text-muted-foreground">
                            {bid.breakdown.map((x: any) => `${serviceLabel(x.service)}: ${money(x.amount)}`).join(" · ")}
                          </span>
                        )}
                      </span>
                    )
                      : p.bid ? (p.bid.status === "SUBMITTED" ? "قدّمت عرضًا" : "سحبت عرضها") : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Section>

      <Section title="الرسوم">
        <table className="w-full text-sm">
          <tbody>
            {t.payments.map((p: any) => (
              <tr key={p.id} className="border-b">
                <td className="p-1">{TENDER_PAYMENT_PURPOSE_LABELS[p.purpose]}</td>
                <td className="p-1">{TENDER_PAYMENT_METHOD_LABELS[p.method]}</td>
                <td className="p-1">{fmtAmount(p.amount, p.currency)}</td>
                <td className="p-1"><StatusBadge status={p.status} label={TENDER_PAYMENT_STATUS_LABELS[p.status]} /></td>
                <td className="p-1"><bdi dir="ltr">{p.referenceCode}</bdi></td>
                <td className="p-1"><DateText value={p.createdAt} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
