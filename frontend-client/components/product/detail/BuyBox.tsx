"use client";

import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Clock,
  MapPin,
  PackageX,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Tag,
} from "lucide-react";
import type { Item } from "@/lib/types";
import type { ReviewSummary } from "@/lib/trust/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TrustRow } from "@/components/ui/trust-row";
import { MontraRatingLine } from "@/components/trust/MontraRatingLine";
import { useI18n } from "@/lib/i18n";
import { brandPath, categoryPath } from "@/lib/seo/site";
import { formatCurrency } from "@/lib/utils";
import { QuantityStepper } from "./QuantityStepper";
import { formatDaysAr, formatGovernoratesAr } from "./format";

/**
 * Title block + buy box. All values are derived in ItemDetailClient; this
 * only lays them out. The inline stepper + add-to-cart show from md up — on
 * phones the same controls live in the StickyActionBar.
 */
export function BuyBox({
  item,
  itemName,
  categoryName,
  brandLabel,
  montraRating,
  unpriced,
  inStock,
  totalStock,
  hasLeadTime,
  leadTime,
  governorateCount,
  quantity,
  setQuantity,
  onAddToCart,
}: {
  item: Item;
  itemName: string;
  categoryName?: string;
  brandLabel: string | null;
  montraRating?: ReviewSummary | null;
  unpriced: boolean;
  inStock: boolean;
  totalStock: number;
  hasLeadTime: boolean;
  leadTime?: number;
  governorateCount: number | null;
  quantity: number;
  setQuantity: (updater: (q: number) => number) => void;
  onAddToCart: () => void;
}) {
  const { t, locale } = useI18n();
  const isAr = locale === "ar";

  const trust = [
    { icon: ShieldCheck, label: t.guarantee.title },
    { icon: RotateCcw, label: t.guarantee.compactReturns },
    { icon: BadgeCheck, label: t.guarantee.compactAuthenticity },
    ...(governorateCount
      ? [
          {
            icon: MapPin,
            label: t.productDelivery.coverage.replace(
              "{count}",
              isAr ? formatGovernoratesAr(governorateCount) : `${governorateCount} governorates`
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Title block */}
      <div className="space-y-3">
        {(brandLabel || categoryName) && (
          <p className="flex flex-wrap items-center gap-x-2 text-caption font-semibold text-muted-foreground">
            {brandLabel &&
              (item.brandRef ? (
                <Link
                  href={brandPath(item.brandRef)}
                  className="text-foreground hover:text-primary hover:underline"
                >
                  {brandLabel}
                </Link>
              ) : (
                <span className="text-foreground">{brandLabel}</span>
              ))}
            {brandLabel && categoryName && <span aria-hidden>·</span>}
            {categoryName && <span>{categoryName}</span>}
          </p>
        )}
        <h1 className="text-h1 text-foreground">{itemName}</h1>
        <MontraRatingLine summary={montraRating} />
      </div>

      {/* Buy box — price hidden entirely while no supplier lists this item */}
      {unpriced ? (
        <Card className="border-dashed border-border-strong bg-surface p-5 shadow-none md:p-6">
          <div className="flex items-start gap-3">
            <PackageX className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <p className="text-body font-semibold text-foreground">
                {isAr ? "غير متاح حاليًا" : "Currently unavailable"}
              </p>
              <p className="mt-1 text-small leading-relaxed text-muted-foreground">
                {isAr
                  ? "لا يوجد مورد يعرض هذا المنتج الآن، لذلك لا يمكن عرض سعر أو إتمام الطلب."
                  : "No supplier is offering this item right now, so it has no price and cannot be ordered."}
              </p>
            </div>
          </div>
          {item.category?.id && (
            <Button variant="outline" size="touch" className="mt-4 w-full" asChild>
              <Link href={categoryPath(item.category)}>
                {isAr ? `تصفّح بدائل في ${categoryName}` : `Browse alternatives in ${categoryName}`}
                <ArrowLeft className="ltr:rotate-180" />
              </Link>
            </Button>
          )}
        </Card>
      ) : (
        <Card className="p-5 md:p-6">
          <p className="text-display text-foreground tabular-nums">
            {formatCurrency(item.finalPrice || 0, locale)}
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-caption text-muted-foreground">
            <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {isAr
              ? "شامل ضريبة القيمة المضافة · سعر واحد للجميع"
              : "VAT included · one fair price for everyone"}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-small">
            <Badge variant={inStock ? "success" : "destructive"}>
              <span
                className={inStock ? "h-1.5 w-1.5 rounded-full bg-success" : "h-1.5 w-1.5 rounded-full bg-destructive"}
                aria-hidden
              />
              {inStock ? t.items.inStock : t.items.outOfStock}
            </Badge>
            {inStock && totalStock > 0 && (
              <span className="text-muted-foreground">
                {totalStock} {isAr ? "قطعة متاحة" : "available"}
              </span>
            )}
            {hasLeadTime && (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Clock className="h-4 w-4 shrink-0" aria-hidden />
                {isAr
                  ? `يتجهّز خلال ${formatDaysAr(leadTime!)}`
                  : `Ready in ${leadTime} business day${leadTime === 1 ? "" : "s"}`}
              </span>
            )}
          </div>

          {/* Inline buy row: tablets and desktop. Phones use the sticky bar. */}
          <div className="mt-5 hidden items-center gap-3 md:flex">
            <QuantityStepper value={quantity} onChange={setQuantity} isAr={isAr} className="h-12" />
            <Button
              variant="electric"
              size="xl"
              className="flex-1"
              onClick={onAddToCart}
              disabled={!inStock}
            >
              <ShoppingCart className="!size-5" />
              {t.items.addToCart}
            </Button>
          </div>

          <TrustRow items={trust} className="mt-5 border-t border-border pt-4" />
        </Card>
      )}
    </div>
  );
}
