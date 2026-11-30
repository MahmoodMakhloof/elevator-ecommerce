"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "react-hot-toast";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { LoyaltyCard } from "@/components/loyalty/LoyaltyCard";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, tFmt } from "@/lib/utils";
import { ProPriceBadge } from "@/components/product/ProPriceBadge";
import { cartLinePro, cartProSavings, cartProType } from "@/lib/catalog/pro-price";
import { PriceChangeNotice } from "@/components/cart/PriceChangeNotice";
import { StoreAvailabilityBanner } from "@/components/store/StoreAvailabilityBanner";
import { useStoreAvailability } from "@/lib/store/store-availability";
import { productPath } from "@/lib/seo/site";
import { cartNeedsQuote, lineNeedsQuote } from "@/lib/quotes/quote-request";
import { QuoteRequestForm } from "@/components/quote/QuoteRequestForm";
import {
  Trash2,
  ShoppingBag,
  Minus,
  Plus,
  ShieldCheck,
  ArrowRight,
  Lock,
  Truck,
  PackageCheck,
  AlertTriangle,
  Loader2,
  Wand2,
  FileText,
  PhoneCall,
} from "lucide-react";

export default function CartPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const store = useStoreAvailability();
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
      // Priced by the Montra team on a quote: only a vanished product is an issue.
      if (lineNeedsQuote(ci) && known.exists) continue;
      map.set(ci.item.id, {
        available: known.exists ? known.available : 0,
        exists: known.exists,
        requested: ci.quantity,
      });
    }
    return map;
  }, [items, stock]);

  const hasStockIssues = stockIssues.size > 0;
  // One product without a price turns the whole cart into a quote request.
  const needsQuote = cartNeedsQuote(items);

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

  // Verified pro savings, from the last server check (the prices checkout charges).
  const proSavings = useMemo(() => cartProSavings(items), [items]);
  const proType = useMemo(() => cartProType(items), [items]);

  const unitCount = useMemo(
    () => items.reduce((sum, ci) => sum + ci.quantity, 0),
    [items]
  );

  const handleCheckout = () => {
    // Store countries only (Egypt for now); elsewhere: the open market.
    if (!store.available) return;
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

  // Loading skeleton — prevents hydration mismatch & matches final layout
  if (!mounted) {
    return (
      <div className="container px-3 py-7 sm:px-5 lg:px-8">
        <div className="space-y-2">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="mt-8 grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-[1fr_380px]">
          <div className="space-y-px overflow-hidden rounded-md border border-border">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-36 w-full rounded-none" />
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
      <div className="container px-3 py-7 sm:px-5 lg:px-8 lg:py-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="mx-auto max-w-xl"
        >
          <EmptyState
            icon={<ShoppingBag />}
            title={t.cart.empty}
            description={
              locale === "ar"
                ? "تصفّح قطع الغيار من مصادر بتعتمدها مونترا وضيف اللي محتاجه لسلتك."
                : "Browse spare parts from sources Montra approves and add what you need to your cart."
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
    <div className="container px-3 py-8 sm:px-5 lg:px-8 lg:py-10">
      {/* Header */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            {t.cart.title}
          </h1>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="secondary" className="tabular-nums">
              {items.length}
            </Badge>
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
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={clearCart}
          className="text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
          {t.cart.clearCart}
        </Button>
      </div>

      {/* Repriced since added — the totals below already use the new prices */}
      <PriceChangeNotice
        items={items}
        priceChanges={priceChanges}
        onDismiss={dismissPriceChanges}
        className="mb-6"
      />

      {needsQuote && (
        <div
          role="note"
          className="mb-6 flex items-start gap-3 rounded-lg border border-primary/30 bg-accent/40 p-4 sm:p-5"
        >
          <FileText className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 text-sm leading-relaxed">
            <p className="font-semibold text-foreground">
              {locale === "ar"
                ? "سلتك هتتبعت كطلب عرض سعر"
                : "Your cart will be sent as a quote request"}
            </p>
            <p className="mt-1 text-muted-foreground">
              {locale === "ar"
                ? "فيها منتجات سعرها مش متاح أونلاين. ابعت الطلب وفريق مونترا هيدوّر عليها ويكلّمك بعرض سعر للسلة كلها — من غير ما تدفع حاجة دلوقتي."
                : "Some products have no online price. Send the request and the Montra team will source them and call you with a quote for the whole cart — nothing to pay now."}
            </p>
          </div>
        </div>
      )}

      {/* Stock revalidation banner — the cart is stale, say so and offer the fix */}
      {hasStockIssues && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="mb-6 rounded-lg border border-destructive/30 bg-destructive-soft p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start gap-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-destructive">
                {t.cart.stockIssueTitle}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-destructive/90">
                {t.cart.stockIssueDescription}
              </p>
            </div>
            <div className="flex flex-col items-start gap-1">
              <Button size="sm" variant="destructive" onClick={handleFixCart}>
                <Wand2 className="h-4 w-4" />
                {t.cart.fixCart}
              </Button>
              <span className="text-[11px] text-destructive/80">
                {t.cart.fixCartHint}
              </span>
            </div>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:gap-5 xl:grid-cols-[1fr_380px]">
        {/* Line items */}
        <div className="min-w-0">
          <Card className="overflow-hidden">
            <ul className="divide-y divide-border">
              {items.map((cartItem, i) => {
                const issue = stockIssues.get(cartItem.item.id);
                return (
                <motion.li
                  key={cartItem.item.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.35,
                    ease: "easeOut",
                    delay: Math.min(i * 0.04, 0.2),
                  }}
                  className="group/item flex gap-4 p-4 transition-colors hover:bg-surface/50 sm:gap-5 sm:p-5"
                >
                  {/* Thumbnail */}
                  <Link
                    href={productPath(cartItem.item)}
                    className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-surface sm:h-28 sm:w-28"
                  >
                    {cartItem.item.images?.[0] ? (
                      <Image
                        src={cartItem.item.images[0]}
                        alt={itemName(cartItem) || ""}
                        fill
                        sizes="112px"
                        className="object-cover transition-transform duration-300 group-hover/item:scale-105"
                      />
                    ) : (
                      <ProductImagePlaceholder />
                    )}
                  </Link>

                  {/* Details */}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={productPath(cartItem.item)}
                          className="block truncate text-base font-semibold leading-snug transition-colors hover:text-primary"
                        >
                          {itemName(cartItem)}
                        </Link>
                        {itemDescription(cartItem) && (
                          <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                            {itemDescription(cartItem)}
                          </p>
                        )}
                        {issue && (
                          <Badge
                            variant="destructive"
                            className="mt-2 max-w-full"
                          >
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
                      <button
                        type="button"
                        onClick={() => removeItem(cartItem.item.id)}
                        aria-label={t.cart.removeItem}
                        className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Footer: qty stepper + price */}
                    <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-3">
                      <div>
                        <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
                          {t.cart.quantity}
                        </span>
                        <div className="inline-flex items-center rounded-lg border border-border bg-card shadow-xs">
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
                            className="flex h-9 w-9 items-center justify-center rounded-s-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-40"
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
                            className="h-9 w-12 border-x border-border bg-transparent text-center text-sm font-semibold text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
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
                            className="flex h-9 w-9 items-center justify-center rounded-e-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {issue && (
                          <button
                            type="button"
                            onClick={() =>
                              issue.available > 0
                                ? updateQuantity(
                                    cartItem.item.id,
                                    issue.available
                                  )
                                : removeItem(cartItem.item.id)
                            }
                            className="mt-1.5 block text-xs font-medium text-destructive underline-offset-2 hover:underline"
                          >
                            {issue.available > 0
                              ? t.cart.reduceToAvailable.replace(
                                  "{count}",
                                  String(issue.available)
                                )
                              : t.cart.removeItem}
                          </button>
                        )}
                      </div>

                      {lineNeedsQuote(cartItem) ? (
                        <div className="text-end">
                          <Badge variant="secondary" className="gap-1">
                            <FileText className="h-3 w-3" />
                            {locale === "ar" ? "بعرض سعر" : "Priced on quote"}
                          </Badge>
                        </div>
                      ) : (
                      <div className="text-end">
                        <p className="text-lg font-bold tabular-nums text-foreground">
                          {formatCurrency(cartItem.price * cartItem.quantity)}
                        </p>
                        {(() => {
                          const pro = cartLinePro(cartItem);
                          return pro ? (
                            <ProPriceBadge
                              type={pro.type}
                              regularPrice={pro.regularPrice * cartItem.quantity}
                              size="sm"
                              className="mt-0.5 justify-end"
                            />
                          ) : null;
                        })()}
                        {priceChanges[cartItem.item.id] && (
                          <p className="mt-0.5 text-xs font-medium text-warning tabular-nums">
                            {tFmt(t.cart.priceWas, {
                              price: formatCurrency(
                                priceChanges[cartItem.item.id].from
                              ),
                            })}
                            {cartItem.quantity > 1 &&
                              (locale === "ar" ? " للوحدة" : " each")}
                          </p>
                        )}
                        {cartItem.quantity > 1 && (
                          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                            {formatCurrency(cartItem.price)}{" "}
                            {locale === "ar" ? "للوحدة" : "each"}
                          </p>
                        )}
                      </div>
                      )}
                    </div>
                  </div>
                </motion.li>
                );
              })}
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

        {/* Order summary — or, with unpriced products, the quote request */}
        <div className="xl:min-w-0">
          {needsQuote ? (
            <Card className="overflow-hidden">
              <div className="bg-ink px-6 py-5 text-ink-foreground">
                <h2 className="text-base font-semibold tracking-tight">
                  {locale === "ar" ? "طلب عرض سعر" : "Request a quote"}
                </h2>
                <p className="mt-0.5 text-sm text-ink-foreground/70">
                  {locale === "ar"
                    ? "من غير حساب — بالاسم والموبايل بس"
                    : "No account needed — just your name and mobile"}
                </p>
              </div>
              <CardContent className="p-4 pt-6">
                <ol className="mb-6 space-y-2 border-b border-border pb-6 text-xs text-muted-foreground">
                  {(locale === "ar"
                    ? [
                        "بتبعت السلة وبياناتك.",
                        "فريق مونترا بيسعّر كل المنتجات ويكلّمك.",
                        "بيوصلك عرض السعر على واتساب ولينك الطلب — توافق وبعدها تدفع.",
                      ]
                    : [
                        "You send the cart and your details.",
                        "The Montra team prices every product and calls you.",
                        "You get the quote on WhatsApp and your request link — accept, then pay.",
                      ]
                  ).map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold text-primary">
                        {i + 1}
                      </span>
                      <span className="pt-0.5">{step}</span>
                    </li>
                  ))}
                </ol>
                {hasStockIssues ? (
                  <div className="mb-4 flex items-start gap-2 rounded-lg bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{t.cart.checkoutBlocked}</span>
                  </div>
                ) : (
                  <QuoteRequestForm lines={items} />
                )}
                <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
                  <PhoneCall className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {locale === "ar"
                    ? "بنكلّمك عادةً في نفس اليوم في مواعيد العمل."
                    : "We usually call back the same working day."}
                </p>
              </CardContent>
            </Card>
          ) : (
          <Card className="overflow-hidden lg:sticky lg:top-24">
            {/* Ink summary header */}
            <div className="bg-ink px-6 py-5 text-ink-foreground">
              <h2 className="text-base font-semibold tracking-tight">
                {locale === "ar" ? "ملخص الطلب" : "Order summary"}
              </h2>
              <p className="mt-0.5 text-sm text-ink-foreground/70">
                {locale === "ar"
                  ? "مراجعة قبل الدفع"
                  : "Review before checkout"}
              </p>
            </div>

            <CardContent className="p-4 pt-6">
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t.cart.subtotal}</dt>
                  <dd className="font-semibold tabular-nums">
                    {formatCurrency(total)}
                  </dd>
                </div>
                {proSavings > 0 && (
                  <p className="font-medium text-success">
                    {tFmt(proType === "COMPANY" ? t.proPrice.savedCompany : t.proPrice.savedTechnician, {
                      amount: formatCurrency(proSavings),
                    })}
                  </p>
                )}
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t.cart.shipping}</dt>
                  <dd className="text-muted-foreground">
                    {t.checkout.shippingLater}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
                <span className="text-sm font-semibold">{t.cart.total}</span>
                <span className="text-2xl font-bold tabular-nums text-foreground">
                  {formatCurrency(total)}
                </span>
              </div>

              {error && (
                <div className="mt-4 rounded-lg bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
                  {error}
                </div>
              )}

              {hasStockIssues && (
                <div className="mt-4 flex items-start gap-2 rounded-lg bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{t.cart.checkoutBlocked}</span>
                </div>
              )}

              {!store.available && <StoreAvailabilityBanner className="mt-6" />}
              {store.available && (
              <Button
                size="xl"
                variant="electric"
                className="mt-6 w-full"
                onClick={handleCheckout}
                disabled={items.length === 0 || hasStockIssues || checkingStock}
              >
                {checkingStock ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                {checkingStock
                  ? t.cart.checkingStock
                  : t.cart.proceedToCheckout}
              </Button>
              )}

              {/* Trust microcopy */}
              <ul className="mt-6 space-y-3 border-t border-border pt-6 text-xs text-muted-foreground">
                <li className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
                  <span>
                    {locale === "ar"
                      ? "مصادر موثّقة ومعتمدة من مونترا"
                      : "Verified sources approved by Montra"}
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Lock className="h-4 w-4 shrink-0 text-success" />
                  <span>
                    {locale === "ar"
                      ? "عملية دفع وإتمام طلب آمنة"
                      : "Secure checkout & order processing"}
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Truck className="h-4 w-4 shrink-0 text-success" />
                  <span>
                    {locale === "ar"
                      ? "شحن مُتتبَّع إلى موقعك"
                      : "Tracked delivery to your site"}
                  </span>
                </li>
              </ul>
            </CardContent>
          </Card>

          )}

          {/* Loyalty status / upsell strip (renders null for guests) */}
          <LoyaltyCard variant="strip" className="mt-4" />

          {/* Reassurance footnote */}
          <div className="mt-4 flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
            <PackageCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span>
              {locale === "ar"
                ? "تُراجَع الأسعار النهائية قبل تأكيد الطلب. الشحن يُحدَّد لاحقًا ويُدفع عند الاستلام."
                : "Final pricing is reviewed before you confirm the order. Shipping is set later and paid on delivery."}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
