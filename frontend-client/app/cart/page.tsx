"use client";

import { useState, useEffect, useMemo, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { LoyaltyCard } from "@/components/loyalty/LoyaltyCard";
import { ProductThumb } from "@/components/product/ProductThumb";
import { Price } from "@/components/v2/Price";
import { useI18n } from "@/lib/i18n";
import { useShopCopy } from "@/lib/i18n/shop";
import { tFmt } from "@/lib/utils";
import { ProPriceBadge } from "@/components/product/ProPriceBadge";
import { cartLinePro, cartProSavings, cartProType } from "@/lib/catalog/pro-price";
import { CartNotice, type CartNoticeRow } from "@/components/cart/CartNotice";
import { PayBar } from "@/components/cart/PayBar";
import { StoreAvailabilityBanner } from "@/components/store/StoreAvailabilityBanner";
import { useStoreAvailability } from "@/lib/store/store-availability";
import { useStoreCurrency } from "@/lib/store/store-currency";
import { productPath } from "@/lib/seo/site";
import { lineNeedsQuote } from "@/lib/quotes/quote-request";
import { buyLines, isQuoteLine, isQuoteOnly, MAX_BATCH_ITEMS, quoteLines } from "@/lib/quotes/cart-mode";
import { useV11 } from "@/lib/i18n/v11";
import {
  Trash2,
  ShoppingBag,
  Minus,
  Plus,
  ChevronLeft,
  Lock,
  AlertTriangle,
  Loader2,
  FileText,
  TrendingUp,
  ShoppingCart,
} from "lucide-react";

export default function CartPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const copy = useShopCopy();
  const store = useStoreAvailability();
  const currency = useStoreCurrency();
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
    setLineMode,
  } = useCartStore();
  const v11 = useV11();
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
      // Section B is quoted, not shipped from stock: only a vanished product is an issue.
      if ((lineNeedsQuote(ci) || isQuoteLine(ci)) && known.exists) continue;
      map.set(ci.item.id, {
        available: known.exists ? known.available : 0,
        exists: known.exists,
        requested: ci.quantity,
      });
    }
    return map;
  }, [items, stock]);

  // Decision 3: section A (buy) and section B (one batch quote request).
  const buy = useMemo(() => buyLines(items), [items]);
  const quote = useMemo(() => quoteLines(items), [items]);
  const hasStockIssues = stockIssues.size > 0;

  const moveLine = (itemId: string, mode: "BUY" | "QUOTE") => {
    setLineMode(itemId, mode);
    toast.success(mode === "QUOTE" ? v11.cart.movedToQuote : v11.cart.movedToBuy);
  };

  const handleFixCart = () => {
    resolveStockIssues();
    toast.success(t.cart.cartFixed);
  };

  // Calculate total from items to ensure reactivity
  const total = useMemo(() => {
    return buy.reduce(
      (sum, cartItem) => sum + cartItem.price * cartItem.quantity,
      0
    );
  }, [buy]);

  // Verified pro savings, from the last server check (the prices checkout charges).
  const proSavings = useMemo(() => cartProSavings(buy), [buy]);
  const proType = useMemo(() => cartProType(buy), [buy]);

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

  // Loading skeleton — the shape of the page, no spinner (ق١٢)
  if (!mounted) {
    return (
      <div className="container px-4 py-6 sm:px-6 lg:px-8 lg:py-8" aria-busy="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
          <div className="divide-y divide-divider rounded-lg bg-card shadow-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3 p-4">
                <Skeleton className="h-20 w-20 shrink-0 rounded-sm" />
                <div className="flex-1 space-y-3">
                  <Skeleton className="h-4 w-2/3" />
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-11 w-32 rounded" />
                    <Skeleton className="h-5 w-20" />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-4 rounded-xl bg-card p-5 shadow-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-[54px] w-full rounded" />
          </div>
        </div>
      </div>
    );
  }

  // Empty state
  if (items.length === 0) {
    return (
      <div className="container px-4 py-6 sm:px-6 lg:px-8 lg:py-16">
        <h1 className="sr-only">{copy.cart.title}</h1>
        <EmptyState
          className="v2-rise mx-auto max-w-xl border-none bg-transparent"
          icon={<ShoppingBag strokeWidth={1.75} />}
          title={t.cart.empty}
          description={copy.cart.emptyBody}
          action={
            <Button size="lg" variant="electric" asChild>
              <Link href="/items">{copy.cart.browse}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  // One notice block (stock › prices › unpriced), never three banners.
  const changedLines = items.filter((ci) => priceChanges[ci.item.id]);
  const notices: CartNoticeRow[] = [];
  if (hasStockIssues) {
    notices.push({
      key: "stock",
      tone: "danger",
      icon: AlertTriangle,
      title: copy.cart.stockTitle,
      body: t.cart.fixCartHint,
      action: (
        <Button size="default" variant="outline" onClick={handleFixCart}>
          {copy.cart.fix}
        </Button>
      ),
    });
  }
  if (changedLines.length > 0) {
    notices.push({
      key: "prices",
      tone: "warning",
      icon: TrendingUp,
      title: copy.cart.priceTitle,
      body: copy.cart.priceBody,
      action: (
        <Button size="default" variant="ghost" onClick={dismissPriceChanges}>
          {copy.cart.dismiss}
        </Button>
      ),
    });
  }

  const renderLine = (cartItem: (typeof items)[number], i: number, section: "BUY" | "QUOTE") => {
    const issue = stockIssues.get(cartItem.item.id);
    // Section B: a quote line shows no price; a quote-only line can't move to A.
    const inB = section === "QUOTE";
    const quoteOnly = isQuoteOnly(cartItem);
    const pro = inB ? null : cartLinePro(cartItem);
    const change = priceChanges[cartItem.item.id];
    const name = itemName(cartItem) || "";
    return (
      <li
        key={cartItem.item.id}
        data-cart-line={cartItem.item.id}
        className="v2-rise flex gap-3 p-4"
        style={{ "--i": i } as CSSProperties}
      >
        {/* Thumbnail 80 / radius 8 on the well */}
        <Link
          href={productPath(cartItem.item)}
          className="focus-ring relative block h-20 w-20 shrink-0 rounded-sm"
          tabIndex={-1}
          aria-hidden
        >
          <ProductThumb src={cartItem.item.images?.[0]} sizes="80px" className="size-full rounded-sm" iconClassName="h-6 w-6" />
        </Link>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start gap-2">
            <Link
              href={productPath(cartItem.item)}
              className="focus-ring line-clamp-2 min-w-0 flex-1 rounded-sm text-[15px] font-medium leading-snug text-foreground hover:text-action-text"
            >
              {name}
            </Link>
            <button
              type="button"
              onClick={() => removeItem(cartItem.item.id)}
              aria-label={`${t.cart.removeItem}: ${name}`}
              className="focus-ring -me-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded text-muted-foreground transition-colors duration-200 hover:bg-destructive-soft hover:text-destructive"
            >
              <Trash2 className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
          {/* One piece costs what the line costs: the unit price shows from two up. */}
          {!inB && cartItem.quantity > 1 ? (
            <p className="-mt-1 text-[13px] text-muted-foreground">{copy.cart.each(copy.money(cartItem.price))}</p>
          ) : null}

          {issue && (
            <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-destructive">
              <span>
                {issue.available <= 0
                  ? t.cart.noLongerAvailable
                  : t.cart.onlyLeft.replace("{count}", String(issue.available))}
              </span>
              <button
                type="button"
                onClick={() =>
                  issue.available > 0
                    ? updateQuantity(cartItem.item.id, issue.available)
                    : removeItem(cartItem.item.id)
                }
                className="focus-ring inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-2"
              >
                {issue.available > 0
                  ? t.cart.reduceToAvailable.replace("{count}", String(issue.available))
                  : t.cart.removeItem}
              </button>
            </p>
          )}

          {/* Footer: stepper at the start, the line total at the end */}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label={t.cart.quantity}
              className="inline-flex h-11 items-center rounded border-[1.5px] border-input bg-card"
            >
              <button
                type="button"
                onClick={() => updateQuantity(cartItem.item.id, Math.max(1, cartItem.quantity - 1))}
                disabled={cartItem.quantity <= 1}
                aria-label={copy.product.decrease}
                className="focus-ring grid h-full w-11 place-items-center rounded text-foreground transition-colors duration-200 hover:bg-surface disabled:opacity-40"
              >
                <Minus className="h-4 w-4" strokeWidth={1.75} />
              </button>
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
                className="h-full w-12 bg-transparent text-center text-[15px] font-medium tabular-nums text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action/40 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                aria-label={t.cart.quantity}
              />
              <button
                type="button"
                onClick={() => updateQuantity(cartItem.item.id, cartItem.quantity + 1)}
                aria-label={copy.product.increase}
                className="focus-ring grid h-full w-11 place-items-center rounded text-foreground transition-colors duration-200 hover:bg-surface"
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {inB ? (
              <Badge variant="secondary" className="gap-1">
                <FileText className="h-3 w-3" />
                {quoteOnly ? v11.cart.quoteOnly : copy.cart.onQuote}
              </Badge>
            ) : (
              <div className="flex flex-col items-end gap-1 text-end">
                <Price amount={cartItem.price * cartItem.quantity} currency={currency} size="md" className="text-foreground" />
                {pro ? (
                  <ProPriceBadge
                    type={pro.type}
                    regularPrice={pro.regularPrice * cartItem.quantity}
                    size="sm"
                    className="justify-end"
                  />
                ) : null}
                {change ? (
                  <span className="text-[13px] font-medium text-warning">{copy.cart.was(copy.money(change.from))}</span>
                ) : null}
              </div>
            )}
          </div>

          {/* Move between A and B (decision 3). Quote-only lines stay in B. */}
          {inB && quoteOnly ? null : (
            <button
              type="button"
              onClick={() => moveLine(cartItem.item.id, inB ? "BUY" : "QUOTE")}
              className="focus-ring inline-flex min-h-11 items-center gap-2 self-start rounded-sm text-[13px] font-semibold text-action-text hover:underline"
            >
              {inB ? (
                <ShoppingCart className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
              ) : (
                <FileText className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
              )}
              {inB ? v11.cart.toBuy : v11.cart.toQuote}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="container px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header — one title, one quiet trailing action */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold leading-[1.35] text-foreground md:text-[26px]">
            {copy.cart.title}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground tabular-nums">
            {copy.cart.lines(items.length)}
            {unitCount !== items.length && ` · ${copy.cart.units(unitCount)}`}
          </p>
        </div>
        <Button
          variant="ghost"
          onClick={clearCart}
          className="text-[13px] font-medium text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
          {copy.cart.clear}
        </Button>
      </div>

      <CartNotice rows={notices} className="mb-6" />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[1fr_380px]">
        {/* Line items — one surface, divider rows, line totals on one edge */}
        <div className="min-w-0 space-y-6">
          {buy.length > 0 && (
            <section aria-labelledby="cart-a-title">
              <div className="mb-3">
                <h2 id="cart-a-title" className="text-lg font-bold text-foreground">{v11.cart.buyTitle}</h2>
                <p className="mt-1 text-[13px] text-muted-foreground">{v11.cart.buySub}</p>
              </div>
              <ul className="divide-y divide-divider rounded-lg bg-card shadow-1">
                {buy.map((cartItem, i) => renderLine(cartItem, i, "BUY"))}
              </ul>
            </section>
          )}

          {quote.length > 0 && (
            <section aria-labelledby="cart-b-title" data-testid="cart-quote-section">
              <div className="mb-3">
                <h2 id="cart-b-title" className="text-lg font-bold text-foreground">{v11.cart.quoteTitle}</h2>
                <p className="mt-1 text-[13px] text-muted-foreground">{v11.cart.quoteSub}</p>
              </div>
              <ul className="divide-y divide-divider rounded-lg bg-card shadow-1">
                {quote.map((cartItem, i) => renderLine(cartItem, i, "QUOTE"))}
              </ul>
            </section>
          )}

          <Link
            href="/items"
            className="focus-ring mt-3 inline-flex min-h-11 items-center gap-1 rounded-sm text-[15px] font-medium text-action-text hover:underline"
          >
            {t.cart.continueShopping}
            <ChevronLeft className="h-4 w-4 ltr:rotate-180" strokeWidth={1.75} aria-hidden />
          </Link>
        </div>

        {/* Order summary — or, with unpriced products, the open-market request */}
        <div className="min-w-0 space-y-4 xl:sticky xl:top-24">
          {buy.length > 0 && (
            <section className="rounded-xl bg-card p-5 shadow-2" aria-labelledby="cart-summary-title">
              <h2 id="cart-summary-title" className="text-base font-bold text-foreground">
                {copy.cart.summary}
              </h2>

              <dl className="mt-4 space-y-3 text-[15px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">{t.cart.subtotal}</dt>
                  <dd>
                    <Price amount={total} currency={currency} size="sm" className="text-[15px] font-medium text-foreground" />
                  </dd>
                </div>
                {proSavings > 0 && (
                  <p className="text-[13px] font-medium text-success">
                    {tFmt(proType === "COMPANY" ? t.proPrice.savedCompany : t.proPrice.savedTechnician, {
                      amount: copy.money(proSavings),
                    })}
                  </p>
                )}
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">{t.cart.shipping}</dt>
                  <dd className="text-end text-[13px] text-muted-foreground">{t.checkout.shippingLater}</dd>
                </div>
              </dl>

              <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-divider pt-4">
                <span className="text-[15px] font-medium text-foreground">{t.cart.total}</span>
                <Price amount={total} currency={currency} size="lg" className="text-foreground" />
              </div>

              {error && <p className="mt-3 text-[13px] font-medium text-destructive">{error}</p>}
              {hasStockIssues && (
                <p className="mt-3 text-[13px] font-medium text-destructive">{t.cart.checkoutBlocked}</p>
              )}

              {!store.available ? (
                <StoreAvailabilityBanner className="mt-5" />
              ) : (
                <Button
                  size="cta"
                  variant="electric"
                  className="mt-5 w-full max-xl:hidden"
                  onClick={handleCheckout}
                  disabled={buy.length === 0 || hasStockIssues || checkingStock}
                >
                  {checkingStock ? (
                    <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Lock className="h-5 w-5" strokeWidth={1.75} />
                  )}
                  {checkingStock ? t.cart.checkingStock : t.cart.proceedToCheckout}
                </Button>
              )}

              {/* The one reassurance line, where the customer hesitates (ق١٠) */}
              <p className="mt-3 text-center text-[13px] text-muted-foreground">{copy.cart.reassure}</p>
              {quote.length > 0 && (
                <p className="mt-2 text-center text-[13px] text-muted-foreground">{v11.cart.checkoutOnlyA}</p>
              )}
            </section>
          )}

          {quote.length > 0 && (
            <section className="rounded-xl bg-card p-5 shadow-2" aria-labelledby="cart-ask-title">
              <h2 id="cart-ask-title" className="text-base font-bold text-foreground">
                {v11.batch.title}
              </h2>
              <p className="mt-1 text-[13px] tabular-nums text-muted-foreground">{v11.cart.pieces(quote.length)}</p>
              {buy.length === 0 ? (
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{v11.cart.noBuyLines}</p>
              ) : null}
              {quote.length > MAX_BATCH_ITEMS ? (
                <p className="mt-3 text-[13px] font-medium text-destructive">{v11.batch.max(MAX_BATCH_ITEMS)}</p>
              ) : null}
              {/* One filled primary per screen: checkout owns it when section A has lines. */}
              <Button size="cta" variant={buy.length > 0 ? "outline" : "electric"} className="mt-4 w-full whitespace-nowrap" asChild>
                <Link href="/cart/quote">
                  <FileText className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                  {v11.cart.send}
                </Link>
              </Button>
              <p className="mt-3 text-[13px] text-muted-foreground">{copy.cart.offersHint}</p>
            </section>
          )}

          {/* Loyalty status / upsell strip (renders null for guests) */}
          <LoyaltyCard variant="strip" />
        </div>
      </div>

      {buy.length > 0 && store.available ? (
        <PayBar label={t.cart.subtotal} amount={total} currency={currency} className="xl:hidden">
          <Button size="cta" variant="electric" className="w-full" onClick={handleCheckout} disabled={hasStockIssues || checkingStock}>
            {checkingStock ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" /> : null}
            {checkingStock ? t.cart.checkingStock : t.cart.proceedToCheckout}
          </Button>
        </PayBar>
      ) : null}
    </div>
  );
}
