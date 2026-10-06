"use client";

import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { AlertTriangle, Minus, Plus, Trash2 } from "lucide-react";
import type { CartItem, CartPriceChange } from "@/lib/store/cart.store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, tFmt } from "@/lib/utils";
import { productPath } from "@/lib/seo/site";

export type CartStockIssue = {
  available: number;
  exists: boolean;
  requested: number;
};

/**
 * One cart line: thumbnail, name, stock flag, 44px quantity stepper, line
 * total. Pure presentation — every mutation goes through the store callbacks
 * the cart page passes in (the same calls the page made inline before).
 */
export function CartLineItem({
  cartItem,
  index,
  name,
  description,
  issue,
  priceChange,
  removeItem,
  updateQuantity,
}: {
  cartItem: CartItem;
  index: number;
  name: string;
  description?: string;
  issue?: CartStockIssue;
  priceChange?: CartPriceChange;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
}) {
  const { t, locale } = useI18n();

  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.35,
        ease: "easeOut",
        delay: Math.min(index * 0.04, 0.2),
      }}
    >
      <Card className="group/item flex gap-3 p-4 transition-shadow hover:shadow-md sm:gap-5 sm:p-5">
      {/* Thumbnail */}
      <Link
        href={productPath(cartItem.item)}
        className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-border bg-surface sm:h-28 sm:w-28"
      >
        {cartItem.item.images?.[0] ? (
          <Image
            src={cartItem.item.images[0]}
            alt={name || ""}
            fill
            sizes="112px"
            className="object-cover transition-transform duration-300 group-hover/item:scale-105"
          />
        ) : (
          <ProductImagePlaceholder iconClassName="h-7 w-7" />
        )}
      </Link>

      {/* Details */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={productPath(cartItem.item)}
              className="line-clamp-2 text-body font-semibold leading-snug transition-colors hover:text-primary"
            >
              {name}
            </Link>
            {description && (
              <p className="mt-1 line-clamp-2 hidden text-small leading-relaxed text-muted-foreground sm:block">
                {description}
              </p>
            )}
            {issue && (
              <Badge variant="destructive" className="mt-2 max-w-full">
                <AlertTriangle className="h-3 w-3" />
                <span className="truncate">
                  {issue.available <= 0
                    ? t.cart.noLongerAvailable
                    : t.cart.onlyLeft.replace(
                        "{count}",
                        String(issue.available)
                      )}
                </span>
              </Badge>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => removeItem(cartItem.item.id)}
            aria-label={t.cart.removeItem}
            title={t.cart.removeItem}
            className="-me-2 -mt-2 h-11 w-11 shrink-0 text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
          >
            <Trash2 />
          </Button>
        </div>

        {/* Footer: qty stepper + price */}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-3">
          <div>
            <span className="mb-1.5 block text-caption font-medium text-muted-foreground">
              {t.cart.quantity}
            </span>
            <div className="inline-flex h-11 items-center rounded border border-border bg-card shadow-xs">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  updateQuantity(
                    cartItem.item.id,
                    Math.max(1, cartItem.quantity - 1)
                  )
                }
                disabled={cartItem.quantity <= 1}
                aria-label={locale === "ar" ? "إنقاص" : "Decrease"}
                className="h-11 w-11 rounded-none rounded-s text-muted-foreground hover:text-foreground"
              >
                <Minus />
              </Button>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={cartItem.quantity}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  if (value >= 1 && !isNaN(value)) {
                    updateQuantity(cartItem.item.id, value);
                  }
                }}
                onBlur={(e) => {
                  const value = Number(e.target.value);
                  if (value < 1 || isNaN(value)) {
                    updateQuantity(cartItem.item.id, 1);
                  }
                }}
                className="h-11 w-12 border-x border-border bg-transparent text-center text-body font-semibold tabular-nums text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                aria-label={t.cart.quantity}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  updateQuantity(cartItem.item.id, cartItem.quantity + 1)
                }
                aria-label={locale === "ar" ? "زيادة" : "Increase"}
                className="h-11 w-11 rounded-none rounded-e text-muted-foreground hover:text-foreground"
              >
                <Plus />
              </Button>
            </div>
            {issue && (
              <Button
                type="button"
                variant="link"
                onClick={() =>
                  issue.available > 0
                    ? updateQuantity(cartItem.item.id, issue.available)
                    : removeItem(cartItem.item.id)
                }
                className="mt-0.5 block h-auto min-h-11 px-0 text-caption font-medium text-destructive"
              >
                {issue.available > 0
                  ? t.cart.reduceToAvailable.replace(
                      "{count}",
                      String(issue.available)
                    )
                  : t.cart.removeItem}
              </Button>
            )}
          </div>

          <div className="text-end">
            <p className="text-h3 font-bold tabular-nums text-foreground">
              {formatCurrency(cartItem.price * cartItem.quantity)}
            </p>
            {priceChange && (
              <p className="mt-0.5 text-caption font-medium text-warning tabular-nums">
                {tFmt(t.cart.priceWas, {
                  price: formatCurrency(priceChange.from),
                })}
                {cartItem.quantity > 1 &&
                  (locale === "ar" ? " للوحدة" : " each")}
              </p>
            )}
            {cartItem.quantity > 1 && (
              <p className="mt-0.5 text-caption text-muted-foreground tabular-nums">
                {formatCurrency(cartItem.price)}{" "}
                {locale === "ar" ? "للوحدة" : "each"}
              </p>
            )}
          </div>
        </div>
      </div>
      </Card>
    </motion.li>
  );
}
