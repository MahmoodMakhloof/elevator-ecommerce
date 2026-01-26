"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Heart, ShoppingCart, Package } from "lucide-react";
import { Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  const totalStock = item.stockAvailability?.totalStock || 0;
  
  // Get localized item name and description
  const itemName = locale === 'ar' ? (item.nameAr || item.name) : item.name;
  const itemDescription = locale === 'ar' ? (item.descriptionAr || item.description) : item.description;
  const categoryName = locale === 'ar' ? (item.category.nameAr || item.category.name) : item.category.name;

  return (
    <Card className="group relative flex h-full flex-col overflow-hidden border-0 bg-white dark:bg-slate-900 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 rounded-2xl">
      {/* Image Section */}
      <Link href={`/items/${item.id}`} className="relative block">
        <div className="relative h-64 w-full overflow-hidden bg-gradient-to-br from-slate-100 to-slate-50 dark:from-slate-800 dark:to-slate-900">
          <Image
            src={image}
            alt={itemName}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="object-cover transition-transform duration-500 group-hover:scale-110"
          />
          
          {/* Gradient Overlay on Hover */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-black/0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          
          {/* Favorite Button - Top Right/Left */}
          <button
            onClick={handleFavorite}
            className="absolute top-3 ltr:right-3 rtl:left-3 z-20 rounded-full bg-white/95 dark:bg-slate-900/95 p-2.5 shadow-lg hover:scale-110 transition-transform duration-200 backdrop-blur-sm"
            aria-label="Toggle favorite"
          >
            <Heart
              className={`h-4 w-4 transition-colors ${
                mounted && isFavorite(item.id) 
                  ? "fill-red-500 text-red-500" 
                  : "text-slate-600 dark:text-slate-400 hover:text-red-500"
              }`}
            />
          </button>
          
          {/* Brand Badge - Top Left/Right (opposite side of favorite) */}
          {item.brand && (
            <div className="absolute top-3 ltr:left-3 rtl:right-3 z-10">
              <Badge className="bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-white border-0 shadow-md text-xs px-2.5 py-1 backdrop-blur-sm">
                {item.brand}
              </Badge>
            </div>
          )}
          
          {/* Stock Status Badge */}
          <div className="absolute bottom-3 ltr:left-3 rtl:right-3 z-10">
            <Badge className={`${
              stockAvailable 
                ? 'bg-green-500/90 text-white' 
                : 'bg-red-500/90 text-white'
            } border-0 shadow-md text-xs px-2.5 py-1 backdrop-blur-sm flex items-center gap-1`}>
              <Package className="w-3 h-3" />
              {stockAvailable
                ? `${totalStock} ${locale === 'ar' ? 'متوفر' : 'In Stock'}`
                : locale === 'ar' ? 'غير متوفر' : 'Out of Stock'}
            </Badge>
          </div>
        </div>
      </Link>

      {/* Content Section */}
      <div className="flex flex-1 flex-col p-5 space-y-3">
        {/* Category */}
        {item.category && (
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs px-2 py-0.5 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400">
              {categoryName}
            </Badge>
          </div>
        )}

        {/* Title & Description */}
        <div className="flex-1 space-y-1.5">
          <Link href={`/items/${item.id}`}>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white line-clamp-2 group-hover:text-primary transition-colors leading-tight">
              {itemName}
            </h3>
          </Link>
          <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
            {truncate(itemDescription || "", 80)}
          </p>
        </div>

        {/* Price & Action Section */}
        <div className="flex items-end justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-col">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium mb-0.5">
              {locale === 'ar' ? 'السعر' : 'Price'}
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold text-primary">
                {formatCurrency(price)}
              </span>
            </div>
          </div>
          
          <Button
            size="lg"
            onClick={handleAddToCart}
            disabled={!stockAvailable}
            className={`h-11 px-5 rounded-xl shadow-md hover:shadow-lg transition-all ${
              stockAvailable 
                ? 'bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600' 
                : 'opacity-50 cursor-not-allowed'
            }`}
            aria-label={t.items.addToCart}
          >
            <ShoppingCart className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
            {locale === 'ar' ? 'أضف' : 'Add'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
