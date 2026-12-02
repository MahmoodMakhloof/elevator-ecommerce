"use client";

/**
 * Customer-confirmed cabin delivery (docs/STORE.md "Cabin"): when the customer
 * pressed «استلمت الكابينة» the escrow is released to the factory's payables
 * automatically after the dispute window. A dispute stops that; the admin
 * either releases now or keeps it for a manual settle (settle-deposit).
 * Also shows the wallet part of the deposit (refunded to the wallet on cancel).
 */

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DateText, Money } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { commerceAdminApi, type CabinDeliveryState } from "@/lib/commerce";

export function CabinDeliveryAdminPanel({ orderId, onChanged }: { orderId: string; onChanged: () => void }) {
  const [state, setState] = useState<CabinDeliveryState | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => commerceAdminApi.cabinDelivery(orderId).then(setState).catch(() => setState(null));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);
  if (!state) return null;

  const resolve = async (action: "RELEASE" | "KEEP") => {
    setBusy(true);
    try {
      await commerceAdminApi.resolveCabinDispute(orderId, action);
      toast.success(action === "RELEASE" ? "تم تحرير العربون إلى مستحقات المصنع" : "أُغلق النزاع؛ سوِّ العربون يدويًا");
      await load();
      onChanged();
    } catch (err) {
      toast.error(apiErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-2 p-5 text-sm">
      <h2 className="font-semibold">استلام العميل والنزاعات</h2>
      {state.walletPaidAmount > 0 && (
        <p>
          مدفوع من محفظة العميل: <Money amount={state.walletPaidAmount} /> — المتبقي بالتحويل: <Money amount={state.transferDue} />
        </p>
      )}
      {state.customerConfirmedAt ? (
        <p>
          أكد العميل الاستلام في <DateText value={state.customerConfirmedAt} withTime />.
          {state.releaseAt && state.depositStatus === "CONFIRMED" && !state.disputeOpenedAt ? (
            <> يُحرَّر العربون تلقائيًا في <DateText value={state.releaseAt} />.</>
          ) : null}
        </p>
      ) : (
        <p className="text-muted-foreground">لم يؤكد العميل الاستلام بعد (مهلة الاعتراض {state.disputeWindowDays} أيام بعد التأكيد).</p>
      )}
      {state.disputeOpenedAt ? (
        <div className="space-y-2 rounded-md border border-destructive/40 p-3">
          <p className="font-medium text-destructive">
            نزاع مفتوح منذ <DateText value={state.disputeOpenedAt} withTime />
          </p>
          <p>{state.disputeReason}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => void resolve("RELEASE")}>حرِّر العربون الآن</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void resolve("KEEP")}>أبقِ التسوية متوقفة (تسوية يدوية)</Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
