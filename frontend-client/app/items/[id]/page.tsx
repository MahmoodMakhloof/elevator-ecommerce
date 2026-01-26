"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Item } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import { toast } from "react-hot-toast";
import { Heart, ArrowLeft, ShoppingCart } from "lucide-react";
import { ProductCard } from "@/components/product/ProductCard";

export default function ItemDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);
  const [relatedItems, setRelatedItems] = useState<Item[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();

  useEffect(() => {
    const loadItem = async () => {
      setLoading(true);
      try {
        const data = await apiClient.getItem(params.id);
        setItem(data);
        
        // Load related items from same category
        if (data.categoryId) {
          setLoadingRelated(true);
          try {
            const items = await apiClient.getItems({ categoryId: data.categoryId, limit: 8 });
            // Filter out current item
            setRelatedItems(items.filter((i: Item) => i.id !== data.id).slice(0, 6));
          } catch {
            // Silently fail for related items
          } finally {
            setLoadingRelated(false);
          }
        }
      } catch {
        toast.error(locale === 'ar' ? 'المنتج غير موجود' : 'Item not found');
        router.push("/items");
      } finally {
        setLoading(false);
      }
    };
    loadItem();
  }, [params.id, router, locale]);

  const handleAddToCart = () => {
    if (!item) return;
    const price = item.finalPrice || 0;
    addItem(item, 1, undefined, price);
    toast.success(t.items.addedToCart);
  };

  const handleFavorite = async () => {
    if (!item) return;
    const added = await toggleFavorite(item.id);
    toast.success(added ? (locale === 'ar' ? 'تمت الإضافة للمفضلة' : 'Added to favorites') : (locale === 'ar' ? 'تمت الإزالة من المفضلة' : 'Removed from favorites'));
  };

  if (loading || !item) {
    return (
      // UPDATED: Added container, centering, and padding classes here
      <div className="container mx-auto px-4 py-8 md:px-6 grid gap-8 md:grid-cols-2">
        <Skeleton className="h-[420px] rounded-3xl" />
        <Skeleton className="h-[420px] rounded-3xl" />
      </div>
    );
  }

  const images: string[] =
    Array.isArray(item.images) && item.images.length
      ? (item.images as string[])
      : ["/placeholder-product.svg"];

  // Get localized item details
  const itemName = locale === 'ar' ? (item.nameAr || item.name) : item.name;
  const itemDescription = locale === 'ar' ? (item.descriptionAr || item.description) : item.description;
  const categoryName = locale === 'ar' ? (item.category?.nameAr || item.category?.name) : item.category?.name;

  return (
    // UPDATED: Added container, centering, and padding classes here
    <div className="container mx-auto px-4 py-8 md:px-6 space-y-8">
      <Button variant="ghost" className="gap-2" asChild>
        <Link href="/items">
          <ArrowLeft className="h-4 w-4" />
          {locale === 'ar' ? 'العودة للمنتجات' : 'Back to items'}
        </Link>
      </Button>

      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-4">
          <div className="relative h-[420px] w-full overflow-hidden rounded-3xl border border-border bg-white">
            <Image
              src={images[activeImage]}
              alt={itemName}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
            />
            <button
              className="absolute right-6 top-6 rounded-full bg-white/90 p-2 text-primary shadow"
              onClick={handleFavorite}
              aria-label="Toggle favorite"
            >
              <Heart
                className={`h-5 w-5 ${
                  isFavorite(item.id) ? "fill-red-500 text-red-500" : ""
                }`}
              />
            </button>
            {item.brand && (
              <Badge className="absolute left-6 top-6 bg-white/95 text-foreground shadow-md hover:bg-white">
                {item.brand}
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {images.map((img, index) => (
              <button
                key={img + index}
                className={`relative h-20 overflow-hidden rounded-xl border ${
                  index === activeImage ? "border-primary" : "border-border"
                }`}
                onClick={() => setActiveImage(index)}
              >
                <Image
                  src={img}
                  alt={`${itemName} ${index + 1}`}
                  fill
                  sizes="(max-width: 768px) 25vw, 80px"
                  className="object-cover"
                />
              </button>
            ))}
          </div>
        </div>

        <Card className="border border-border/70">
          <CardContent className="space-y-5 p-6">
            <div>
              <h1 className="text-3xl font-bold">{itemName}</h1>
              <p className="text-sm text-muted-foreground">
                {categoryName}
              </p>
            </div>

            <p className="text-4xl font-semibold text-primary">
              {formatCurrency(item.finalPrice || 0)}
            </p>

            <p className="text-sm text-muted-foreground whitespace-pre-line">
              {itemDescription}
            </p>

            <div className="grid gap-3 rounded-2xl border border-border/70 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span>{t.items.category}</span>
                <span className="font-medium">{categoryName}</span>
              </div>
              {item.brand && (
                <div className="flex items-center justify-between">
                  <span>{locale === 'ar' ? 'العلامة التجارية' : 'Brand'}</span>
                  <span className="font-medium">{item.brand}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span>{t.items.availability}</span>
                <span className={`font-medium ${item.stockAvailability?.isAvailable ? 'text-green-600' : 'text-red-600'}`}>
                  {item.stockAvailability?.isAvailable ? t.items.inStock : t.items.outOfStock}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                size="lg"
                className="flex-1 gap-2"
                onClick={handleAddToCart}
                disabled={!item.stockAvailability?.isAvailable}
              >
                <ShoppingCart className="h-5 w-5" />
                {t.items.addToCart}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Related Products Section */}
      {(loadingRelated || relatedItems.length > 0) && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">
            {locale === 'ar' ? 'منتجات ذات صلة' : 'Related Products'}
          </h2>
          
          {loadingRelated ? (
            <div className="flex gap-4 overflow-x-auto pb-4">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-[320px] w-[240px] flex-shrink-0 rounded-2xl" />
              ))}
            </div>
          ) : (
            <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
              {relatedItems.map((relatedItem) => (
                <div key={relatedItem.id} className="w-[240px] flex-shrink-0">
                  <ProductCard item={relatedItem} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}