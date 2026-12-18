"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import type { Favorite, Item } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductGrid } from "@/components/product/ProductGrid";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { Heart, Lock } from "lucide-react";
import { arProducts } from "@/lib/i18n/plural";

export default function FavoritesPage() {
  const { t, locale } = useI18n();
  const isAr = locale === "ar";
  const { user } = useAuthStore();
  const { favoriteIds, setFavorites } = useFavoritesStore();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadFavorites = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = (await apiClient.getFavorites()) as Favorite[];
      const ids = data
        .map((fav) => fav.itemId || fav.item?.id)
        .filter((id): id is string => Boolean(id));
      setFavorites(ids);
      const resolvedItems = data
        .map((fav) => fav.item)
        .filter((item): item is Item => Boolean(item));
      setItems(resolvedItems);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [setFavorites]);

  useEffect(() => {
    if (!user) return;
    loadFavorites();
  }, [user, loadFavorites]);

  // Locked / unauthenticated state
  if (!user) {
    return (
      <PageContainer>
        <EmptyState
          className="mx-auto max-w-lg"
          icon={<Lock />}
          title={isAr ? "المفضلة مقفلة" : "Favorites is locked"}
          description={
            isAr
              ? "سجّل الدخول لحفظ المنتجات وإعادة طلبها بسرعة."
              : "Sign in to save items and re-order them quickly."
          }
          action={
            <Button variant="electric" asChild>
              <Link href="/login?redirect=/favorites">{t.nav.login}</Link>
            </Button>
          }
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="outline">
            <Heart className="size-3.5" />
            {isAr ? "حسابي" : "My account"}
          </Badge>
        }
        title={isAr ? "العناصر المحفوظة" : "Saved items"}
        description={
          loading
            ? isAr
              ? "جاري تحميل مفضلتك..."
              : "Loading your favorites..."
            : isAr
              ? `${arProducts(favoriteIds.length)} ${favoriteIds.length === 1 ? "محفوظ" : "محفوظة"} لإعادة الطلب السريع.`
              : `${favoriteIds.length} item${favoriteIds.length === 1 ? "" : "s"} saved for quick re-ordering.`
        }
      />

      {/* Content states */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-[420px] rounded-md" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title={isAr ? "تعذر تحميل المفضلة" : "We couldn't load your favorites"}
          description={
            isAr
              ? "حدث خطأ غير متوقع. حاول مرة أخرى."
              : "Something went wrong. Please try again."
          }
          onRetry={loadFavorites}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Heart />}
          title={isAr ? "لا توجد مفضلة بعد" : "No favorites yet"}
          description={
            isAr
              ? "تصفّح المنتجات واحفظ ما يهمّك للوصول إليه بسرعة لاحقاً."
              : "Browse our catalog and save the parts that matter for quick access later."
          }
          action={
            <Button variant="electric" asChild>
              <Link href="/items">{t.nav.items}</Link>
            </Button>
          }
        />
      ) : (
        <ProductGrid items={items} priorityCount={4} />
      )}
    </PageContainer>
  );
}
