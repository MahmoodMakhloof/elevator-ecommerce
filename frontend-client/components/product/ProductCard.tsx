"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Heart, ShoppingCart } from "lucide-react";
import { Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, truncate } from "@/lib/utils";
import { toast } from "react-hot-toast";
import Link from "next/link";

interface ProductCardProps {
  item: Item;
}

export function ProductCard({ item }: ProductCardProps) {
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();
  const { t, locale } = useI18n();

  // Avoid hydration mismatch by deferring favorites state until after mount
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const handleAddToCart = () => {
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
    (Array.isArray(item.images) && item.images.length > 0
      ? item.images[0]
      : null) || "/placeholder-product.svg";
  const price = item.finalPrice || 0;
  const stockAvailable = item.stockAvailability?.isAvailable || false;
  
  // Get localized item name and description
  const itemName = locale === 'ar' ? (item.nameAr || item.name) : item.name;
  const itemDescription = locale === 'ar' ? (item.descriptionAr || item.description) : item.description;
  const categoryName = locale === 'ar' ? (item.category.nameAr || item.category.name) : item.category.name;

  return (
    <Card className="flex h-full flex-col border border-border/70 shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
      <div className="relative h-56 w-full overflow-hidden rounded-2xl p-4">
        <Image
          src={image}
          alt={itemName}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="rounded-2xl object-cover"
        />
        <button
          onClick={handleFavorite}
          className="absolute right-4 top-4 rounded-full bg-white/80 p-2 text-primary shadow"
          aria-label="Toggle favorite"
        >
          <Heart
            className={`h-4 w-4 ${
              mounted && isFavorite(item.id) ? "fill-red-500 text-red-500" : ""
            }`}
          />
        </button>
        {item.brand && (
          <Badge className="absolute left-4 top-4 bg-white/80 text-primary">
            {item.brand}
          </Badge>
        )}
      </div>
      <CardContent className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <Link href={`/items/${item.id}`} className="text-lg font-semibold">
            {itemName}
          </Link>
          <p className="text-sm text-muted-foreground">
            {truncate(itemDescription || "", 80)}
          </p>
          {item.category && (
            <p className="text-xs text-muted-foreground mt-1">
              {categoryName}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-2xl font-bold text-primary">
              {formatCurrency(price)}
            </p>
            <p className="text-xs text-muted-foreground">
              {stockAvailable
                ? `${t.items.inStock} (${item.stockAvailability?.totalStock || 0} ${locale === 'ar' ? 'وحدة' : 'units'})`
                : t.items.outOfStock}
            </p>
          </div>
          <Button
            size="icon"
            onClick={handleAddToCart}
            aria-label={t.items.addToCart}
            disabled={!stockAvailable}
          >
            <ShoppingCart className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
