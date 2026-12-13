"use client";

/**
 * Offers on a managed request: «تاجر #N» (+ «موثّق»), the price and terms, and one action: «محادثة».
 * No trader name, phone or contact sheet: payment and delivery are agreed in the chat.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { apiError, useMarket } from "@/components/market/shared";
import type { ManagedOffer } from "@/lib/market/types";

export function ManagedOffers({ offers, currency, decimals, requestOpen }: { offers: ManagedOffer[]; currency: string; decimals: number; requestOpen: boolean }) {
  const { money } = useMarket();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const open = async (o: ManagedOffer) => {
    if (o.thread) return router.push(`/market/chat/${o.thread.id}`);
    setBusy(o.id);
    try {
      const t = await apiClient.marketChat.openThread(o.id);
      router.push(`/market/chat/${t.id}`);
    } catch (err) {
      toast.error(apiError(err, "تعذّر فتح المحادثة"));
    } finally {
      setBusy(null);
    }
  };

  const sorted = [...offers].sort((a, b) => Number(a.minPrice) - Number(b.minPrice));
  if (sorted.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3" aria-label="العروض">
      {sorted.map((o) => (
        <li key={o.id} className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              {o.anonymousLabel}
              {o.verified ? (
                <span className="flex items-center gap-1 rounded-full bg-success-soft px-2 py-1 text-xs font-semibold text-success">
                  <BadgeCheck aria-hidden className="size-3.5" strokeWidth={1.75} />
                  موثّق
                </span>
              ) : null}
            </p>
            <p className="text-base font-bold">{money(o.minPrice, o.currency ?? currency, decimals)}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {o.deliveryDays != null ? (<><dt>مدة التسليم</dt><dd className="text-foreground">{o.deliveryDays} يوم</dd></>) : null}
            {o.warrantyMonths != null ? (<><dt>الضمان</dt><dd className="text-foreground">{o.warrantyMonths} شهر</dd></>) : null}
            {o.origin ? (<><dt>المنشأ</dt><dd className="text-foreground">{o.origin}</dd></>) : null}
          </dl>
          {o.note ? <p dir="auto" className="whitespace-pre-wrap text-sm text-muted-foreground">{o.note}</p> : null}
          <button
            type="button"
            disabled={busy === o.id || (!o.thread && !(requestOpen && o.chatOpen))}
            onClick={() => void open(o)}
            className="focus-ring press relative flex h-12 items-center justify-center gap-2 rounded-md bg-action text-sm font-semibold text-action-foreground disabled:opacity-50"
          >
            <MessageCircle aria-hidden className="size-5" strokeWidth={1.75} />
            محادثة
            {o.thread && o.thread.unread > 0 ? (
              <span aria-label={`${o.thread.unread} رسالة جديدة`} className="grid min-w-5 place-items-center rounded-full bg-card px-2 text-xs font-bold text-action-text">
                {o.thread.unread}
              </span>
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  );
}
