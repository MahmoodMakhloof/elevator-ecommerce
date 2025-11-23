"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Product } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useCartStore } from "@/lib/store/cart.store";
import { useFavoritesStore } from "@/lib/store/favorites.store";
import { formatCurrency } from "@/lib/utils";
import { toast } from "react-hot-toast";
import { Heart, ArrowLeft, ShoppingCart } from "lucide-react";

export default function ProductDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);
  const { addItem } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavoritesStore();

  useEffect(() => {
    const loadProduct = async () => {
      setLoading(true);
      try {
        const data = await apiClient.getProduct(params.id);
        setProduct(data);
      } catch {
        toast.error("Product not found");
        router.push("/products");
      } finally {
        setLoading(false);
      }
    };
    loadProduct();
  }, [params.id, router]);

  const handleAddToCart = () => {
    if (!product) return;
    const result = addItem(product, 1);
    if (result === true) toast.success("Added to cart");
    else if (typeof result === "string") toast.error(result);
  };

  const handleFavorite = async () => {
    if (!product) return;
    const added = await toggleFavorite(product.id);
    toast.success(added ? "Added to favorites" : "Removed from favorites");
  };

  if (loading || !product) {
    return (
      <div className="grid gap-8 md:grid-cols-2">
        <Skeleton className="h-[420px] rounded-3xl" />
        <Skeleton className="h-[420px] rounded-3xl" />
      </div>
    );
  }

  const images = product.images?.length
    ? product.images
    : [
        {
          id: "placeholder",
          url: "/placeholder-product.svg",
          productId: product.id,
          order: 0
        }
      ];

  return (
    <div className="space-y-8">
      <Button variant="ghost" className="gap-2" asChild>
        <Link href="/products">
          <ArrowLeft className="h-4 w-4" />
          Back to products
        </Link>
      </Button>

      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-4">
          <div className="relative h-[420px] w-full overflow-hidden rounded-3xl border border-border bg-white">
            <Image
              src={images[activeImage].url}
              alt={product.name}
              fill
              className="object-contain p-6"
            />
            <button
              className="absolute right-6 top-6 rounded-full bg-white/90 p-2 text-primary shadow"
              onClick={handleFavorite}
              aria-label="Toggle favorite"
            >
              <Heart
                className={`h-5 w-5 ${
                  isFavorite(product.id) ? "fill-red-500 text-red-500" : ""
                }`}
              />
            </button>
            {product.isFeatured && (
              <Badge className="absolute left-6 top-6">Featured</Badge>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {images.map((img, index) => (
              <button
                key={img.id}
                className={`relative h-20 overflow-hidden rounded-xl border ${
                  index === activeImage ? "border-primary" : "border-border"
                }`}
                onClick={() => setActiveImage(index)}
              >
                <Image
                  src={img.url}
                  alt={`${product.name} ${index + 1}`}
                  fill
                  className="object-cover"
                />
              </button>
            ))}
          </div>
        </div>

        <Card className="border border-border/70">
          <CardContent className="space-y-5 p-6">
            <div>
              <h1 className="text-3xl font-bold">{product.name}</h1>
              <p className="text-sm text-muted-foreground">
                {product.trader?.companyName}
              </p>
            </div>

            <p className="text-4xl font-semibold text-primary">
              {formatCurrency(product.price)}
            </p>

            <p className="text-sm text-muted-foreground whitespace-pre-line">
              {product.description}
            </p>

            <div className="grid gap-3 rounded-2xl border border-border/70 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span>Category</span>
                <span className="font-medium">{product.category?.name}</span>
              </div>
              {product.brand && (
                <div className="flex items-center justify-between">
                  <span>Brand</span>
                  <span className="font-medium">{product.brand}</span>
                </div>
              )}
              {product.sku && (
                <div className="flex items-center justify-between">
                  <span>SKU</span>
                  <span className="font-medium">{product.sku}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              <Button size="lg" className="flex-1 gap-2" onClick={handleAddToCart}>
                <ShoppingCart className="h-5 w-5" />
                Add to cart
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link href={`/traders/${product.trader?.slug}`}>Visit supplier</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

