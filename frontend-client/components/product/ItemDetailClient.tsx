"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Item } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useI18n } from "@/lib/i18n";
import { cn, isUnpriced } from "@/lib/utils";
import { Price } from "@/components/v2/Price";
import { shopCopy, useShopCopy } from "@/lib/i18n/shop";
import { toast } from "sonner";
import {
  Heart,
  ArrowLeft,
  ShoppingCart,
  Minus,
  Plus,
  Truck,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  FileText,
  BadgeCheck,
} from "lucide-react";
import { ProductCard } from "@/components/product/ProductCard";
import { ProPriceBadge } from "@/components/product/ProPriceBadge";
import { withoutPro } from "@/lib/catalog/pro-price";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { brandPath, categoryPath } from "@/lib/seo/site";
import { trimmedSrc } from "@/lib/media/trimmed";
import { toGaItem, trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { realSpecs } from "@/lib/catalog/specs";
import { MontraRatingLine } from "@/components/trust/MontraRatingLine";
import type { ReviewSummary } from "@/lib/trust/types";
import { StoreAvailabilityBanner } from "@/components/store/StoreAvailabilityBanner";
import { useStoreAvailability } from "@/lib/store/store-availability";
import { currentStoreCurrency, useStoreCurrency } from "@/lib/store/store-currency";
import { useAuthStore } from "@/lib/store/auth.store";
import { storeItemRequestHref } from "@/lib/market/item-request";
import { useV11 } from "@/lib/i18n/v11";

/**
 * Interactive product detail UI. The product itself is resolved server-side and
 * passed as `initialItem`, so the first paint (and the crawled HTML) already
 * carries the product — this component only layers on interactivity (cart,
 * favorites, gallery) and lazily loads related products on the client.
 */
export function ItemDetailClient({
  initialItem,
  governorateCount = null,
  montraRating,
  belowBuy,
}: {
  initialItem: Item;
  /** Secondary routes rendered under the buy panel (used alternatives). */
  belowBuy?: ReactNode;
  /** Governorates accepting parts orders (checkout's list); null = unknown. */
  governorateCount?: number | null;
  montraRating?: ReviewSummary | null;
}) {
  const { t, locale } = useI18n();
  const copy = useShopCopy();
  const v11 = useV11();
  const router = useRouter();
  const [item, setItem] = useState<Item>(initialItem);
  // Pro badge only when the backend returned a lower price for this account.
  const proDiscount =
    !!item.proDiscountType &&
    typeof item.regularPrice === "number" &&
    item.regularPrice > (item.finalPrice || 0);
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [relatedItems, setRelatedItems] = useState<Item[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [mounted, setMounted] = useState(false);
  // Src of the gallery image that failed to load (swaps to the placeholder)
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  // Src of the gallery image that finished loading (fades it in, ق٧)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();
  const store = useStoreAvailability();
  const currency = useStoreCurrency();
  // Verified technicians/companies (proType is set only once verified) may
  // get Montra's pro discount: the page is rendered anonymously, so re-read it.
  const proUser = useAuthStore((s) => !!(s.user as { proType?: string | null } | null)?.proType);
  useEffect(() => {
    if (!proUser) {
      // Signed out (or not a pro): never keep a pro price on screen.
      setItem((cur) => withoutPro(cur));
      return;
    }
    let off = false;
    apiClient
      .getItem(initialItem.id)
      .then((fresh: Item) => {
        if (!off && fresh?.id === initialItem.id) setItem((cur) => ({ ...cur, finalPrice: fresh.finalPrice, proDiscountType: fresh.proDiscountType, regularPrice: fresh.regularPrice }));
      })
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [proUser, initialItem.id]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // The sticky buy bar (phones) only shows once the inline buy box has scrolled
  // out of view, so two identical CTAs are never on screen together (W-02).
  const buyBoxRef = useRef<HTMLDivElement>(null);
  const [showBar, setShowBar] = useState(false);
  useEffect(() => {
    const el = buyBoxRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setShowBar(!entry.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [item.id, isUnpriced(item)]);

  // One view_item per product page — feeds GA's "items viewed" report, which
  // is how demand for unpriced products shows up at all.
  useEffect(() => {
    trackEvent(CONVERSION_EVENTS.viewItem, {
      currency: currentStoreCurrency(),
      value: initialItem.finalPrice || undefined,
      items: [toGaItem(initialItem)],
    });
  }, [initialItem]);

  // Re-seed from the server whenever the route (and thus initialItem) changes,
  // and (re)load related products for the current item's category.
  useEffect(() => {
    setItem(initialItem);
    setActiveImage(0);
    setQuantity(1);
    setBrokenSrc(null);

    const categoryId = initialItem.category?.id;
    if (!categoryId) {
      setRelatedItems([]);
      return;
    }
    let cancelled = false;
    setLoadingRelated(true);
    (async () => {
      try {
        const res = await apiClient.getItems({ categoryId, limit: 8 });
        const related: Item[] = res.items ?? [];
        if (!cancelled) {
          setRelatedItems(related.filter((i) => i.id !== initialItem.id).slice(0, 6));
        }
      } catch {
        // Related products are non-critical — fail silently.
      } finally {
        if (!cancelled) setLoadingRelated(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialItem]);

  const handleAddToCart = () => {
    if (!item) return;
    // Quote-only items go to the cart's quote section (v11 decision 2): the cart
    // sends them, with any other quote lines, as ONE batch quote request.
    if (isUnpriced(item)) {
      addItem(item, quantity, undefined, 0, "QUOTE");
      toast.success(v11.product.addedToQuote, { action: { label: locale === "ar" ? "عرض السلة" : "View cart", onClick: () => router.push("/cart") } });
      return;
    }
    const price = item.finalPrice || 0;
    addItem(item, quantity, undefined, price);
    toast.success(t.items.addedToCart, { action: { label: locale === "ar" ? "عرض السلة" : "View cart", onClick: () => router.push("/cart") } });
  };

  const handleFavorite = async () => {
    if (!item) return;
    try {
      const added = await toggleFavorite(item.id);
      toast.success(added ? copy.product.favoriteAdded : copy.product.favoriteRemoved);
    } catch {
      toast.error(copy.product.favoriteFailed);
    }
  };

  const images: string[] =
    Array.isArray(item.images) && item.images.length
      ? (item.images as string[])
      : [];
  const activeSrc = images[activeImage] ?? null;
  const showActiveImage = activeSrc != null && activeSrc !== brokenSrc;

  // Get localized item details
  const itemName = locale === 'ar' ? (item.nameAr || item.name) : item.name;
  const itemDescription = locale === 'ar' ? (item.descriptionAr || item.description) : item.description;
  const categoryName = locale === 'ar' ? (item.category?.nameAr || item.category?.name) : item.category?.name;

  const inStock = item.stockAvailability?.isAvailable || false;
  const totalStock = item.stockAvailability?.totalStock || 0;
  const leadTime = item.stockAvailability?.lowestLeadTime;
  const unpriced = isUnpriced(item);
  // Quote-only (v11 decision 2): primary «اطلب عرض سعر» opens the request form with this
  // catalog item locked (decision 4); secondary «أضف للسلة» adds it to the cart's quote section.
  // Short labels: they must never truncate on a phone.
  const requestHref = storeItemRequestHref(item, quantity);
  const askLabel = v11.product.askQuote;
  const favorited = mounted && isFavorite(item.id);
  const isAr = locale === "ar";
  // The manufacturer, in the reader's language. Only a linked brand is shown:
  // the bare `brand` text of an unlinked product may still be the name of the
  // shop it was sourced from.
  const brandLabel = item.brandRef
    ? (isAr ? item.brandRef.nameAr || item.brandRef.name : item.brandRef.name)
    : null;
  // Only specs the catalogue actually backs — the parser's name echo, brand
  // duplicate and unitless "variant" never reach the table.
  const specRows = realSpecs(item.specifications, item, isAr ? "ar" : "en");
  // 999 is the backend's "no supplier listing" sentinel, not a real lead time.
  const hasLeadTime =
    !unpriced && typeof leadTime === "number" && leadTime > 0 && leadTime < 999;

  // «ضمان مونترا» and delivery in one card, three rows — only what /warranty
  // commits to and the facts the platform holds (no promised courier days).
  const assurances = [
    { icon: RotateCcw, title: copy.product.returnsTitle, sub: copy.product.returnsSub },
    { icon: BadgeCheck, title: copy.product.genuineTitle, sub: copy.product.genuineSub },
    {
      icon: Truck,
      title: governorateCount ? copy.product.deliveryTo(governorateCount) : copy.product.deliveryTitle,
      sub: `${hasLeadTime ? `${copy.product.shipsIn(leadTime!)} ` : ""}${copy.product.shippingSub}`,
    },
  ];

  return (
    <div className="container mx-auto px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
      {/* Breadcrumb */}
      <nav
        aria-label={copy.product.breadcrumb}
        className="mb-2 flex min-w-0 items-center gap-1 text-[13px] text-muted-foreground lg:mb-6"
      >
        <Link href="/items" className="focus-ring inline-flex min-h-11 shrink-0 items-center rounded-sm hover:text-foreground">
          {t.items.title}
        </Link>
        {categoryName && item.category && (
          <>
            <ChevronRight className="h-4 w-4 shrink-0 rtl:rotate-180" strokeWidth={1.75} aria-hidden />
            <Link
              href={categoryPath(item.category)}
              className="focus-ring inline-flex min-h-11 max-w-[60%] shrink-0 items-center truncate rounded-sm hover:text-foreground sm:max-w-none"
            >
              {categoryName}
            </Link>
          </>
        )}
        {/* Phones show the trail up to the category; the product name is the
            <h1> right below, so repeating it here only crowds the row. */}
        <ChevronRight className="hidden h-4 w-4 shrink-0 rtl:rotate-180 sm:block" strokeWidth={1.75} aria-hidden />
        <span className="hidden min-w-0 truncate text-foreground sm:block" aria-current="page">{itemName}</span>
      </nav>

      {/* grid-cols-1 (minmax(0,1fr)) on phones: an auto column would grow to
          its widest child and push the page past the screen edge. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
        {/* Gallery — 1:1 on the sunken well, the frame reserved before load (ق٧) */}
        <div className="min-w-0 space-y-3 lg:sticky lg:top-24 lg:self-start">
          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-well">
            {showActiveImage ? (
              <Image
                key={activeSrc}
                src={trimmedSrc(activeSrc)}
                alt={itemName}
                fill
                sizes="(max-width: 1024px) 100vw, 55vw"
                className="v2-img object-contain p-[10%]"
                data-loaded={loadedSrc === activeSrc}
                priority
                onLoad={() => setLoadedSrc(activeSrc)}
                onError={() => setBrokenSrc(activeSrc)}
              />
            ) : (
              <ProductImagePlaceholder className="bg-well" iconClassName="h-16 w-16" />
            )}
            <button
              type="button"
              className="focus-ring absolute end-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-card shadow-1"
              onClick={handleFavorite}
              aria-label={favorited ? copy.product.favoriteRemove : copy.product.favoriteAdd}
              aria-pressed={favorited}
            >
              <Heart
                className={cn(
                  "h-5 w-5 transition-colors duration-200",
                  favorited ? "fill-destructive text-destructive" : "text-muted-foreground"
                )}
                strokeWidth={1.75}
              />
            </button>
          </div>

          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-2">
              {images.map((img, index) => (
                <button
                  type="button"
                  key={img + index}
                  className={cn(
                    "focus-ring relative aspect-square min-h-11 overflow-hidden rounded-sm bg-well transition-opacity duration-200",
                    index === activeImage ? "ring-2 ring-action" : "opacity-80 hover:opacity-100"
                  )}
                  onClick={() => setActiveImage(index)}
                  aria-label={copy.product.image(index + 1)}
                  aria-current={index === activeImage}
                >
                  <Image
                    src={trimmedSrc(img)}
                    alt=""
                    fill
                    sizes="(max-width: 768px) 20vw, 100px"
                    className="object-contain p-1"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* Title block */}
          <div className="space-y-2">
            {(brandLabel || categoryName) && (
              <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
                {brandLabel &&
                  (item.brandRef ? (
                    <Link href={brandPath(item.brandRef)} className="focus-ring rounded-sm text-action-text hover:underline">
                      {brandLabel}
                    </Link>
                  ) : (
                    <span>{brandLabel}</span>
                  ))}
                {brandLabel && categoryName && <span aria-hidden>·</span>}
                {categoryName && <span>{categoryName}</span>}
              </p>
            )}
            <h1 className="text-2xl font-bold leading-[1.35] text-foreground md:text-[26px]">
              {itemName}
            </h1>
            <MontraRatingLine summary={montraRating} />
            {!unpriced && (
              <p className="flex items-center gap-2 text-[13px]">
                <span
                  className={cn("h-2 w-2 rounded-full", inStock ? "bg-success" : "bg-destructive")}
                  aria-hidden
                />
                <span className={cn("font-medium", inStock ? "text-success" : "text-destructive")}>
                  {inStock ? copy.product.inStock : copy.product.outOfStock}
                </span>
                {inStock && totalStock > 0 && (
                  <span className="text-muted-foreground tabular-nums">· {copy.product.available(totalStock)}</span>
                )}
              </p>
            )}
          </div>

          {/* Buy panel — the hero (ق١); no price at all while no supplier lists this item */}
          {unpriced ? (
            <div ref={buyBoxRef} className="rounded-xl bg-card p-5 shadow-2">
              <div className="flex items-start gap-3">
                <FileText className="mt-0.5 h-5 w-5 shrink-0 text-action" strokeWidth={1.75} aria-hidden />
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-foreground">
                    {isAr ? "متاح عبر السوق المفتوح" : "Available through the open market"}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {isAr
                      ? "تصلك عروض من التجار في منطقتك. الطلب مجاني."
                      : "Traders in your area send you offers. The request is free."}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <QuantityStepper
                  value={quantity}
                  onChange={setQuantity}
                  isAr={isAr}
                  className="h-12 shrink-0"
                />
                <Button variant="electric" size="xl" className="min-w-0 flex-1 gap-2 whitespace-nowrap px-4" asChild>
                  <Link href={requestHref}>
                    <FileText className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                    <span>{askLabel}</span>
                  </Link>
                </Button>
              </div>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="mt-3 w-full gap-2 whitespace-nowrap"
                onClick={handleAddToCart}
              >
                <ShoppingCart className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                {v11.product.addToCart}
              </Button>
              {item.category?.id && (
                <Button
                  variant="outline"
                  size="lg"
                  className="mt-4 h-auto min-h-11 w-full gap-2 whitespace-normal py-2 text-center"
                  asChild
                >
                  <Link href={categoryPath(item.category)}>
                    {isAr ? `تصفّح بدائل في ${categoryName}` : `Browse alternatives in ${categoryName}`}
                    <ArrowLeft className="h-4 w-4 ltr:rotate-180" />
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <div ref={buyBoxRef} className="rounded-xl bg-card p-5 shadow-2">
              {proDiscount && item.proDiscountType && typeof item.regularPrice === "number" ? (
                <ProPriceBadge type={item.proDiscountType} regularPrice={item.regularPrice} className="mb-2" />
              ) : null}
              <Price
                amount={item.finalPrice || 0}
                currency={currency}
                size="xl"
                className="text-[32px] text-foreground"
                currencyClassName="text-xs"
              />
              {/* The one reassurance line (ق١٠) */}
              <p className="mt-2 text-[13px] text-muted-foreground">
                {proDiscount ? copy.product.vatIncludedPro : copy.product.vatIncluded}
              </p>

              {!store.available ? (
                <StoreAvailabilityBanner className="mt-5" />
              ) : (
                <div className="mt-5 flex items-center gap-3">
                  <QuantityStepper value={quantity} onChange={setQuantity} isAr={isAr} className="h-12 shrink-0" />
                  <Button
                    variant="electric"
                    size="xl"
                    className="min-w-0 flex-1 gap-2 px-4"
                    onClick={handleAddToCart}
                    disabled={!inStock}
                  >
                    <ShoppingCart className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{t.items.addToCart}</span>
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Secondary routes: used alternatives, ask other traders (page-level slots) */}
          {belowBuy ? (
            <div className="flex flex-col gap-3 empty:hidden [&>div]:m-0 [&>div]:max-w-none [&>div]:p-0 [&>section]:m-0 [&>section]:max-w-none [&>section]:p-0">
              {belowBuy}
            </div>
          ) : null}

          {/* ضمان مونترا + delivery — one surface, three rows */}
          <section aria-labelledby="montra-guarantee-title" className="rounded-lg bg-card shadow-1">
            <div className="flex items-center justify-between gap-3 pe-2 ps-4 pt-2">
              <h2 id="montra-guarantee-title" className="text-[15px] font-medium text-foreground">
                {copy.product.guaranteeTitle}
              </h2>
              <Link
                href="/warranty"
                className="focus-ring inline-flex min-h-11 shrink-0 items-center rounded-sm px-2 text-[13px] font-medium text-action-text hover:underline"
              >
                {copy.product.guaranteeDetails}
              </Link>
            </div>
            <ul className="divide-y divide-divider">
              {assurances.map((g) => {
                const Icon = g.icon;
                return (
                  <li key={g.title} className="flex items-start gap-3 px-4 py-3">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-action" strokeWidth={1.75} aria-hidden />
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium text-foreground">{g.title}</p>
                      <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{g.sub}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      {/* Details — description, plus a specs card only when real specs exist */}
      <section
        className={cn(
          "mt-12 grid grid-cols-1 gap-8",
          specRows.length > 0 && "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12"
        )}
      >
        <div>
          <h2 className="mb-3 text-base font-bold text-foreground">{copy.product.description}</h2>
          {itemDescription ? (
            <p className="max-w-prose whitespace-pre-line text-[15px] leading-[1.8] text-foreground">
              {itemDescription}
            </p>
          ) : (
            <p className="text-[15px] text-muted-foreground">{copy.product.noDescription}</p>
          )}
          {item.brandRef && brandLabel && (
            <Link
              href={brandPath(item.brandRef)}
              className="focus-ring mt-4 inline-flex min-h-11 items-center gap-1 rounded-sm text-[15px] font-medium text-action-text hover:underline"
            >
              {copy.product.allBrand(brandLabel)}
              <ChevronLeft className="h-4 w-4 ltr:rotate-180" strokeWidth={1.75} aria-hidden />
            </Link>
          )}
        </div>

        {specRows.length > 0 && (
          <div>
            <h2 className="mb-3 text-base font-bold text-foreground">{copy.product.specs}</h2>
            <dl className="divide-y divide-divider rounded-lg bg-card px-4 shadow-1">
              {categoryName && <SpecRow label={copy.product.category} value={categoryName} />}
              {brandLabel && <SpecRow label={copy.product.brand} value={brandLabel} />}
              {specRows.map((row) => (
                <SpecRow key={row.key} label={row.label} value={row.value} />
              ))}
            </dl>
          </div>
        )}
      </section>

      {/* Related Products */}
      {(loadingRelated || relatedItems.length > 0) && (
        <section className="mt-12">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 className="text-base font-bold text-foreground">{copy.product.related}</h2>
            {item.category?.id && (
              <Link
                href={categoryPath(item.category)}
                className="focus-ring inline-flex min-h-11 items-center gap-1 rounded-sm text-[13px] font-medium text-action-text hover:underline"
              >
                {copy.product.viewAll}
                <ChevronLeft className="h-4 w-4 ltr:rotate-180" strokeWidth={1.75} aria-hidden />
              </Link>
            )}
          </div>

          {loadingRelated ? (
            <div className="flex gap-3 overflow-hidden pb-4" aria-hidden>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="w-[220px] shrink-0 overflow-hidden rounded-lg bg-card shadow-1">
                  <Skeleton className="aspect-square w-full rounded-none" />
                  <div className="space-y-2 p-3">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-5 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 scrollbar-hide sm:mx-0 sm:px-0">
              {relatedItems.map((relatedItem) => (
                <div key={relatedItem.id} className="w-[220px] shrink-0 snap-start">
                  <ProductCard item={relatedItem} sizes="220px" />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Sticky mobile buy bar — the price and the one action */}
      {!showBar ? null : unpriced ? (
        <div data-page-bar className="fixed inset-x-0 bottom-[var(--bottom-nav-h)] z-40 bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2 lg:hidden">
          {/* Two short actions side by side; no stepper here so neither label is cut on 360px. */}
          <div className="container mx-auto flex items-center gap-3 px-1">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="min-w-0 flex-1 gap-2 whitespace-nowrap px-3"
              onClick={handleAddToCart}
            >
              <ShoppingCart className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              {v11.product.addToCart}
            </Button>
            <Button variant="electric" size="lg" className="min-w-0 flex-[1.4] gap-2 whitespace-nowrap px-3" asChild>
              <Link href={requestHref}>
                <FileText className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                <span>{askLabel}</span>
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        store.available && (
          <div data-page-bar className="fixed inset-x-0 bottom-[var(--bottom-nav-h)] z-40 bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2 lg:hidden">
            <div className="container mx-auto flex items-center gap-3 px-1">
              <Price
                amount={(item.finalPrice || 0) * quantity}
                currency={currency}
                size="md"
                className="shrink-0 text-foreground"
              />
              <Button
                variant="electric"
                size="lg"
                className="min-w-0 flex-1 gap-2"
                onClick={handleAddToCart}
                disabled={!inStock}
              >
                <ShoppingCart className="h-5 w-5" strokeWidth={1.75} />
                <span className="truncate">{t.items.addToCart}</span>
              </Button>
            </div>
          </div>
        )
      )}
    </div>
  );
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 text-[15px]">
      <dt className="text-muted-foreground">{label}</dt>
      {/* dir=auto keeps Latin values like "1 m/s" from flipping in RTL */}
      <dd dir="auto" className="text-end font-medium text-foreground">{value}</dd>
    </div>
  );
}

function QuantityStepper({
  value,
  onChange,
  isAr,
  compact = false,
  className,
}: {
  value: number;
  onChange: (updater: (q: number) => number) => void;
  isAr: boolean;
  compact?: boolean;
  className?: string;
}) {
  const copy = isAr ? shopCopy.ar : shopCopy.en;
  // 44px wide in both sizes (touch target); compact only narrows the value.
  const btn =
    "focus-ring grid h-full min-h-11 w-11 place-items-center rounded text-muted-foreground transition-colors duration-200 hover:text-foreground disabled:opacity-40";
  return (
    <div
      role="group"
      aria-label={copy.product.quantity}
      className={cn("inline-flex items-center rounded border-[1.5px] border-input bg-card", className)}
    >
      <button
        type="button"
        onClick={() => onChange((q) => Math.max(1, q - 1))}
        disabled={value <= 1}
        className={btn}
        aria-label={copy.product.decrease}
      >
        <Minus className="h-4 w-4" strokeWidth={1.75} />
      </button>
      <span
        className={cn("text-center text-[15px] font-medium tabular-nums", compact ? "w-8" : "w-10")}
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange((q) => q + 1)}
        className={btn}
        aria-label={copy.product.increase}
      >
        <Plus className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}
