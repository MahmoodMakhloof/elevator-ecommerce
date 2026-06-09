"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import type { Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductGrid } from "@/components/product/ProductGrid";
import { PageContainer } from "@/components/layout/PageContainer";
import { useI18n } from "@/lib/i18n";
import { Heart, Lock } from "lucide-react";

export default function FavoritesPage() {
  const { t, locale } = useI18n();
  const { user } = useAuthStore();
  const { favoriteIds, setFavorites } = useFavoritesStore();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const loadFavorites = async () => {
      setLoading(true);
      try {
        const data = await apiClient.getFavorites();
        const ids = data.map((fav: any) => fav.itemId || fav.item?.id);
        setFavorites(ids);
        const resolvedItems = data.map((fav: any) => fav.item).filter(Boolean);
        setItems(resolvedItems);
      } finally {
        setLoading(false);
      }
    };
    loadFavorites();
  }, [user, setFavorites]);

  // Locked / unauthenticated state
  if (!user) {
    return (
      <PageContainer>
        <div className="mx-auto flex max-w-lg flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center shadow-sm">
          <div className="mb-5 flex size-16 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <Lock className="size-7" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight">
            {locale === "ar" ? "المفضلة مقفلة" : "Favorites is locked"}
          </h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {locale === "ar"
              ? "سجّل الدخول لحفظ المنتجات وإعادة طلبها بسرعة."
              : "Sign in to save items and re-order them quickly."}
          </p>
          <Button asChild className="mt-6">
            <Link href="/login?redirect=/favorites">{t.nav.login}</Link>
          </Button>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="space-y-2">
        {/* Header */}
        <div className="max-w-2xl">
          <Badge variant="outline" className="mb-3">
            {locale === "ar" ? "حسابي" : "My account"}
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {locale === "ar" ? "العناصر المحفوظة" : "Saved items"}
          </h1>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            {loading
              ? locale === "ar"
                ? "جاري تحميل مفضلتك..."
                : "Loading your favorites..."
              : locale === "ar"
                ? `${favoriteIds.length} منتج محفوظ لإعادة الطلب السريع.`
                : `${favoriteIds.length} item${favoriteIds.length === 1 ? "" : "s"} saved for quick re-ordering.`}
          </p>
        </div>

        {/* Content states */}
        {loading ? (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <Skeleton key={idx} className="h-[420px] rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center shadow-sm">
            <div className="mb-5 flex size-16 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <Heart className="size-7" />
            </div>
            <h2 className="text-lg font-semibold tracking-tight">
              {locale === "ar" ? "لا توجد مفضلة بعد" : "No favorites yet"}
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {locale === "ar"
                ? "تصفّح المنتجات واحفظ ما يهمّك للوصول إليه بسرعة لاحقاً."
                : "Browse our catalog and save the parts that matter for quick access later."}
            </p>
            <Button asChild className="mt-6">
              <Link href="/items">{t.nav.items}</Link>
            </Button>
          </div>
        ) : (
          <ProductGrid items={items} />
        )}
      </div>
    </PageContainer>
  );
}
