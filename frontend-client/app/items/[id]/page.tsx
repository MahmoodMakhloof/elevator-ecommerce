"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Item } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useAuthStore } from "@/lib/store/auth.store";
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
  PackageCheck,
  ChevronRight,
  Star,
  RotateCcw,
  BadgeCheck,
  MessageSquare,
  MessageSquareText,
  Tag,
} from "lucide-react";
import { ProductCard } from "@/components/product/ProductCard";
import { MontraGuarantee } from "@/components/shared/MontraGuarantee";

export default function ItemDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [relatedItems, setRelatedItems] = useState<Item[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();
  const { user } = useAuthStore();

  useEffect(() => {
    setMounted(true);
  }, []);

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
            // getItems resolves to { items, total, page, limit } — calling
            // .filter on the envelope threw, and the silent catch below meant
            // related products were always empty with no visible symptom.
            const res = await apiClient.getItems({ categoryId: data.categoryId, limit: 8 });
            const related: Item[] = res.items ?? [];
            setRelatedItems(related.filter((i) => i.id !== data.id).slice(0, 6));
          } catch {
            // Silently fail for related items
          } finally {
            setLoadingRelated(false);
          }
        }
      } catch (err) {
        // Only a real 404 means the product is gone. Reporting every failure as
        // "not found" hid a 400 from the pricing engine behind a wrong message.
        const status = (err as { response?: { status?: number } })?.response?.status;
        const missing = status === 404;
        toast.error(
          missing
            ? locale === 'ar' ? 'المنتج غير موجود' : 'Item not found'
            : locale === 'ar' ? 'تعذر تحميل المنتج، حاول مرة أخرى' : 'Could not load this product, please try again',
        );
        if (missing) router.push("/items");
      } finally {
        setLoading(false);
      }
    };
    loadItem();
  }, [params.id, router, locale]);

  const handleAddToCart = () => {
    if (!item || isUnpriced(item)) return; // quote-only items are never addable to cart
    const price = item.finalPrice || 0;
    addItem(item, quantity, undefined, price);
    toast.success(t.items.addedToCart);
  };

  const handleRequestQuote = () => {
    if (!item) return;
    const name = locale === "ar" ? item.nameAr || item.name : item.name;
    const target = `/support/new?${new URLSearchParams({
      itemId: item.id,
      itemName: name,
    }).toString()}`;
    // Support tickets require auth; anonymous SEO visitors get sent to log in
    // first and land back here with the item context preserved.
    if (user) {
      router.push(target);
    } else {
      router.push(`/login?redirect=${encodeURIComponent(target)}`);
    }
  };

  const handleFavorite = async () => {
    if (!item) return;
    const added = await toggleFavorite(item.id);
    toast.success(added ? (locale === 'ar' ? 'تمت الإضافة للمفضلة' : 'Added to favorites') : (locale === 'ar' ? 'تمت الإزالة من المفضلة' : 'Removed from favorites'));
  };

  if (loading || !item) {
    return (
      <div className="container mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <Skeleton className="mb-8 h-9 w-32" />
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
          <div className="space-y-3">
            <Skeleton className="aspect-square w-full rounded-xl" />
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="aspect-square rounded-lg" />
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-10 w-40" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        </div>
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

  const inStock = item.stockAvailability?.isAvailable || false;
  const totalStock = item.stockAvailability?.totalStock || 0;
  const leadTime = item.stockAvailability?.lowestLeadTime;
  const unpriced = isUnpriced(item);
  const favorited = mounted && isFavorite(item.id);
  const specEntries =
    item.specifications && typeof item.specifications === "object"
      ? Object.entries(item.specifications).filter(([, v]) => v != null && v !== "")
      : [];

  const trustSignals = [
    {
      icon: ShieldCheck,
      title: locale === "ar" ? "موردون معتمدون" : "Verified suppliers",
      sub: locale === "ar" ? "تم فحصهم مسبقاً" : "Pre-vetted partners",
    },
    {
      icon: Truck,
      title: locale === "ar" ? "تسليم سريع" : "Fast fulfilment",
      sub:
        typeof leadTime === "number" && leadTime > 0
          ? locale === "ar"
            ? `خلال ${leadTime} يوم`
            : `In ${leadTime} days`
          : locale === "ar"
          ? "جدولة مرنة"
          : "Flexible scheduling",
    },
    {
      icon: PackageCheck,
      title: locale === "ar" ? "توثيق كامل" : "Full documentation",
      sub: locale === "ar" ? "شهادات وضمان" : "Specs & warranty",
    },
  ];

  // Shipping & return signals (presentation; uses available stock/lead-time data only)
  const serviceSignals = [
    {
      icon: Truck,
      title: locale === "ar" ? "الشحن" : "Shipping",
      sub:
        typeof leadTime === "number" && leadTime > 0
          ? locale === "ar"
            ? `يُشحن خلال ${leadTime} يوم عمل`
            : `Ships in ${leadTime} business days`
          : locale === "ar"
          ? "شحن لكل أنحاء مصر"
          : "Nationwide delivery",
    },
    {
      icon: RotateCcw,
      title: locale === "ar" ? "الإرجاع" : "Returns",
      sub: locale === "ar" ? "إرجاع سهل للقطع المؤهلة" : "Easy returns on eligible parts",
    },
    {
      icon: ShieldCheck,
      title: locale === "ar" ? "الضمان" : "Warranty",
      sub: locale === "ar" ? "مدعوم بضمان المورد" : "Backed by supplier warranty",
    },
  ];

  return (
    <div className="container mx-auto px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:pb-10">
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Link href="/items" className="transition-colors hover:text-foreground">
          {t.items.title}
        </Link>
        {categoryName && (
          <>
            <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
            <span className="hidden sm:inline">{categoryName}</span>
          </>
        )}
        <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
        <span className="line-clamp-1 font-medium text-foreground">{itemName}</span>
      </nav>

      <Button variant="ghost" size="sm" className="mb-6 gap-2" asChild>
        <Link href="/items">
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          {locale === 'ar' ? 'العودة للمنتجات' : 'Back to items'}
        </Link>
      </Button>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        {/* Gallery */}
        <div className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-border bg-surface">
            <Image
              src={images[activeImage]}
              alt={itemName}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
              priority
            />
            <button
              className="absolute top-4 grid h-10 w-10 place-items-center rounded-full border border-border bg-card/90 shadow-sm backdrop-blur-md transition-all hover:scale-105 hover:border-border-strong end-4"
              onClick={handleFavorite}
              aria-label="Toggle favorite"
            >
              <Heart
                className={cn(
                  "h-5 w-5 transition-colors",
                  favorited ? "fill-destructive text-destructive" : "text-muted-foreground"
                )}
              />
            </button>
            {item.brand && (
              <Badge
                variant="secondary"
                className="absolute top-4 bg-card/90 shadow-xs backdrop-blur-md start-4"
              >
                {item.brand}
              </Badge>
            )}
          </div>

          {images.length > 1 && (
            <div className="grid grid-cols-4 gap-2">
              {images.map((img, index) => (
                <button
                  key={img + index}
                  className={cn(
                    "relative aspect-square overflow-hidden rounded-lg border transition-all",
                    index === activeImage
                      ? "border-electric ring-2 ring-electric/30"
                      : "border-border hover:border-border-strong"
                  )}
                  onClick={() => setActiveImage(index)}
                  aria-label={`${itemName} ${index + 1}`}
                >
                  <Image
                    src={img}
                    alt={`${itemName} ${index + 1}`}
                    fill
                    sizes="(max-width: 768px) 25vw, 120px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {categoryName && <Badge variant="outline">{categoryName}</Badge>}
              <Badge variant={inStock ? "success" : "destructive"} className="[&_svg]:size-3">
                {inStock ? <PackageCheck /> : null}
                {inStock ? t.items.inStock : t.items.outOfStock}
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{itemName}</h1>
          </div>

          {/* Price */}
          {unpriced ? (
            <div className="rounded-xl border border-border bg-surface p-5">
              <div className="flex items-center gap-2">
                <Tag className="h-6 w-6 shrink-0 text-electric" />
                <span className="text-2xl font-bold tracking-tight text-electric md:text-3xl">
                  {locale === "ar" ? "السعر عند الطلب" : "Price on request"}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {locale === "ar"
                  ? "لم يقم أي مورد بإدراج سعر لهذا المنتج بعد. اطلب عرض سعر وسيتواصل معك فريقنا في أقرب وقت."
                  : "No supplier has listed a price for this item yet. Request a quote and our team will get back to you shortly."}
              </p>

              <div className="mt-5">
                <Button
                  variant="electric"
                  size="xl"
                  className="w-full gap-2"
                  onClick={handleRequestQuote}
                >
                  <MessageSquareText className="h-5 w-5" />
                  {locale === "ar" ? "اطلب عرض سعر" : "Request a quote"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-surface p-5">
              <div className="flex items-end gap-3">
                <span className="text-3xl font-bold tracking-tight text-electric md:text-4xl">
                  {formatCurrency(item.finalPrice || 0)}
                </span>
                {inStock && totalStock > 0 && (
                  <span className="pb-1 text-sm text-muted-foreground">
                    {totalStock} {locale === "ar" ? "متوفر" : "available"}
                  </span>
                )}
              </div>
              {locale === "ar" ? (
                <p className="mt-1 text-xs text-muted-foreground">شامل ضريبة القيمة المضافة</p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">VAT included</p>
              )}

              {/* Fair-pricing cue — pillar 1: one fair price for everyone */}
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-success">
                <Tag className="h-3.5 w-3.5 shrink-0" />
                {locale === "ar"
                  ? "سعر واحد عادل للجميع — من غير مفاجآت"
                  : "One fair price for everyone — no surprises"}
              </p>

              {/* Quantity + Add to cart (desktop) */}
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="inline-flex h-12 items-center rounded-lg border border-border bg-card">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    className="grid h-full w-11 place-items-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
                    aria-label={locale === "ar" ? "إنقاص" : "Decrease"}
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    className="grid h-full w-11 place-items-center text-muted-foreground transition-colors hover:text-foreground"
                    aria-label={locale === "ar" ? "زيادة" : "Increase"}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <Button
                  variant="electric"
                  size="xl"
                  className="flex-1 gap-2"
                  onClick={handleAddToCart}
                  disabled={!inStock}
                >
                  <ShoppingCart className="h-5 w-5" />
                  {t.items.addToCart}
                </Button>
              </div>
            </div>
          )}

          {/* Montra Guarantee — buyer protection strip */}
          <MontraGuarantee variant="compact" />

          {/* Trust signals */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {trustSignals.map((signal) => {
              const Icon = signal.icon;
              return (
                <div
                  key={signal.title}
                  className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-tight text-foreground">
                      {signal.title}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">{signal.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Supplier info */}
          <Card className="flex items-center gap-4 p-5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink text-ink-foreground">
              <BadgeCheck className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold tracking-tight text-foreground">
                  {locale === "ar" ? "مورد معتمد من Montra" : "Montra verified supplier"}
                </p>
                <Badge variant="success" className="text-[10px]">
                  {locale === "ar" ? "موثّق" : "Verified"}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {locale === "ar"
                  ? "تم توريد هذه القطعة من شريك تم فحصه للجودة والموثوقية."
                  : "Sourced from a partner pre-vetted for quality and reliability."}
              </p>
            </div>
          </Card>

          {/* Service signals: shipping / returns / warranty */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {serviceSignals.map((signal) => {
              const Icon = signal.icon;
              return (
                <div
                  key={signal.title}
                  className="rounded-lg border border-border bg-surface p-3"
                >
                  <Icon className="mb-2 h-4 w-4 text-electric" />
                  <p className="text-xs font-semibold leading-tight text-foreground">
                    {signal.title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                    {signal.sub}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tabs: description / specs / reviews */}
      <section className="mt-12">
        <Tabs defaultValue="description">
          <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
            <TabsTrigger value="description">{t.items.description}</TabsTrigger>
            <TabsTrigger value="specs">{t.items.specifications}</TabsTrigger>
            <TabsTrigger value="reviews">{t.items.reviews}</TabsTrigger>
          </TabsList>

          {/* Description */}
          <TabsContent value="description">
            {itemDescription ? (
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {itemDescription}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {locale === "ar"
                  ? "لا يتوفر وصف لهذا المنتج."
                  : "No description available for this product."}
              </p>
            )}
          </TabsContent>

          {/* Specifications */}
          <TabsContent value="specs" className="p-0">
            <dl className="divide-y divide-border text-sm">
              <div className="flex items-center justify-between gap-4 px-6 py-3">
                <dt className="text-muted-foreground">{t.items.category}</dt>
                <dd className="font-medium text-foreground">{categoryName}</dd>
              </div>
              {item.brand && (
                <div className="flex items-center justify-between gap-4 px-6 py-3">
                  <dt className="text-muted-foreground">
                    {locale === 'ar' ? 'العلامة التجارية' : 'Brand'}
                  </dt>
                  <dd className="font-medium text-foreground">{item.brand}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-4 px-6 py-3">
                <dt className="text-muted-foreground">{t.items.availability}</dt>
                <dd className={cn("font-medium", inStock ? "text-success" : "text-destructive")}>
                  {inStock ? t.items.inStock : t.items.outOfStock}
                </dd>
              </div>
              {specEntries.map(([key, value]) => (
                <div key={key} className="flex items-center justify-between gap-4 px-6 py-3">
                  <dt className="capitalize text-muted-foreground">{key}</dt>
                  <dd className="font-medium text-foreground">{String(value)}</dd>
                </div>
              ))}
            </dl>
          </TabsContent>

          {/* Reviews */}
          <TabsContent value="reviews">
            <EmptyState
              className="border-none bg-transparent py-8"
              icon={<MessageSquare />}
              title={locale === "ar" ? "لا توجد تقييمات بعد" : "No reviews yet"}
              description={
                locale === "ar"
                  ? "كن أول من يشارك رأيه حول هذا المنتج."
                  : "Be the first to share your experience with this product."
              }
              action={
                <div className="flex items-center gap-1 text-muted-foreground">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-4 w-4" />
                  ))}
                </div>
              }
            />
          </TabsContent>
        </Tabs>
      </section>

      {/* Related Products */}
      {(loadingRelated || relatedItems.length > 0) && (
        <section className="mt-16 border-t border-border pt-12">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 className="text-xl font-semibold tracking-tight md:text-2xl">
              {t.items.relatedItems}
            </h2>
            {item.category?.id && (
              <Button variant="ghost" size="sm" asChild className="gap-1.5">
                <Link href={`/items?category=${item.category.id}`}>
                  {t.common.viewAll}
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            )}
          </div>

          {loadingRelated ? (
            <div className="flex gap-5 overflow-x-auto pb-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-80 w-[260px] flex-shrink-0 rounded-xl" />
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

      {/* Sticky mobile add-to-cart bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 p-3 shadow-lg backdrop-blur-md lg:hidden">
        <div className="container mx-auto flex items-center gap-3 px-1">
          {unpriced ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-muted-foreground">
                  {locale === "ar" ? "السعر" : "Price"}
                </p>
                <p className="truncate text-sm font-bold tracking-tight text-electric">
                  {locale === "ar" ? "السعر عند الطلب" : "Price on request"}
                </p>
              </div>
              <Button
                variant="electric"
                size="lg"
                className="flex-1 gap-2"
                onClick={handleRequestQuote}
              >
                <MessageSquareText className="h-5 w-5" />
                <span className="truncate">
                  {locale === "ar" ? "اطلب عرض سعر" : "Request a quote"}
                </span>
              </Button>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">
                  {locale === "ar" ? "السعر" : "Price"}
                </p>
                <p className="text-lg font-bold tracking-tight text-electric">
                  {formatCurrency((item.finalPrice || 0) * quantity)}
                </p>
              </div>
              <div className="inline-flex h-11 shrink-0 items-center rounded-lg border border-border bg-surface">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  className="grid h-full w-9 place-items-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
                  aria-label={locale === "ar" ? "إنقاص" : "Decrease"}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-7 text-center text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="grid h-full w-9 place-items-center text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={locale === "ar" ? "زيادة" : "Increase"}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <Button
                variant="electric"
                size="lg"
                className="flex-1 gap-2"
                onClick={handleAddToCart}
                disabled={!inStock}
              >
                <ShoppingCart className="h-5 w-5" />
                <span className="truncate">{t.items.addToCart}</span>
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
