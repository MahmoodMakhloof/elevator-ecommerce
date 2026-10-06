"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Order } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { MapPin } from "lucide-react";

/** Delivery address block. Markup moved verbatim from the order detail page. */
export function OrderAddressCard({ order }: { order: Order }) {
  const { t } = useI18n();
  const address = typeof order.shippingAddress === "string" ? null : order.shippingAddress;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-2 space-y-0 border-b border-border">
        <MapPin className="size-5 text-muted-foreground" />
        <CardTitle className="text-h3">{t.orders.shippingAddress}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 pt-4 text-small text-muted-foreground">
        {!address ? (
          <p>{String(order.shippingAddress ?? "")}</p>
        ) : (
          <>
            {address.name && <p className="font-medium text-foreground">{address.name}</p>}
            <p>{address.street}</p>
            <p>
              {address.city}
              {address.city && address.governorate ? "، " : ""}
              {address.governorate}
            </p>
            {address.phone && (
              <p dir="ltr" className="text-end tabular-nums rtl:text-right ltr:text-left">
                {address.phone}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
