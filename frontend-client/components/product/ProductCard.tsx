"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Heart, ShoppingCart } from "lucide-react";
import { Product } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { formatCurrency, truncate } from "@/lib/utils";
import { toast } from "react-hot-toast";
import Link from "next/link";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();

  // Avoid hydration mismatch by deferring favorites state until after mount
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const handleAddToCart = () => {
    const res = addItem(product, 1);
    if (res === true) {
      toast.success("Added to cart");
    } else if (typeof res === "string") {
      toast.error(res);
    }
  };

  const handleFavorite = async () => {
    try {
      const added = await toggleFavorite(product.id);
      toast.success(added ? "Added to favorites" : "Removed from favorites");
    } catch (error) {
      toast.error("Failed to update favorites");
    }
  };

  const image = product.images?.[0]?.url || "/placeholder-product.svg";

  return (
    <Card className="flex h-full flex-col border border-border/70 shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
      <div className="relative h-56 w-full overflow-hidden rounded-2xl p-4">
        <Image
          src={image}
          alt={product.name}
          fill
          className="rounded-2xl object-cover"
        />
        <button
          onClick={handleFavorite}
          className="absolute right-4 top-4 rounded-full bg-white/80 p-2 text-primary shadow"
          aria-label="Toggle favorite"
        >
          <Heart
            className={`h-4 w-4 ${
              mounted && isFavorite(product.id) ? "fill-red-500 text-red-500" : ""
            }`}
          />
        </button>
        {product.isFeatured && (
          <Badge className="absolute left-4 top-4 bg-white/80 text-primary">
            Featured
          </Badge>
        )}
      </div>
      <CardContent className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <Link href={`/products/${product.id}`} className="text-lg font-semibold">
            {product.name}
          </Link>
          <p className="text-sm text-muted-foreground">
            {truncate(product.description || "", 80)}
          </p>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-2xl font-bold text-primary">
              {formatCurrency(product.price)}
            </p>
            {product.trader?.companyName && (
              <p className="text-xs text-muted-foreground">
                {product.trader.companyName}
              </p>
            )}
          </div>
          <Button size="icon" onClick={handleAddToCart} aria-label="Add to cart">
            <ShoppingCart className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

