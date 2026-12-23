"use client";

/**
 * OWNER: agent "PROVIDERS". Phase 2 subscription: wallet (instant, wallet
 * currency only) or bank transfer + receipt (POST /upload/receipt, then
 * …/receipt; finance approves in the admin panel).
 */

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type Plan } from "../../technicians/_lib/api";
import { ProviderGate, useMyProvider } from "../_guard";
import { RowsSkeleton } from "../../technicians/_ui/list";
import { arMonths, pluralAr } from "@/lib/i18n/plural";

const STATUS: Record<string, [string, string]> = {
  PENDING: ["بانتظار الإيصال", "Waiting for receipt"],
  RECEIPT_SUBMITTED: ["قيد المراجعة", "Under review"],
  ACTIVE: ["مفعّل", "Active"],
  REJECTED: ["مرفوض", "Rejected"],
  CANCELLED: ["ملغى", "Cancelled"],
};

export function ProviderSubscriptionClient() {
  const { L, money } = useMarket();
  const { me, error } = useMyProvider("/provider/subscription");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [months, setMonths] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    servicesApi.plan().then(setPlan).catch((err) => toast.error(apiError(err, L("تعذّر تحميل الاشتراك", "Could not load the subscription"))));
  }, [L]);
  useEffect(() => {
    if (me?.profile) load();
  }, [me?.profile, load]);

  const pay = async (method: "WALLET" | "BANK_TRANSFER") => {
    setBusy(method);
    try {
      const r = await servicesApi.subscribe({ months, method });
      toast.success(r.subscription.status === "ACTIVE" ? L("تم تفعيل اشتراكك.", "Your subscription is active.") : L("حوّل المبلغ ثم ارفع صورة الإيصال.", "Transfer the amount, then upload the receipt."));
      load();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إتمام العملية", "Could not complete the payment")));
    } finally {
      setBusy(null);
    }
  };
  const attach = async (id: string, file: File | undefined) => {
    if (!file) return;
    setBusy(id);
    try {
      const { url } = await apiClient.uploadReceipt(file);
      await servicesApi.attachReceipt(id, url);
      toast.success(L("وصل الإيصال. سنفعّل اشتراكك بعد المراجعة.", "Receipt received. Your subscription starts after review."));
      load();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر رفع الإيصال", "Could not upload the receipt")));
    } finally {
      setBusy(null);
    }
  };
  const cancel = async (id: string) => {
    setBusy(id);
    try {
      await servicesApi.cancelSubscription(id);
      load();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر الإلغاء", "Could not cancel")));
    } finally {
      setBusy(null);
    }
  };

  const cur = plan?.currency ?? "";
  const d = plan?.currencyDecimals ?? 2;
  const bank = plan?.bankDetails ? Object.entries(plan.bankDetails).filter(([, v]) => !!v) : [];

  return (
    <ProviderGate me={me} error={error}>
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
        <h1 className="text-2xl font-bold">{L("الاشتراك", "Subscription")}</h1>
        <p className="text-sm text-muted-foreground">{L("المشتركون يردون على الطلبات بلا حدود ويظهرون أولًا في الدليل.", "Subscribers answer jobs without limits and appear first in the directory.")}</p>
        {!plan ? (
          <RowsSkeleton rows={3} />
        ) : (
          <>
            {plan.subscribedUntil && plan.tier !== "FREE" && (
              <Badge variant="success">{L(`اشتراكك ساري حتى ${new Date(plan.subscribedUntil).toLocaleDateString("en-GB")}`, `Subscribed until ${new Date(plan.subscribedUntil).toLocaleDateString("en-GB")}`)}</Badge>
            )}
            {plan.phase === "OPEN" ? (
              <section className="rounded-lg bg-card shadow-1 p-4 text-sm">{L("الاشتراكات غير مفعّلة حاليًا: الرد على الطلبات مجاني.", "Subscriptions are off for now: answering jobs is free.")}</section>
            ) : !plan.available ? (
              <section className="rounded-lg bg-card shadow-1 p-4 text-sm">{L("الاشتراك غير متاح في دولتك بعد.", "Subscriptions are not available in your country yet.")}</section>
            ) : (
              <section className="rounded-lg bg-card shadow-1 flex flex-col gap-4 p-4">
                <p className="text-lg font-bold">{L(`${money(plan.monthlyPrice ?? 0, cur, d)} شهريًا`, `${money(plan.monthlyPrice ?? 0, cur, d)} per month`)}</p>
                <p className="text-sm text-muted-foreground">{L(`الخطة المجانية: ${pluralAr(plan.freeJobsPerMonth, { one: "رد واحد", two: "ردان", few: "ردود", many: "ردًا", other: "رد" })} شهريًا`, `Free plan: ${plan.freeJobsPerMonth} answers per month`)}</p>
                <div className="flex flex-wrap gap-2">
                  {[1, 3, 6, 12].map((m) => (
                    <Button key={m} size="sm" variant={months === m ? "default" : "outline"} onClick={() => setMonths(m)}>
                      {L(arMonths(m), `${m} mo`)}
                    </Button>
                  ))}
                </div>
                <p className="font-semibold">{L("الإجمالي", "Total")}: {money((plan.monthlyPrice ?? 0) * months, cur, d)}</p>
                <div className="flex flex-wrap gap-2">
                  {plan.methods.wallet && (
                    <Button variant="electric" onClick={() => pay("WALLET")} disabled={!!busy}>
                      {busy === "WALLET" && <Loader2 className="animate-spin" />}
                      {L("ادفع من المحفظة", "Pay from wallet")} ({money(plan.walletBalance, plan.walletCurrency)})
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => pay("BANK_TRANSFER")} disabled={!!busy}>
                    {busy === "BANK_TRANSFER" && <Loader2 className="animate-spin" />}
                    {L("تحويل بنكي", "Bank transfer")}
                  </Button>
                </div>
              </section>
            )}
            {plan.history.length > 0 && <h2 className="font-semibold">{L("المدفوعات", "Payments")}</h2>}
            {plan.history.map((s) => (
              <section key={s.id} className="rounded-lg bg-card shadow-1 flex flex-col gap-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">
                    {money(s.amount, s.currency, d)} · {L(arMonths(s.months), `${s.months} mo`)}
                  </p>
                  <Badge variant={s.status === "ACTIVE" ? "success" : s.status === "REJECTED" ? "destructive" : "secondary"}>{L(...STATUS[s.status])}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{s.referenceCode} · {new Date(s.createdAt).toLocaleDateString("en-GB")}</p>
                {s.status === "REJECTED" && s.rejectionReason && <p className="text-xs text-destructive">{s.rejectionReason}</p>}
                {(s.status === "PENDING" || s.status === "RECEIPT_SUBMITTED") && (
                  <div className="space-y-2 rounded-md bg-muted p-3 text-sm">
                    <p>{L("حوّل المبلغ إلى الحساب التالي ثم ارفع صورة الإيصال:", "Transfer the amount to this account, then upload the receipt:")}</p>
                    {bank.map(([k, v]) => (
                      <p key={k} dir="auto" className="font-mono">{String(v)}</p>
                    ))}
                    <p>{L(`اكتب رقم المرجع في التحويل: ${s.referenceCode}`, `Write this reference in the transfer: ${s.referenceCode}`)}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer text-primary">
                        {busy === s.id ? <Loader2 className="inline animate-spin" /> : L("رفع صورة الإيصال", "Upload receipt photo")}
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => void attach(s.id, e.target.files?.[0])} />
                      </label>
                      <Button size="sm" variant="ghost" onClick={() => cancel(s.id)} disabled={!!busy}>{L("إلغاء", "Cancel")}</Button>
                    </div>
                  </div>
                )}
              </section>
            ))}
          </>
        )}
      </div>
    </ProviderGate>
  );
}
