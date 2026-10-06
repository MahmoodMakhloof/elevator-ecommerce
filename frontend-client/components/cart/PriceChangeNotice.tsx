"use client";

import { TrendingDown, TrendingUp, X } from "lucide-react";
import type { CartItem, CartPriceChange } from "@/lib/store/cart.store";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { cn, formatCurrency } from "@/lib/utils";

/**
 * Tells the customer which lines were repriced since they added them. The cart
 * already holds the new prices — this only makes sure the change is seen, not
 * discovered on the order.
 */
export function PriceChangeNotice({
  items,
  priceChanges,
  onDismiss,
  className = "",
}: {
  items: CartItem[];
  priceChanges: Record<string, CartPriceChange>;
  onDismiss?: () => void;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const changed = items.filter((ci) => priceChanges[ci.item.id]);
  if (changed.length === 0) return null;

  return (
    <div
      role="status"
      className={cn("rounded-md border border-warning/30 bg-warning-soft p-4 sm:p-5", className)}
    >
      <div className="flex items-start gap-3">
        <TrendingUp className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
        <div className="min-w-0 flex-1">
          <p className="text-small font-semibold text-foreground">
            {t.cart.priceChangedTitle}
          </p>
          {/* Inline copy (not t.cart.priceChangedDescription): customers only ever see Montra, never a supplier. */}
          <p className="mt-1 text-small leading-relaxed text-muted-foreground">
            {locale === "ar"
              ? "السعر اتحدّث بعد ما ضفت المنتج للسلة. السلة دلوقتي بتعرض السعر الحالي اللي هيتحسب عليه الطلب."
              : "The price was updated after you added the item. Your cart now shows the current price your order will be charged at."}
          </p>
          <ul className="mt-3 space-y-1.5 text-small">
            {changed.map((ci) => {
              const { from, to } = priceChanges[ci.item.id];
              const Icon = to > from ? TrendingUp : TrendingDown;
              return (
                <li key={ci.item.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <Icon className="h-3.5 w-3.5 shrink-0 text-warning" />
                  <span className="min-w-0 truncate font-medium">
                    {locale === "ar" ? ci.item.nameAr || ci.item.name : ci.item.name}
                  </span>
                  <span className="tabular-nums text-muted-foreground line-through">
                    {formatCurrency(from)}
                  </span>
                  <span className="tabular-nums font-semibold text-foreground">
                    {formatCurrency(to)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        {onDismiss && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDismiss}
            aria-label={t.cart.priceChangedDismiss}
            title={t.cart.priceChangedDismiss}
            className="-me-2 -mt-2 h-11 w-11 shrink-0 text-muted-foreground hover:bg-background/60 hover:text-foreground"
          >
            <X />
          </Button>
        )}
      </div>
    </div>
  );
}
