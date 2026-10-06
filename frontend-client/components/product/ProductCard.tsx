"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Heart, ShoppingCart, Check } from "lucide-react";
import { Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useI18n } from "@/lib/i18n";
import { productPath } from "@/lib/seo/site";
import { formatCurrency, truncate, cn, isUnpriced } from "@/lib/utils";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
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
  item,
  priority = false,
  sizes = "(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 25vw",
}: ProductCardProps) {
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
    if (isUnpriced(item)) return; // no supplier listing => nothing to sell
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
  const itemDescription = locale === 'ar' ? (item.descriptionAr || item.description) : item.description;
  const categoryName = locale === 'ar' ? (item.category.nameAr || item.category.name) : item.category.name;

  return (
    <Card className="group relative flex h-full flex-col overflow-hidden p-0 hover-lift">
      {/* Image */}
      <Link href={productPath(item)} className="relative block">
        <div className="relative aspect-square w-full overflow-hidden bg-surface md:aspect-[4/3]">
          {showImage ? (
            <Image
              src={image}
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

          {/* Brand */}
          {/* Only a linked manufacturer: unlinked brand text may be a source shop */}
          {item.brandRef && (
            <div className="absolute top-2 z-10 max-w-[calc(100%-3.75rem)] start-2 md:top-3 md:start-3">
              <Badge variant="secondary" className="max-w-full bg-card/90 text-foreground shadow-xs">
                <span className="truncate">
                  {locale === "ar" ? item.brandRef.nameAr || item.brandRef.name : item.brandRef.name}
                </span>
              </Badge>
            </div>
          )}

          {/* Stock status */}
          <div className="absolute bottom-2 z-10 start-2 md:bottom-3 md:start-3">
            {/* Solid success fill: success on success-soft is only 4.19:1 in light mode;
                white on --success is 4.63:1 (light) and dark ink on it 7.05:1 (dark). */}
            <Badge
              variant={stockAvailable ? "success" : "destructive"}
              className={cn("shadow-xs", stockAvailable && "bg-success text-success-foreground")}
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
        </div>
      </Link>

      {/* Favorite — sits outside the link so it never navigates */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={(e) => {
          e.preventDefault();
          handleFavorite();
        }}
        className="group/fav absolute top-1 z-20 h-11 w-11 rounded-full end-1 hover:bg-transparent md:top-2 md:end-2"
        aria-label="Toggle favorite"
        aria-pressed={favorited}
      >
        <span className="grid h-9 w-9 place-items-center rounded-full border border-border bg-card/90 shadow-sm transition-colors group-hover/fav:border-border-strong">
          <Heart
            className={cn(
              "h-4 w-4 transition-colors",
              favorited
                ? "fill-destructive text-destructive"
                : "text-muted-foreground"
            )}
          />
        </span>
      </Button>

      {/* Content */}
      <div className="flex flex-1 flex-col gap-2 p-3 md:gap-3 md:p-5">
        {item.category && (
          <Badge variant="outline" className="hidden w-fit text-caption font-medium text-muted-foreground md:inline-flex">
            {categoryName}
          </Badge>
        )}

        <div className="flex-1 space-y-1.5">
          <Link href={productPath(item)}>
            <h3 className="line-clamp-2 text-small font-medium leading-snug text-foreground transition-colors group-hover:text-primary">
              {itemName}
            </h3>
          </Link>
          {itemDescription && (
            <div className="hidden md:block">
              <p className="line-clamp-2 text-small leading-relaxed text-muted-foreground">
                {truncate(itemDescription, 80)}
              </p>
            </div>
          )}
        </div>

        {/* Price + Add */}
        <div className="flex flex-col gap-2 border-t border-border pt-3 md:gap-3 md:pt-4">
          <div className="flex flex-col">
            {/* No supplier listing => no price to show at all */}
            {unpriced ? (
              <span className="text-small font-semibold text-muted-foreground">
                {locale === 'ar' ? 'غير متاح حاليًا' : 'Currently unavailable'}
              </span>
            ) : (
              <>
                <span className="text-caption font-medium text-muted-foreground">
                  {locale === 'ar' ? 'السعر' : 'Price'}
                </span>
                <span className="whitespace-nowrap text-h3 font-bold text-foreground">
                  {formatCurrency(price, locale)}
                </span>
              </>
            )}
          </div>

          {!unpriced && (
            <Button
              variant="default"
              size="lg"
              onClick={handleAddToCart}
              disabled={!stockAvailable}
              className="w-full"
              aria-label={t.items.addToCart}
            >
              <ShoppingCart />
              <span>{locale === 'ar' ? 'أضف' : 'Add'}</span>
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
