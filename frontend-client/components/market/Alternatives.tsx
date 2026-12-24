"use client";

/**
 * Alternatives around a request (COMPLETE-MARKET): the store link «القطعة دي
 * موجودة في المتجر بسعر X» + «اشتري الآن», and matching used listings (when the
 * customer accepts used parts or the no-response rescue ran).
 * GET /market/requests/:id/alternatives — public storefront prices only.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import type { PartRequestDetail, RequestAlternatives } from "@/lib/market/types";
import { useMarket } from "./shared";

export function Alternatives({ req }: { req: PartRequestDetail }) {
  const { L, money } = useMarket();
  const [data, setData] = useState<RequestAlternatives | null>(null);
  useEffect(() => {
    let live = true;
    apiClient
      .getRequestAlternatives(req.id)
      .then((d) => live && setData(d))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [req.id, req.rescueAt]);
  if (!data) return null;
  const noOffers = !req.offers.some((o) => o.status === "ACTIVE");
  const showUsed = data.used.length > 0 && (data.acceptUsed || !!data.rescueAt || noOffers);
  if (!data.store.length && !showUsed) return null;
  return (
    <section id="alternatives" className="space-y-3">
      <h2 className="text-lg font-bold">{L("بدائل متاحة الآن", "Available now")}</h2>
      {data.rescueAt && noOffers && (
        <p className="text-sm text-warning">
          {L("لم تصل عروض بعد. هذه قطع قد تناسبك، ونحن ندعو تجارًا آخرين.", "No offers yet. These parts may fit while we invite more traders.")}
        </p>
      )}
      {data.store.map((m) => (
        <Card key={`${m.line}-${m.item.id}`} className="flex items-center gap-3 p-3">
          {m.item.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.item.image} alt="" className="size-14 rounded-md bg-photo object-contain" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{L(m.item.nameAr || m.item.name, m.item.name)}</p>
            <p className="text-sm text-success">
              {L("هذه القطعة متوفرة في المتجر بسعر", "This part is in the store for")} {money(m.item.price, m.item.currency)}
            </p>
          </div>
          <Button asChild size="sm">
            <Link href={`/items/${encodeURIComponent(m.item.slug || m.item.id)}`}>
              <ShoppingCart className="size-4" />
              {L("اشترِ الآن", "Buy now")}
            </Link>
          </Button>
        </Card>
      ))}
      {showUsed && (
        <div className="space-y-2">
          <p className="text-sm font-medium">{L("إعلانات مستعملة مطابقة", "Matching used listings")}</p>
          {data.acceptUsed && (
            <p className="text-xs text-muted-foreground">{L("طلبت قطعًا مستعملة أيضًا: أبلغنا البائعين المطابقين.", "You accept used parts: matching sellers were told.")}</p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {data.used.map((l) => (
              <Link key={l.id} href={`/used/${l.id}`} className="flex items-center gap-3 rounded-lg border p-2 hover:bg-muted">
                {l.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.image} alt="" className="size-12 rounded object-cover" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{l.title}</p>
                  <p className="text-xs text-primary">
                    {l.price != null ? money(l.price, l.currency, l.currencyDecimals) : ""}
                    {l.priceMode === "NEGOTIABLE" ? ` · ${L("قابل للتفاوض", "Negotiable")}` : ""}
                  </p>
                </div>
              </Link>
            ))}
          </div>
          {data.usedWantedId && (
            <Link href={`/used/wanted/${data.usedWantedId}`} className="text-sm text-primary hover:underline">
              {L("ردود البائعين", "Sellers' replies")}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
