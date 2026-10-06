"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "react-hot-toast";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { useI18n } from "@/lib/i18n";
import { PriceChangeNotice } from "@/components/cart/PriceChangeNotice";
import { CartLineItem } from "@/components/cart/CartLineItem";
import { CartStockBanner } from "@/components/cart/CartStockBanner";
import { CartSummary } from "@/components/cart/CartSummary";
import { CartMobileBar } from "@/components/cart/CartMobileBar";
import { Trash2, ShoppingBag, ArrowRight } from "lucide-react";

export default function CartPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const [mounted, setMounted] = useState(false);
  const {
    items,
    removeItem,
    updateQuantity,
    clearCart,
    error,
    stock,
    checkingStock,
    checkAvailability,
    resolveStockIssues,
    priceChanges,
    dismissPriceChanges,
  } = useCartStore();
  const { user } = useAuthStore();

  useEffect(() => {
    setMounted(true);
  }, []);

  // The cart survives in localStorage, its stock figures do not: revalidate on
  // arrival so a sold-out line is caught here rather than by a rejected order.
  useEffect(() => {
    if (!mounted) return;
    checkAvailability();
    // Intentionally mount-only — quantity edits are re-checked against the
    // fetched numbers below without another round trip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // itemId → shortfall, derived so quantity edits update it instantly.
  const stockIssues = useMemo(() => {
    const map = new Map<
      string,
      { available: number; exists: boolean; requested: number }
    >();
    for (const ci of items) {
      const known = stock[ci.item.id];
      if (!known) continue;
      if (known.exists && known.available >= ci.quantity) continue;
      map.set(ci.item.id, {
        available: known.exists ? known.available : 0,
        exists: known.exists,
        requested: ci.quantity,
      });
    }
    return map;
  }, [items, stock]);

  const hasStockIssues = stockIssues.size > 0;

  const handleFixCart = () => {
    resolveStockIssues();
    toast.success(t.cart.cartFixed);
  };

  // Calculate total from items to ensure reactivity
  const total = useMemo(() => {
    return items.reduce(
      (sum, cartItem) => sum + cartItem.price * cartItem.quantity,
      0
    );
  }, [items]);

  const unitCount = useMemo(
    () => items.reduce((sum, ci) => sum + ci.quantity, 0),
    [items]
  );

  const handleCheckout = () => {
    if (hasStockIssues) {
      toast.error(t.cart.stockIssueTitle);
      return;
    }
    if (!user) {
      router.push("/login?redirect=/checkout");
      return;
    }
    router.push("/checkout");
  };

  const itemName = (ci: (typeof items)[number]) =>
    locale === "ar" ? ci.item.nameAr || ci.item.name : ci.item.name;

  const itemDescription = (ci: (typeof items)[number]) =>
    locale === "ar"
      ? ci.item.descriptionAr || ci.item.description
      : ci.item.description;

  const checkoutDisabled = items.length === 0 || hasStockIssues || checkingStock;

  // Loading skeleton — prevents hydration mismatch & matches final layout
  if (!mounted) {
    return (
      <div className="container px-4 py-6 sm:px-6 md:py-10 lg:px-8">
        <div className="space-y-2 border-b border-border pb-5 md:pb-6">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="mt-6 grid gap-6 md:mt-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-32 w-full rounded-md sm:h-36" />
            ))}
          </div>
          <Skeleton className="h-80 w-full rounded-md" />
        </div>
      </div>
    );
  }

  // Empty state
  if (items.length === 0) {
    return (
      <div className="container px-4 py-6 sm:px-6 md:py-10 lg:px-8">
        <PageHeader title={t.cart.title} />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="mx-auto max-w-xl py-6 md:py-10"
        >
          <EmptyState
            icon={<ShoppingBag />}
            title={t.cart.empty}
            description={
              locale === "ar"
                ? "تصفّح قطع غيار المصاعد الأصلية من مونترا، وضيف اللي محتاجه لسلتك."
                : "Browse genuine elevator spare parts from Montra and add what you need to your cart."
            }
            action={
              <Button size="lg" variant="electric" className="group" asChild>
                <Link href="/items">
                  {t.cart.continueShopping}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                </Link>
              </Button>
            }
          />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="container px-4 py-6 sm:px-6 md:py-10 lg:px-8">
      <PageHeader
        title={t.cart.title}
        description={
          <span className="flex items-center gap-2 text-small">
            {/* span, not Badge: PageHeader renders the description in a <p> */}
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-border bg-secondary px-2 text-caption font-semibold tabular-nums text-secondary-foreground">
              {items.length}
            </span>
            <span>
              {items.length === 1
                ? locale === "ar"
                  ? "منتج"
                  : "item"
                : t.cart.itemsInCart}
              {unitCount !== items.length && (
                <span className="tabular-nums">
                  {" · "}
                  {unitCount} {locale === "ar" ? "وحدة" : "units"}
                </span>
              )}
            </span>
          </span>
        }
        actions={
          <Button
            variant="ghost"
            onClick={clearCart}
            className="h-11 text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
          >
            <Trash2 />
            {t.cart.clearCart}
          </Button>
        }
      />

      {/* Repriced since added — the totals below already use the new prices */}
      <PriceChangeNotice
        items={items}
        priceChanges={priceChanges}
        onDismiss={dismissPriceChanges}
        className="mb-6"
      />

      {/* Stock revalidation banner — the cart is stale, say so and offer the fix */}
      {hasStockIssues && <CartStockBanner onFix={handleFixCart} />}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        {/* Line items */}
        <div className="min-w-0">
          <ul className="space-y-3">
            {items.map((cartItem, i) => (
              <CartLineItem
                key={cartItem.item.id}
                cartItem={cartItem}
                index={i}
                name={itemName(cartItem)}
                description={itemDescription(cartItem)}
                issue={stockIssues.get(cartItem.item.id)}
                priceChange={priceChanges[cartItem.item.id]}
                removeItem={removeItem}
                updateQuantity={updateQuantity}
              />
            ))}
          </ul>

          <div className="mt-5">
            <Button variant="outline" size="lg" asChild className="group">
              <Link href="/items">
                <ArrowRight className="h-4 w-4 rotate-180 transition-transform group-hover:-translate-x-0.5 rtl:rotate-0 rtl:group-hover:translate-x-0.5" />
                {t.cart.continueShopping}
              </Link>
            </Button>
          </div>
        </div>

        {/* Order summary */}
        <CartSummary
          total={total}
          error={error}
          hasStockIssues={hasStockIssues}
          checkingStock={checkingStock}
          checkoutDisabled={checkoutDisabled}
          onCheckout={handleCheckout}
        />
      </div>

      <CartMobileBar
        total={total}
        checkingStock={checkingStock}
        checkoutDisabled={checkoutDisabled}
        onCheckout={handleCheckout}
      />
    </div>
  );
}
