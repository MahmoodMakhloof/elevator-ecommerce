"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import type { Item } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function FavoritesPage() {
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

  if (!user) {
    return (
      <Card className="mx-auto mt-16 max-w-lg text-center">
        <CardContent className="space-y-4 p-8">
          <h1 className="text-2xl font-semibold">Favorites is locked</h1>
          <p className="text-sm text-muted-foreground">
            Sign in to save items for later.
          </p>
          <Button asChild>
            <Link href="/login?redirect=/favorites">Sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Skeleton key={idx} className="h-72 rounded-3xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs uppercase tracking-[0.3em] text-primary">
          Favorites
        </p>
        <h1 className="text-3xl font-semibold">Saved items</h1>
        <p className="text-sm text-muted-foreground">
          {favoriteIds.length} items saved for quick re-ordering.
        </p>
      </div>
      {/* TODO: Create ItemGrid component to replace ProductGrid */}
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <Card key={item.id}>
            <CardContent className="p-4">
              <h3 className="font-semibold">{item.name}</h3>
              <p className="text-sm text-muted-foreground">
                {item.description}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
      {items.length === 0 && (
        <div className="rounded-3xl border border-dashed border-border/70 p-10 text-center text-muted-foreground">
          You have no favorites yet. Explore{" "}
          <Link href="/items" className="text-primary">
            items
          </Link>{" "}
          to get started.
        </div>
      )}
    </div>
  );
}
