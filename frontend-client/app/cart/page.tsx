"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import {
  Trash2,
  ShoppingBag,
  Store,
  Minus,
  Plus,
  ShieldCheck,
  ArrowRight,
  Lock,
} from "lucide-react";

export default function CartPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const [mounted, setMounted] = useState(false);
  const { items, removeItem, updateQuantity, clearCart, error } =
    useCartStore();
  const { user } = useAuthStore();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Calculate total from items to ensure reactivity
  const total = useMemo(() => {
    return items.reduce(
      (sum, cartItem) => sum + cartItem.price * cartItem.quantity,
      0
    );
  }, [items]);

  const handleCheckout = () => {
    if (!user) {
      router.push("/login?redirect=/checkout");
      return;
    }
    router.push("/checkout");
  };

  const itemName = (ci: (typeof items)[number]) =>
    locale === "ar"
      ? ci.item.nameAr || ci.item.name
      : ci.item.name;

  const itemDescription = (ci: (typeof items)[number]) =>
    locale === "ar"
      ? ci.item.descriptionAr || ci.item.description
      : ci.item.description;

  // Loading skeleton — prevents hydration mismatch & matches final layout
  if (!mounted) {
    return (
      <div className="container px-4 py-10 sm:px-6 lg:px-8">
        <Skeleton className="h-9 w-56" />
        <div className="mt-8 grid gap-6 lg:gap-8 xl:grid-cols-[1fr,380px]">
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-36 w-full rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  // Empty state
  if (items.length === 0) {
    return (
      <div className="container px-4 py-20 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="mx-auto flex max-w-md flex-col items-center text-center"
        >
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-accent">
            <ShoppingBag className="h-9 w-9 text-accent-foreground" />
          </div>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">
            {t.cart.empty}
          </h1>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            {locale === "ar"
              ? "تصفّح قطع الغيار من موردين معتمدين وأضِف ما تحتاجه هنا."
              : "Browse spare parts from certified suppliers and add what you need here."}
          </p>
          <Button size="lg" className="mt-7 group" asChild>
            <Link href="/items">
              {t.cart.continueShopping}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
            </Link>
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Header */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {t.cart.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {items.length}{" "}
            {items.length === 1
              ? locale === "ar"
                ? "منتج"
                : "item"
              : t.cart.itemsInCart}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={clearCart}
          className="text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
          {t.cart.clearCart}
        </Button>
      </div>

      <div className="grid gap-6 lg:gap-8 xl:grid-cols-[1fr,380px]">
        {/* Line items */}
        <div className="min-w-0">
          <Card className="overflow-hidden">
            <ul className="divide-y divide-border">
              {items.map((cartItem, i) => (
                <motion.li
                  key={cartItem.item.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.35,
                    ease: "easeOut",
                    delay: Math.min(i * 0.04, 0.2),
                  }}
                  className="flex gap-4 p-4 sm:gap-5 sm:p-5"
                >
                  {/* Thumbnail */}
                  <Link
                    href={`/items/${cartItem.item.id}`}
                    className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-surface sm:h-28 sm:w-28"
                  >
                    <Image
                      src={cartItem.item.images?.[0] || "/placeholder-product.svg"}
                      alt={itemName(cartItem) || ""}
                      fill
                      sizes="112px"
                      className="object-cover"
                    />
                  </Link>

                  {/* Details */}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={`/items/${cartItem.item.id}`}
                          className="block truncate text-base font-semibold leading-snug hover:text-primary"
                        >
                          {itemName(cartItem)}
                        </Link>
                        {itemDescription(cartItem) && (
                          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                            {itemDescription(cartItem)}
                          </p>
                        )}
                        {cartItem.selectedSupplierId && (
                          <Badge
                            variant="secondary"
                            className="mt-2 max-w-full"
                          >
                            <Store className="h-3 w-3" />
                            <span className="truncate">
                              {locale === "ar" ? "مورد" : "Supplier"}{" "}
                              {cartItem.selectedSupplierId}
                            </span>
                          </Badge>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(cartItem.item.id)}
                        aria-label={t.cart.removeItem}
                        className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Footer: qty stepper + price */}
                    <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-3">
                      <div>
                        <span className="mb-1.5 block text-xs text-muted-foreground">
                          {t.cart.quantity}
                        </span>
                        <div className="inline-flex items-center rounded-lg border border-border bg-card">
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(
                                cartItem.item.id,
                                Math.max(1, cartItem.quantity - 1)
                              )
                            }
                            disabled={cartItem.quantity <= 1}
                            aria-label={locale === "ar" ? "إنقاص" : "Decrease"}
                            className="flex h-9 w-9 items-center justify-center rounded-s-lg text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <input
                            type="number"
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
                            className="h-9 w-12 border-x border-border bg-transparent text-center text-sm font-medium text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            aria-label={t.cart.quantity}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(
                                cartItem.item.id,
                                cartItem.quantity + 1
                              )
                            }
                            aria-label={locale === "ar" ? "زيادة" : "Increase"}
                            className="flex h-9 w-9 items-center justify-center rounded-e-lg text-foreground transition-colors hover:bg-muted"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="text-end">
                        <p className="text-base font-semibold tabular-nums">
                          {formatCurrency(cartItem.price * cartItem.quantity)}
                        </p>
                        {cartItem.quantity > 1 && (
                          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                            {formatCurrency(cartItem.price)}{" "}
                            {locale === "ar" ? "للوحدة" : "each"}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.li>
              ))}
            </ul>
          </Card>

          <div className="mt-5">
            <Button variant="outline" size="sm" asChild className="group">
              <Link href="/items">
                <ArrowRight className="h-4 w-4 rotate-180 transition-transform group-hover:-translate-x-0.5 rtl:rotate-0 rtl:group-hover:translate-x-0.5" />
                {t.cart.continueShopping}
              </Link>
            </Button>
          </div>
        </div>

        {/* Order summary */}
        <div className="xl:min-w-0">
          <Card className="lg:sticky lg:top-24">
            <CardContent className="p-6">
              <h2 className="text-lg font-semibold tracking-tight">
                {locale === "ar" ? "ملخص الطلب" : "Order summary"}
              </h2>

              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t.cart.subtotal}</dt>
                  <dd className="font-medium tabular-nums">
                    {formatCurrency(total)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t.cart.shipping}</dt>
                  <dd className="text-muted-foreground">
                    {locale === "ar"
                      ? "يُحدّد عند الدفع"
                      : "Calculated at checkout"}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                <span className="text-sm font-semibold">{t.cart.total}</span>
                <span className="text-xl font-semibold tabular-nums">
                  {formatCurrency(total)}
                </span>
              </div>

              {error && (
                <div className="mt-4 rounded-lg bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
                  {error}
                </div>
              )}

              <Button
                size="lg"
                className="mt-6 w-full group"
                onClick={handleCheckout}
                disabled={items.length === 0}
              >
                <Lock className="h-4 w-4" />
                {t.cart.proceedToCheckout}
              </Button>

              {/* Trust microcopy */}
              <div className="mt-5 space-y-2.5 border-t border-border pt-5 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
                  <span>
                    {locale === "ar"
                      ? "موردون موثّقون ومعتمدون"
                      : "Verified, certified suppliers"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 shrink-0 text-success" />
                  <span>
                    {locale === "ar"
                      ? "عملية دفع وإتمام طلب آمنة"
                      : "Secure checkout & order processing"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
