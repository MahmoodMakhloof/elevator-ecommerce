"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Item } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, cn, isUnpriced } from "@/lib/utils";
import { toast } from "react-hot-toast";
import {
  Heart,
  ArrowLeft,
  ShoppingCart,
  Minus,
  Plus,
  ShieldCheck,
  Truck,
  ChevronRight,
  RotateCcw,
  FileText,
  Tag,
  BadgeCheck,
  Handshake,
  Clock,
  Receipt,
  MapPin,
} from "lucide-react";
import { ProductCard } from "@/components/product/ProductCard";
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
import { useAuthStore } from "@/lib/store/auth.store";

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
}: {
  initialItem: Item;
  /** Governorates accepting parts orders (checkout's list); null = unknown. */
  governorateCount?: number | null;
  montraRating?: ReviewSummary | null;
}) {
  const { t, locale } = useI18n();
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
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();
  const store = useStoreAvailability();
  // Verified technicians/companies (proType is set only once verified) may
  // get Montra's pro discount: the page is rendered anonymously, so re-read it.
  const proUser = useAuthStore((s) => !!(s.user as { proType?: string | null } | null)?.proType);
  useEffect(() => {
    if (!proUser) return;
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

  // One view_item per product page — feeds GA's "items viewed" report, which
  // is how demand for unpriced products shows up at all.
  useEffect(() => {
    trackEvent(CONVERSION_EVENTS.viewItem, {
      currency: "EGP",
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
    if (isUnpriced(item)) {
      // No supplier price: it rides in the cart and the cart becomes a quote request.
      addItem(item, quantity, undefined, 0);
      toast.success(locale === 'ar' ? 'اتضاف للسلة — هنسعّره لك في عرض سعر' : 'Added — we will price it in a quote');
      return;
    }
    const price = item.finalPrice || 0;
    addItem(item, quantity, undefined, price);
    toast.success(t.items.addedToCart);
  };

  const handleFavorite = async () => {
    if (!item) return;
    const added = await toggleFavorite(item.id);
    toast.success(added ? (locale === 'ar' ? 'تمت الإضافة للمفضلة' : 'Added to favorites') : (locale === 'ar' ? 'تمت الإزالة من المفضلة' : 'Removed from favorites'));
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
  const favorited = mounted && isFavorite(item.id);
  const isAr = locale === "ar";
  // Only specs the catalogue actually backs — the parser's name echo, brand
  // duplicate and unitless "variant" never reach the table.
  // The manufacturer, in the reader's language. Only a linked brand is shown:
  // the bare `brand` text of an unlinked product may still be the name of the
  // shop it was sourced from.
  const brandLabel = item.brandRef
    ? (isAr ? item.brandRef.nameAr || item.brandRef.name : item.brandRef.name)
    : null;
  const specRows = realSpecs(item.specifications, item, isAr ? "ar" : "en");
  // 999 is the backend's "no supplier listing" sentinel, not a real lead time.
  const hasLeadTime =
    !unpriced && typeof leadTime === "number" && leadTime > 0 && leadTime < 999;

  // "ضمان مونترا" — exactly the three commitments published on /warranty,
  // including its exclusion for installed parts.
  const guarantees = [
    { icon: RotateCcw, title: t.guarantee.returnsTitle, sub: t.guarantee.productReturnsSub },
    { icon: BadgeCheck, title: t.guarantee.productAuthenticityTitle, sub: t.guarantee.productAuthenticitySub },
    { icon: Handshake, title: t.guarantee.mediationTitle, sub: t.guarantee.productMediationSub },
  ];

  // Delivery: only facts the platform holds. No day count is promised for the
  // courier leg — the only real timing field is the supplier's lead time.
  const delivery = [
    ...(governorateCount
      ? [
          {
            icon: MapPin,
            text: t.productDelivery.coverage.replace(
              "{count}",
              isAr ? formatGovernoratesAr(governorateCount) : `${governorateCount} governorates`
            ),
          },
        ]
      : []),
    ...(hasLeadTime
      ? [
          {
            icon: Clock,
            text: t.productDelivery.shipsIn.replace(
              "{days}",
              isAr ? formatDaysAr(leadTime!) : `${leadTime} business day${leadTime === 1 ? "" : "s"}`
            ),
          },
        ]
      : []),
    { icon: Receipt, text: t.productDelivery.shippingCost },
  ];

  return (
    <div
      className={cn(
        "container mx-auto px-3 py-6 sm:px-5 lg:px-8 lg:pb-12",
        "pb-28"
      )}
    >
      {/* Breadcrumb */}
      <nav
        aria-label={isAr ? "مسار التصفح" : "Breadcrumb"}
        className="mb-4 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground lg:mb-8"
      >
        <Link href="/items" className="shrink-0 transition-colors hover:text-foreground">
          {t.items.title}
        </Link>
        {categoryName && item.category && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" />
            <Link
              href={categoryPath(item.category)}
              className="max-w-[45%] shrink-0 truncate font-medium text-foreground/80 transition-colors hover:text-foreground sm:max-w-none"
            >
              {categoryName}
            </Link>
          </>
        )}
        {/* Phones show the trail up to the category; the product name is the
            <h1> right below, so repeating it here only crowds the row. */}
        <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 rtl:rotate-180 sm:block" />
        <span className="hidden min-w-0 truncate text-foreground sm:block">{itemName}</span>
      </nav>

      {/* grid-cols-1 (minmax(0,1fr)) on phones: an auto column would grow to
          its widest child and push the page past the screen edge. */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14">
        {/* Gallery */}
        <div className="min-w-0 space-y-3 lg:sticky lg:top-24 lg:self-start">
          <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-border bg-card">
            {showActiveImage ? (
              <Image
                src={trimmedSrc(activeSrc)}
                alt={itemName}
                fill
                sizes="(max-width: 1024px) 100vw, 55vw"
                className="object-cover"
                priority
                onError={() => setBrokenSrc(activeSrc)}
              />
            ) : (
              <ProductImagePlaceholder iconClassName="h-16 w-16" />
            )}
            <button
              className="absolute top-4 grid h-10 w-10 place-items-center rounded-full border border-border bg-card/90 shadow-sm backdrop-blur-md transition-all hover:scale-105 hover:border-border-strong end-4"
              onClick={handleFavorite}
              aria-label={isAr ? "إضافة للمفضلة" : "Toggle favorite"}
              aria-pressed={favorited}
            >
              <Heart
                className={cn(
                  "h-5 w-5 transition-colors",
                  favorited ? "fill-destructive text-destructive" : "text-muted-foreground"
                )}
              />
            </button>
          </div>

          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-2">
              {images.map((img, index) => (
                <button
                  key={img + index}
                  className={cn(
                    "relative aspect-square overflow-hidden rounded-lg border bg-card transition-all",
                    index === activeImage
                      ? "border-electric ring-2 ring-electric/30"
                      : "border-border hover:border-border-strong"
                  )}
                  onClick={() => setActiveImage(index)}
                  aria-label={`${itemName} ${index + 1}`}
                >
                  <Image
                    src={trimmedSrc(img)}
                    alt={`${itemName} ${index + 1}`}
                    fill
                    sizes="(max-width: 768px) 20vw, 100px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex min-w-0 flex-col gap-4">
          {/* Title block */}
          <div className="space-y-3">
            {(brandLabel || categoryName) && (
              <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {brandLabel &&
                  (item.brandRef ? (
                    <Link href={brandPath(item.brandRef)} className="text-foreground hover:text-primary hover:underline">
                      {brandLabel}
                    </Link>
                  ) : (
                    <span className="text-foreground">{brandLabel}</span>
                  ))}
                {brandLabel && categoryName && <span aria-hidden>·</span>}
                {categoryName && <span>{categoryName}</span>}
              </p>
            )}
            <h1 className="text-2xl font-bold leading-tight tracking-tight text-foreground md:text-3xl">
              {itemName}
            </h1>
            <MontraRatingLine summary={montraRating} />
            {!unpriced && (
              <p className="flex items-center gap-2 text-sm">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    inStock ? "bg-success" : "bg-destructive"
                  )}
                  aria-hidden
                />
                <span className={cn("font-medium", inStock ? "text-success" : "text-destructive")}>
                  {inStock ? t.items.inStock : t.items.outOfStock}
                </span>
                {inStock && totalStock > 0 && (
                  <span className="text-muted-foreground">
                    · {totalStock} {isAr ? "قطعة متاحة" : "available"}
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Buy box — price hidden entirely while no supplier lists this item */}
          {unpriced ? (
            <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-5">
              <div className="flex items-start gap-3">
                <FileText className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    {isAr ? "متاح بعرض سعر" : "Available on quote"}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {isAr
                      ? "سعره مش معروض أونلاين. ضيفه للسلة وابعتها كطلب عرض سعر — فريق مونترا هيوفّره ويكلّمك بالسعر، من غير ما تدفع حاجة دلوقتي."
                      : "It has no online price. Add it to your cart and send it as a quote request — the Montra team will source it and call you with a price. Nothing to pay now."}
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
                <Button
                  variant="electric"
                  size="xl"
                  className="min-w-0 flex-1 gap-2 px-4"
                  onClick={handleAddToCart}
                >
                  <FileText className="h-5 w-5 shrink-0" />
                  <span className="truncate">{isAr ? "ضيف لطلب عرض السعر" : "Add to quote request"}</span>
                </Button>
              </div>
              {item.category?.id && (
                <Button
                  variant="outline"
                  size="lg"
                  className="mt-4 h-auto min-h-11 w-full gap-2 whitespace-normal py-2.5 text-center"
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
            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
              {proDiscount ? (
                <p className="mb-1 flex flex-wrap items-center gap-2 text-sm">
                  <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
                    {item.proDiscountType === "COMPANY"
                      ? isAr ? "سعر الشركات" : "Company price"
                      : isAr ? "سعر الفنيين" : "Technician price"}
                  </span>
                  <span className="sr-only">{isAr ? "السعر العادي" : "Regular price"}</span>
                  <span className="text-muted-foreground line-through tabular-nums">{formatCurrency(item.regularPrice)}</span>
                </p>
              ) : null}
              <p className="text-3xl font-bold tracking-tight text-foreground tabular-nums md:text-4xl">
                {formatCurrency(item.finalPrice || 0)}
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Tag className="h-3.5 w-3.5 shrink-0" />
                {proDiscount
                  ? isAr
                    ? "شامل ضريبة القيمة المضافة · سعر خاص بحسابك الموثّق"
                    : "VAT included · a special price for your verified account"
                  : isAr
                    ? "شامل ضريبة القيمة المضافة · سعر واحد للجميع"
                    : "VAT included · one fair price for everyone"}
              </p>

              {!store.available ? (
                <StoreAvailabilityBanner className="mt-5" />
              ) : (
              <div className="mt-5 flex items-center gap-3">
                <QuantityStepper
                  value={quantity}
                  onChange={setQuantity}
                  isAr={isAr}
                  className="h-12 shrink-0"
                />
                <Button
                  variant="electric"
                  size="xl"
                  className="min-w-0 flex-1 gap-2 px-4"
                  onClick={handleAddToCart}
                  disabled={!inStock}
                >
                  <ShoppingCart className="h-5 w-5 shrink-0" />
                  <span className="truncate">{t.items.addToCart}</span>
                </Button>
              </div>
              )}
            </div>
          )}

          {/* ضمان مونترا — links to the full policy on /warranty */}
          <section
            aria-labelledby="montra-guarantee-title"
            className="overflow-hidden rounded-2xl border border-border bg-card"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3">
              <h2
                id="montra-guarantee-title"
                className="flex items-center gap-2 text-sm font-semibold text-foreground"
              >
                <span className="grid h-7 w-7 place-items-center rounded-full bg-primary/10 text-primary">
                  <ShieldCheck className="h-4 w-4" strokeWidth={2} />
                </span>
                {t.guarantee.title}
              </h2>
              <Link
                href="/warranty"
                className="shrink-0 text-xs font-medium text-primary hover:underline"
              >
                {t.guarantee.details}
              </Link>
            </div>
            <ul className="divide-y divide-border">
              {guarantees.map((g) => {
                const Icon = g.icon;
                return (
                  <li key={g.title} className="flex items-start gap-3.5 px-4 py-3.5">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{g.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{g.sub}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-border px-4 py-2.5 text-[11px] text-muted-foreground">
              {t.guarantee.onPlatformOnly}
            </p>
          </section>

          {/* Delivery — coverage, supplier lead time, how shipping is priced */}
          <section
            aria-labelledby="delivery-info-title"
            className="rounded-2xl border border-border bg-card px-4 py-3.5"
          >
            <h2
              id="delivery-info-title"
              className="flex items-center gap-2 text-sm font-semibold text-foreground"
            >
              <Truck className="h-5 w-5 text-primary" strokeWidth={1.75} />
              {t.productDelivery.title}
            </h2>
            <ul className="mt-3 space-y-2">
              {delivery.map((d) => {
                const Icon = d.icon;
                return (
                  <li key={d.text} className="flex items-start gap-2.5 text-xs leading-relaxed text-muted-foreground">
                    <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{d.text}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      {/* Details — description, plus a specs table only when real specs exist */}
      <section
        className={cn(
          "mt-14 grid grid-cols-1 gap-4 border-t border-border pt-10",
          specRows.length > 0 && "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-14"
        )}
      >
        <div>
          <h2 className="mb-4 text-lg font-semibold tracking-tight">{t.items.description}</h2>
          {itemDescription ? (
            <p className="whitespace-pre-line text-[15px] leading-8 text-muted-foreground">
              {itemDescription}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {isAr ? "لا يتوفر وصف لهذا المنتج." : "No description available for this product."}
            </p>
          )}
          {item.brandRef && brandLabel && (
            <Link
              href={brandPath(item.brandRef)}
              className="mt-5 inline-flex text-sm font-medium text-primary hover:underline"
            >
              {isAr ? `كل منتجات ${brandLabel} وأسعارها ←` : `All ${brandLabel} products →`}
            </Link>
          )}
        </div>

        {specRows.length > 0 && (
          <div>
            <h2 className="mb-4 text-lg font-semibold tracking-tight">{t.items.specifications}</h2>
            <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border text-sm">
              {categoryName && <SpecRow label={t.items.category} value={categoryName} />}
              {brandLabel && (
                <SpecRow label={isAr ? "العلامة التجارية" : "Brand"} value={brandLabel} />
              )}
              {specRows.map((row) => (
                <SpecRow key={row.key} label={row.label} value={row.value} />
              ))}
            </dl>
          </div>
        )}
      </section>

      {/* Related Products */}
      {(loadingRelated || relatedItems.length > 0) && (
        <section className="mt-14 border-t border-border pt-10">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 className="text-lg font-semibold tracking-tight md:text-xl">
              {t.items.relatedItems}
            </h2>
            {item.category?.id && (
              <Button variant="ghost" size="sm" asChild className="gap-1.5">
                <Link href={categoryPath(item.category)}>
                  {t.common.viewAll}
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            )}
          </div>

          {loadingRelated ? (
            <div className="flex gap-5 overflow-x-auto pb-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-80 w-[260px] flex-shrink-0 rounded-lg" />
              ))}
            </div>
          ) : (
            <div className="flex gap-5 overflow-x-auto pb-4 scrollbar-hide">
              {relatedItems.map((relatedItem) => (
                <div key={relatedItem.id} className="w-[260px] flex-shrink-0">
                  <ProductCard item={relatedItem} />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Sticky mobile buy bar */}
      {unpriced ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 p-3 shadow-lg backdrop-blur-md lg:hidden">
          <div className="container mx-auto flex items-center gap-3 px-1">
            <QuantityStepper
              value={quantity}
              onChange={setQuantity}
              isAr={isAr}
              compact
              className="h-11 shrink-0"
            />
            <Button variant="electric" size="lg" className="min-w-0 flex-1 gap-2" onClick={handleAddToCart}>
              <FileText className="h-5 w-5" />
              <span className="truncate">{isAr ? "ضيف لطلب عرض السعر" : "Add to quote request"}</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 p-3 shadow-lg backdrop-blur-md lg:hidden">
          <div className="container mx-auto flex items-center gap-3 px-1">
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">{isAr ? "الإجمالي" : "Total"}</p>
              <p className="text-lg font-bold tracking-tight text-foreground tabular-nums">
                {formatCurrency((item.finalPrice || 0) * quantity)}
              </p>
            </div>
            <QuantityStepper
              value={quantity}
              onChange={setQuantity}
              isAr={isAr}
              compact
              className="h-11 shrink-0"
            />
            <Button
              variant="electric"
              size="lg"
              className="min-w-0 flex-1 gap-2"
              onClick={handleAddToCart}
              disabled={!inStock}
            >
              <ShoppingCart className="h-5 w-5" />
              <span className="truncate">{t.items.addToCart}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** "27 محافظة" / "محافظتين" / "5 محافظات" — Arabic counted-noun agreement. */
function formatGovernoratesAr(n: number): string {
  if (n === 1) return "محافظة واحدة";
  if (n === 2) return "محافظتين";
  if (n <= 10) return `${n} محافظات`;
  return `${n} محافظة`;
}

/** "3 أيام عمل" / "يومين عمل" / "15 يوم عمل" — Arabic counted-noun agreement. */
function formatDaysAr(n: number): string {
  if (n === 1) return "يوم عمل واحد";
  if (n === 2) return "يومين عمل";
  if (n <= 10) return `${n} أيام عمل`;
  return `${n} يوم عمل`;
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3 odd:bg-surface/60">
      <dt className="capitalize text-muted-foreground">{label}</dt>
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
  const btn = cn(
    "grid h-full place-items-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40",
    compact ? "w-9" : "w-11"
  );
  return (
    <div className={cn("inline-flex items-center rounded-lg border border-border bg-surface", className)}>
      <button
        type="button"
        onClick={() => onChange((q) => Math.max(1, q - 1))}
        disabled={value <= 1}
        className={btn}
        aria-label={isAr ? "إنقاص" : "Decrease"}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span
        className={cn("text-center text-sm font-semibold tabular-nums", compact ? "w-7" : "w-10")}
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange((q) => q + 1)}
        className={btn}
        aria-label={isAr ? "زيادة" : "Increase"}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
