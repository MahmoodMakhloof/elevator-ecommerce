"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Heart, ShoppingCart, Check, FileText } from "lucide-react";
import { Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useI18n } from "@/lib/i18n";
import { productPath } from "@/lib/seo/site";
import { trimmedSrc } from "@/lib/media/trimmed";
import { formatCurrency, cn, isUnpriced } from "@/lib/utils";
import { storeItemRequestHref } from "@/lib/market/item-request";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { ProPriceBadge } from "@/components/product/ProPriceBadge";
import { useProPricedItem } from "@/lib/catalog/use-pro-prices";
import { proOf } from "@/lib/catalog/pro-price";
import { toast } from "react-hot-toast";
import Link from "next/link";

interface ProductCardProps {
  item: Item;
  /** Mark above-the-fold images as high priority for LCP */
  priority?: boolean;
  /** Rendered image width per breakpoint; match the grid the card sits in. */
  sizes?: string;
}

export function ProductCard({
  item: listedItem,
  priority = false,
  sizes = "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw",
}: ProductCardProps) {
  // The signed-in account's price: a verified pro's price is fetched on the
  // client (the grid HTML is shared and anonymous), batched across cards.
  const item = useProPricedItem(listedItem);
  const pro = proOf(item);
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();
  const { t, locale } = useI18n();

  // Avoid hydration mismatch by deferring favorites state until after mount
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  // Swap to the token placeholder when there is no image or the URL fails
  const [imageError, setImageError] = useState(false);

  const handleAddToCart = () => {
    // Quote-only items have the open-market request instead (owner 2026-12-07).
    if (isUnpriced(item)) return;
    const price = item.finalPrice || 0;
    addItem(item, 1, undefined, price);
    toast.success(t.items.addedToCart);
  };

  const handleFavorite = async () => {
    try {
      const added = await toggleFavorite(item.id);
      toast.success(added ? locale === 'ar' ? 'تمت الإضافة للمفضلة' : 'Added to favorites' : locale === 'ar' ? 'تمت الإزالة من المفضلة' : 'Removed from favorites');
    } catch (error) {
      toast.error(locale === 'ar' ? 'فشل تحديث المفضلة' : 'Failed to update favorites');
    }
  };

  const image =
    Array.isArray(item.images) && item.images.length > 0
      ? item.images[0]
      : null;
  const showImage = image != null && !imageError;
  const price = item.finalPrice || 0;
  const unpriced = isUnpriced(item);
  const stockAvailable = item.stockAvailability?.isAvailable || false;
  const totalStock = item.stockAvailability?.totalStock || 0;
  const favorited = mounted && isFavorite(item.id);

  // Get localized item name and description
  const itemName = locale === 'ar' ? (item.nameAr || item.name) : item.name;
  const categoryName = locale === 'ar' ? (item.category.nameAr || item.category.name) : item.category.name;

  return (
    <Card className="group relative flex h-full flex-col overflow-hidden rounded-lg border-border p-0 transition-all duration-300 hover:-translate-y-1 hover:border-border-strong hover:shadow-lg">
      {/* Image */}
      <Link href={productPath(item)} className="relative block">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface">
          {showImage ? (
            <Image
              src={trimmedSrc(image)}
              alt={itemName}
              fill
              priority={priority}
              sizes={sizes}
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              onError={() => setImageError(true)}
            />
          ) : (
            <ProductImagePlaceholder />
          )}

          {/* Subtle scrim for legibility of overlaid chips */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-foreground/15 via-transparent to-foreground/5 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

          {/* Favorite */}
          <button
            onClick={(e) => {
              e.preventDefault();
              handleFavorite();
            }}
            className="absolute top-2 z-20 grid h-9 w-9 place-items-center rounded-full border border-border bg-card/85 shadow-sm backdrop-blur-md transition-all hover:scale-105 hover:border-border-strong end-2"
            aria-label="Toggle favorite"
          >
            <Heart
              className={cn(
                "h-4 w-4 transition-colors",
                favorited
                  ? "fill-destructive text-destructive"
                  : "text-muted-foreground"
              )}
            />
          </button>

          {/* Brand */}
          {/* Only a linked manufacturer: unlinked brand text may be a source shop */}
          {item.brandRef && (
            <div className="absolute top-2 z-10 start-2">
              <Badge variant="secondary" className="bg-card/85 text-foreground shadow-xs backdrop-blur-md">
                {locale === "ar" ? item.brandRef.nameAr || item.brandRef.name : item.brandRef.name}
              </Badge>
            </div>
          )}

          {/* Stock status — not for a quote-only product: its button below says it once. */}
          {!unpriced && (
          <div className="absolute bottom-3 z-10 start-3">
            <Badge
              variant={stockAvailable ? "success" : "destructive"}
              className="shadow-xs backdrop-blur-md [&_svg]:size-3"
            >
              {stockAvailable ? (
                <>
                  <Check />
                  {`${totalStock} ${locale === 'ar' ? 'متوفر' : 'In Stock'}`}
                </>
              ) : (
                locale === 'ar' ? 'غير متوفر' : 'Out of Stock'
              )}
            </Badge>
          </div>
          )}
        </div>
      </Link>

      {/* Content */}
      <div className="flex flex-1 flex-col gap-2 p-2.5 sm:gap-2.5 sm:p-4">
        {item.category && (
          <Badge variant="outline" className="w-fit px-2 py-0 text-[11px] font-medium text-muted-foreground">
            {categoryName}
          </Badge>
        )}

        <div className="flex-1">
          <Link href={productPath(item)}>
            <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary">
              {itemName}
            </h3>
          </Link>
        </div>

        {/* Price + Add. A product with no supplier price has one clear action
            instead: it goes in the cart and the cart becomes a quote request. */}
        {unpriced ? (
          <div className="border-t border-border pt-2.5">
            <Button
              variant="outline"
              asChild
              className="h-10 w-full gap-1.5 border-electric/40 px-2 text-electric hover:bg-electric/10 hover:text-electric"
            >
              <Link
                href={storeItemRequestHref(item)}
                aria-label={locale === 'ar' ? `اطلب عروض أسعار لهذه القطعة: ${itemName}` : `Ask traders for prices on this part: ${itemName}`}
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate">{locale === 'ar' ? 'اطلب عروض أسعار' : 'Ask for prices'}</span>
              </Link>
            </Button>
          </div>
        ) : (
          <div className="flex items-end justify-between border-t border-border pt-2.5">
            <div className="flex flex-col">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {locale === 'ar' ? 'السعر' : 'Price'}
              </span>
              <span className="text-xl font-bold tracking-tight text-electric">
                {formatCurrency(price, locale)}
              </span>
              {pro ? <ProPriceBadge type={pro.type} regularPrice={pro.regularPrice} size="sm" className="mt-0.5" /> : null}
            </div>
            <Button
              variant="electric"
              size="default"
              onClick={handleAddToCart}
              disabled={!stockAvailable}
              className="gap-1.5"
              aria-label={t.items.addToCart}
            >
              <ShoppingCart className="h-4 w-4" />
              <span className="hidden sm:inline">{locale === 'ar' ? 'أضف' : 'Add'}</span>
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
