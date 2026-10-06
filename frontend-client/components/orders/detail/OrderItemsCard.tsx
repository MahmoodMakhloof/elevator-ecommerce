"use client";

import Link from "next/link";
import Image from "next/image";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { productPath } from "@/lib/seo/site";
import { formatCurrency } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { localizedItemName } from "./item-name";

type LineProduct = {
  id?: string;
  slug?: string | null;
  name?: string | null;
  nameAr?: string | null;
  images?: unknown;
  sku?: string | null;
};

/** An order line as the customer API returns it (`item`, or legacy `product`). */
export type OrderLine = {
  id: string;
  quantity: number;
  price: number;
  item?: LineProduct | null;
  product?: LineProduct | null;
};

/** The order's product lines. Markup moved verbatim from the order detail page. */
export function OrderItemsCard({ orderItems }: { orderItems: OrderLine[] }) {
  const { t, locale } = useI18n();
  const isAr = locale === "ar";

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-baseline justify-between gap-3 space-y-0 border-b border-border">
        <CardTitle className="text-h3">{t.orders.orderItems}</CardTitle>
        <span className="text-small text-muted-foreground">
          {isAr
            ? `${orderItems.length} منتج`
            : `${orderItems.length} ${orderItems.length === 1 ? "product" : "products"}`}
        </span>
      </CardHeader>
      {orderItems.length === 0 ? (
        <CardContent className="py-8 text-center text-small text-muted-foreground">
          {isAr ? "لا توجد منتجات" : "No items"}
        </CardContent>
      ) : (
        <ul className="divide-y divide-border">
          {orderItems.map((line) => {
            const product = line.item || line.product;
            const image: string | null = Array.isArray(product?.images) ? product.images[0] : null;
            const name = localizedItemName(product, isAr);
            const href = product?.id ? productPath({ id: product.id, slug: product.slug }) : null;
            return (
              <li key={line.id} className="flex gap-4 px-4 py-4 sm:px-6">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-md border border-border bg-surface">
                  {image ? (
                    <Image src={image} alt={name} fill sizes="64px" className="object-cover" />
                  ) : (
                    <ProductImagePlaceholder iconClassName="size-6" />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-1 sm:flex-row sm:items-center sm:gap-4">
                  <div className="min-w-0">
                    {href ? (
                      <Link
                        href={href}
                        className="line-clamp-2 font-medium text-foreground transition-colors hover:text-primary"
                      >
                        {name}
                      </Link>
                    ) : (
                      <p className="line-clamp-2 font-medium text-foreground">{name}</p>
                    )}
                    <p className="mt-0.5 text-small tabular-nums text-muted-foreground">
                      {line.quantity} × {formatCurrency(line.price)}
                      {product?.sku && (
                        <span dir="ltr" className="ms-3 text-caption">
                          {product.sku}
                        </span>
                      )}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums text-foreground">
                    {formatCurrency(line.price * line.quantity)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
