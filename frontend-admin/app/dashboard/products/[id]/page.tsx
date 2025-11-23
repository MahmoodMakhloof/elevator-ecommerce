"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Product } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import Image from "next/image";

export default function ProductDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      loadProduct();
    }
  }, [id]);

  const loadProduct = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getProduct(id);
      setProduct(data);
    } catch (error) {
      console.error("Error loading product:", error);
      toast.error("Failed to load product details");
      router.push("/dashboard/products");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!product) return;
    try {
      await apiClient.updateProduct(product.id, { isActive: !product.isActive });
      toast.success(`Product ${!product.isActive ? "activated" : "deactivated"} successfully`);
      loadProduct();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to update product";
      toast.error(message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">Product not found</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/products">Back to Products</Link>
        </Button>
      </div>
    );
  }

  const mainImage = product.images?.[0]?.url || "/placeholder-product.jpg";
  const isBackendUrl = mainImage.startsWith("http") || mainImage.startsWith("/");

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/products">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {product.name}
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Product Details
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Product Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {mainImage && (
              <div className="relative h-64 w-full rounded-lg overflow-hidden border-2 border-primary/20 bg-muted">
                {isBackendUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={mainImage}
                    alt={product.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Image
                    src={mainImage}
                    alt={product.name}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                )}
              </div>
            )}
            <div>
              <p className="text-sm text-muted-foreground">Name</p>
              <p className="font-medium">{product.name}</p>
            </div>
            {product.description && (
              <div>
                <p className="text-sm text-muted-foreground">Description</p>
                <p className="font-medium">{product.description}</p>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Badge variant={product.isActive ? "default" : "secondary"}>
                {product.isActive ? "Active" : "Inactive"}
              </Badge>
              {product.isFeatured && (
                <Badge variant="outline" className="bg-yellow-50">
                  Featured
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">Price</p>
              <p className="font-medium text-2xl text-primary">
                {new Intl.NumberFormat("ar-EG", {
                  style: "currency",
                  currency: "EGP",
                }).format(product.price)}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Stock</p>
              <p className="font-medium">{product.stock}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Category</p>
              <p className="font-medium">{product.category?.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Trader</p>
              <p className="font-medium">{product.trader?.companyName}</p>
            </div>
            {product.sku && (
              <div>
                <p className="text-sm text-muted-foreground">SKU</p>
                <p className="font-medium">{product.sku}</p>
              </div>
            )}
            {product.brand && (
              <div>
                <p className="text-sm text-muted-foreground">Brand</p>
                <p className="font-medium">{product.brand}</p>
              </div>
            )}
            {product.model && (
              <div>
                <p className="text-sm text-muted-foreground">Model</p>
                <p className="font-medium">{product.model}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleToggleStatus}
            >
              {product.isActive ? (
                <>
                  <XCircle className="mr-2 h-4 w-4" />
                  Deactivate Product
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Activate Product
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

