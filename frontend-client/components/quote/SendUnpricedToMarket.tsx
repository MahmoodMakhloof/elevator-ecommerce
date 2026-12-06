"use client";

/**
 * Unpriced cart items → the open market (docs/STORE.md "Unpriced items").
 * The manual quote request is retired (POST /quote-requests → 410
 * QUOTE_REQUESTS_RETIRED). The cart's UNPRICED lines are posted as one
 * open-market multi-line request (POST /quote-requests/to-market); traders of
 * the delivery country send offers. Priced lines stay in the cart for checkout.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Megaphone } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCartStore } from "@/lib/store/cart.store";
import { lineNeedsQuote } from "@/lib/quotes/quote-request";
import { useStoreAvailability } from "@/lib/store/store-availability";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

type Line = Parameters<typeof lineNeedsQuote>[0] & { item: { id: string; name?: string; nameAr?: string | null }; quantity: number };

export function SendUnpricedToMarket({ lines }: { lines: Line[] }) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const removeItem = useCartStore((s) => s.removeItem);
  const store = useStoreAvailability();
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const unpriced = lines.filter((l) => lineNeedsQuote(l));

  const send = async () => {
    if (!user) {
      router.push("/login?redirect=/cart");
      return;
    }
    setSending(true);
    try {
      const res = await apiClient.cartToMarket({
        items: unpriced.map((l) => ({ itemId: l.item.id, quantity: l.quantity })),
        countryCode: store.countryCode ?? "EG",
        notes: notes.trim() || undefined,
        source: "WEB",
      });
      // Only drop lines the server actually posted; skipped ones stay in the cart.
      const skipped = new Set<string>(res?.skippedItemIds ?? []);
      unpriced.forEach((l) => { if (!skipped.has(l.item.id)) removeItem(l.item.id); });
      toast.success(ar ? "تم نشر طلبك في السوق المفتوح" : "Your request is on the open market");
      router.push(res.requestId ? `/market/requests/${res.requestId}` : "/market/requests");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || (ar ? "تعذّر إرسال الطلب" : "Could not send the request"));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-divider text-[15px]">
        {unpriced.map((l) => (
          <li key={l.item.id} className="flex justify-between gap-2 py-2">
            <span className="min-w-0 truncate">{(ar ? l.item.nameAr : null) || l.item.name}</span>
            <span dir="ltr" className="tabular-nums text-muted-foreground">× {l.quantity}</span>
          </li>
        ))}
      </ul>
      <textarea
        className="w-full rounded border-[1.5px] border-input bg-card px-3 py-2 text-[15px] leading-relaxed placeholder:text-text-faint focus-visible:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/25"
        rows={3}
        maxLength={1000}
        placeholder={ar ? "ملاحظات للتجار (اختياري)" : "Notes for traders (optional)"}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <Button type="button" variant="electric" size="lg" className="w-full" onClick={send} disabled={sending || unpriced.length === 0}>
        <Megaphone className="h-4 w-4" />
        {user ? (ar ? "أرسل إلى السوق المفتوح" : "Post to the open market") : ar ? "سجّل الدخول للإرسال" : "Sign in to send"}
      </Button>
    </div>
  );
}
