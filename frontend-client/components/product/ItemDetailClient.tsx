"use client";

import { useEffect, useState } from "react";
import { Item } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, isUnpriced } from "@/lib/utils";
import { toast } from "react-hot-toast";
import {
  ShoppingCart,
  RotateCcw,
  BadgeCheck,
  Handshake,
  Clock,
  Receipt,
  MapPin,
} from "lucide-react";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { categoryPath, productPath } from "@/lib/seo/site";
import { toGaItem, trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { realSpecs } from "@/lib/catalog/specs";
import type { ReviewSummary } from "@/lib/trust/types";
import { ProductGallery } from "@/components/product/detail/ProductGallery";
import { BuyBox } from "@/components/product/detail/BuyBox";
import { TrustBlock } from "@/components/product/detail/TrustBlock";
import { ProductSpecs } from "@/components/product/detail/ProductSpecs";
import { RelatedProducts } from "@/components/product/detail/RelatedProducts";
import { QuantityStepper } from "@/components/product/detail/QuantityStepper";
import { formatDaysAr, formatGovernoratesAr } from "@/components/product/detail/format";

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
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [relatedItems, setRelatedItems] = useState<Item[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [mounted, setMounted] = useState(false);
  // Src of the gallery image that failed to load (swaps to the placeholder)
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();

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
    if (!item || isUnpriced(item)) return; // no supplier listing => nothing to sell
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
    { icon: Receipt, text: t.productDelivery.costAtCheckout },
  ];

  const breadcrumb = [
    { name: t.items.title, href: "/items" },
    ...(categoryName && item.category
      ? [{ name: categoryName, href: categoryPath(item.category) }]
      : []),
    { name: itemName, href: productPath(item) },
  ];

  return (
    <div className="container mx-auto px-4 pb-12 pt-5 sm:px-6 md:pt-8 lg:px-8">
      <div className="mb-5 lg:mb-8">
        <Breadcrumbs items={breadcrumb} label={isAr ? "مسار التصفح" : "Breadcrumb"} />
      </div>

      <div className="grid gap-6 md:gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14">
        <ProductGallery
          images={images}
          activeImage={activeImage}
          onSelect={setActiveImage}
          itemName={itemName}
          showActiveImage={showActiveImage}
          activeSrc={activeSrc}
          onActiveError={setBrokenSrc}
          favorited={favorited}
          onFavorite={handleFavorite}
          isAr={isAr}
        />

        <div className="flex flex-col gap-5">
          <BuyBox
            item={item}
            itemName={itemName}
            categoryName={categoryName}
            brandLabel={brandLabel}
            montraRating={montraRating}
            unpriced={unpriced}
            inStock={inStock}
            totalStock={totalStock}
            hasLeadTime={hasLeadTime}
            leadTime={leadTime}
            governorateCount={governorateCount}
            quantity={quantity}
            setQuantity={setQuantity}
            onAddToCart={handleAddToCart}
          />
          <TrustBlock guarantees={guarantees} delivery={delivery} />
        </div>
      </div>

      <ProductSpecs
        itemDescription={itemDescription}
        brandRef={item.brandRef}
        brandLabel={brandLabel}
        categoryName={categoryName}
        specRows={specRows}
      />

      <RelatedProducts
        category={item.category}
        loading={loadingRelated}
        items={relatedItems}
      />

      {/* Sticky mobile buy bar — only when there is something to buy */}
      {!unpriced && (
        <StickyActionBar>
          <div className="flex min-w-0 items-center gap-2">
            <div className="shrink-0">
              <p className="text-caption text-muted-foreground">{isAr ? "الإجمالي" : "Total"}</p>
              <p className="text-body font-bold text-foreground tabular-nums">
                {formatCurrency((item.finalPrice || 0) * quantity, locale)}
              </p>
            </div>
            <QuantityStepper value={quantity} onChange={setQuantity} isAr={isAr} />
            <Button
              variant="electric"
              size="touch"
              className="min-w-0 flex-1 px-3"
              onClick={handleAddToCart}
              disabled={!inStock}
            >
              <ShoppingCart className="hidden !size-5 min-[400px]:block" />
              <span className="truncate">{t.items.addToCart}</span>
            </Button>
          </div>
        </StickyActionBar>
      )}
    </div>
  );
}
