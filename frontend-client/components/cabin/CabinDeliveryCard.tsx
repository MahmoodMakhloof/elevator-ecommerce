"use client";

/**
 * «استلمت الكابينة» (docs/STORE.md "Cabin"): after shipping the customer confirms
 * receipt; the escrowed deposit is released to the factory automatically after
 * the dispute window unless they report a problem here first.
 */

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { apiClient, type CabinDeliveryState } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function CabinDeliveryCard({ orderId, status, onChanged }: { orderId: string; status: string; onChanged: () => void }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const shown = status === "SHIPPED" || status === "DELIVERED";
  const [state, setState] = useState<CabinDeliveryState | null>(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");

  const load = () => apiClient.getCabinDelivery(orderId).then(setState).catch(() => setState(null));
  useEffect(() => {
    if (shown) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, status]);
  if (!shown) return null;

  const run = async (fn: () => Promise<CabinDeliveryState>, ok: string) => {
    setBusy(true);
    try {
      setState(await fn());
      toast.success(ok);
      setReporting(false);
      onChanged();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || L("تعذّر تنفيذ الطلب", "Could not complete the request"));
    } finally {
      setBusy(false);
    }
  };
  const settled = state?.depositStatus === "SETTLED";

  return (
    <Card>
      <CardContent className="space-y-3 p-5 text-sm">
        <h2 className="font-semibold">{L("استلام الكابينة", "Cabin delivery")}</h2>
        {state?.disputeOpenedAt ? (
          <p className="text-warning">{L("أبلغت عن مشكلة. تراجعها مونترا وتتواصل معك.", "You reported a problem. Montra is reviewing it.")}</p>
        ) : state?.customerConfirmedAt ? (
          <p>
            {settled
              ? L("تم تحرير العربون للمصنع.", "The deposit was released to the factory.")
              : L(
                  `سجّلت استلام الكابينة. يُحرَّر العربون للمصنع في ${state.releaseAt ? formatDate(state.releaseAt) : ""} ما لم تبلّغ عن مشكلة.`,
                  `Receipt recorded. The deposit is released to the factory on ${state.releaseAt ? formatDate(state.releaseAt) : ""} unless you report a problem.`,
                )}
          </p>
        ) : (
          <>
            <p className="text-muted-foreground">
              {L(
                `عند وصول الكابينة اضغط «استلمت الكابينة». يُحرَّر العربون للمصنع بعد ${state?.disputeWindowDays ?? 3} أيام ما لم تبلّغ عن مشكلة.`,
                `When the cabin arrives, press “I received the cabin”. The deposit is released after ${state?.disputeWindowDays ?? 3} days unless you report a problem.`,
              )}
            </p>
            <Button type="button" variant="electric" className="w-full" disabled={busy} onClick={() => run(() => apiClient.confirmCabinReceived(orderId), L("تم تسجيل الاستلام", "Receipt recorded"))}>
              {L("استلمت الكابينة", "I received the cabin")}
            </Button>
          </>
        )}
        {!settled && !state?.disputeOpenedAt && (
          reporting ? (
            <div className="space-y-2">
              <textarea className="w-full rounded-md border border-border bg-background p-2" rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={L("صف المشكلة", "Describe the problem")} />
              <Button type="button" variant="outline" className="w-full" disabled={busy || reason.trim().length < 5} onClick={() => run(() => apiClient.disputeCabinOrder(orderId, reason.trim()), L("تم إرسال البلاغ", "Report sent"))}>
                {L("أرسل البلاغ", "Send report")}
              </Button>
            </div>
          ) : (
            <Button type="button" variant="ghost" className="w-full" onClick={() => setReporting(true)}>
              {L("عندي مشكلة في الكابينة", "I have a problem with the cabin")}
            </Button>
          )
        )}
      </CardContent>
    </Card>
  );
}
