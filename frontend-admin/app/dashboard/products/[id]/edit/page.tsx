"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiClient } from "@/lib/api/client";
import { ButtonLoading } from "@/components/ui/loading";
import { toast } from "react-hot-toast";
import { X, Loader2 } from "lucide-react";
import { ProductImage, Category } from "@/lib/types";
import { CategorySelect } from "@/components/ui/category-select";
import Image from "next/image";

type PreviewImage = { url: string; file?: File; existing?: boolean };

const productSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  nameAr: z.string().optional(),
  description: z.string().min(10, "Description must be at least 10 characters"),
  descriptionAr: z.string().optional(),
  price: z.number().min(0, "Price must be positive"),
  stock: z.number().min(0, "Stock must be positive"),
  sku: z.string().min(1, "SKU is required"),
  brand: z.string().optional(),
  model: z.string().optional(),
  categoryId: z.string().min(1, "Category is required"),
  isFeatured: z.boolean(),
});

type ProductFormData = z.infer<typeof productSchema>;

export default function EditProductPage() {
  const router = useRouter();
  const params = useParams() as { id: string };
  const id = params?.id;

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<PreviewImage[]>([]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: { isFeatured: false },
  });

  useEffect(() => {
    if (!id) return;
    loadCategories();
    loadProduct();
  }, [id]);

  const loadCategories = async () => {
    try {
      const data = await apiClient.getParentCategories();
      setCategories(data || []);
    } catch (error) {
      console.error("Error loading categories:", error);
    }
  };

  const loadProduct = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const product = await apiClient.getProduct(id);
      setValue("name", product.name);
      setValue("nameAr", product.nameAr || "");
      setValue("description", product.description || "");
      setValue("descriptionAr", product.descriptionAr || "");
      setValue("price", product.price);
      setValue("stock", product.stock);
      setValue("sku", product.sku || "");
      setValue("brand", product.brand || "");
      setValue("model", product.model || "");
      setValue("categoryId", product.category?.id || "");
      setValue("isFeatured", !!product.isFeatured);

      const existing = (product.images || []).map((img: ProductImage) => {
        let imageUrl = img.url;
        if (imageUrl.startsWith("/uploads/")) {
          const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
          imageUrl = apiBaseUrl.replace("/api/v1", "") + imageUrl;
        }
        return {
          url: imageUrl,
          existing: true,
        };
      });
      setImages(existing);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load product");
      router.push("/dashboard/products");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (data: ProductFormData) => {
    if (!id) return;
    setSaving(true);
    setError(null);
    try {
      const uploadedUrls: string[] = [];
      if (images.length > 0) {
        const newImages = images.filter((img) => img.file);
        if (newImages.length > 0) {
          const uploadPromises = newImages.map((img) =>
            apiClient.uploadImage(img.file as File)
          );
          const uploadResults = await Promise.all(uploadPromises);
          uploadResults.forEach((res) => {
            const url = res?.url ?? (typeof res === "string" ? res : undefined);
            if (url) uploadedUrls.push(url);
          });
        }
      }

      const existingUrls = images
        .filter((img) => img.existing)
        .map((img) => {
          // Extract original path from full URL if needed
          if (img.url.startsWith("http")) {
            const urlObj = new URL(img.url);
            return urlObj.pathname;
          }
          return img.url;
        });

      const payload: Record<string, unknown> = {
        name: data.name,
        ...(data.nameAr ? { nameAr: data.nameAr } : {}),
        description: data.description,
        ...(data.descriptionAr ? { descriptionAr: data.descriptionAr } : {}),
        price: data.price,
        stock: data.stock,
        sku: data.sku,
        ...(data.brand ? { brand: data.brand } : {}),
        ...(data.model ? { model: data.model } : {}),
        categoryId: data.categoryId,
        isFeatured: Boolean(data.isFeatured),
      };

      const allImageUrls = [...existingUrls, ...uploadedUrls];
      if (allImageUrls.length > 0) {
        payload.images = allImageUrls;
      }

      await apiClient.updateProduct(id, payload);
      toast.success("Product updated successfully");
      router.push("/dashboard/products");
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string };
      const errorMessage = e.response?.data?.message || e.message || "Failed to update product";
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setSaving(false);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const arr = Array.from(files).slice(0, 6);
    const newPreviews: PreviewImage[] = arr.map((file) => ({
      url: URL.createObjectURL(file),
      file,
    }));
    setImages((s) => [...s, ...newPreviews]);
  };

  const removePreview = (index: number) => {
    setImages((s) => s.filter((_, i) => i !== index));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
          Edit Product
        </h1>
        <p className="text-muted-foreground">Update product information</p>
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>Product Information</CardTitle>
          <CardDescription>Update the details for the product</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {error && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Product Name *</Label>
                <Input id="name" {...register("name")} />
                {errors.name && (
                  <p className="text-sm text-destructive">
                    {String(errors.name?.message)}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="nameAr">Product Name (Arabic)</Label>
                <Input id="nameAr" {...register("nameAr")} />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="description">Description *</Label>
                <Textarea
                  id="description"
                  className="min-h-[100px]"
                  {...register("description")}
                />
                {errors.description && (
                  <p className="text-sm text-destructive">
                    {String(errors.description?.message)}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="descriptionAr">Description (Arabic)</Label>
                <Textarea
                  id="descriptionAr"
                  className="min-h-[100px]"
                  {...register("descriptionAr")}
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="price">Price (EGP) *</Label>
                <Input
                  id="price"
                  type="number"
                  step="0.01"
                  {...register("price", { valueAsNumber: true })}
                />
                {errors.price && (
                  <p className="text-sm text-destructive">
                    {String(errors.price?.message)}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="stock">Stock *</Label>
                <Input
                  id="stock"
                  type="number"
                  {...register("stock", { valueAsNumber: true })}
                />
                {errors.stock && (
                  <p className="text-sm text-destructive">
                    {String(errors.stock?.message)}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="sku">SKU *</Label>
                <Input id="sku" {...register("sku")} />
                {errors.sku && (
                  <p className="text-sm text-destructive">
                    {String(errors.sku?.message)}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="categoryId">Category *</Label>
                <CategorySelect
                  value={watch("categoryId")}
                  onValueChange={(value) => setValue("categoryId", value)}
                  categories={categories}
                  placeholder="Select category"
                />
                {errors.categoryId && (
                  <p className="text-sm text-destructive">
                    {String(errors.categoryId?.message)}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="brand">Brand</Label>
                <Input id="brand" {...register("brand")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="model">Model</Label>
                <Input id="model" {...register("model")} />
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="isFeatured"
                {...register("isFeatured")}
                className="h-4 w-4 rounded border-gray-300"
              />
              <Label htmlFor="isFeatured">Feature this product</Label>
            </div>

            <div className="space-y-4">
              <div>
                <Label htmlFor="images">Images (up to 6)</Label>
                <Input
                  id="images"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={onFileChange}
                  className="mt-2"
                />

                {images.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {images.map((img, idx) => {
                      const isBackendUrl = img.url.startsWith("http");
                      return (
                        <div
                          key={idx}
                          className="relative h-24 w-full overflow-hidden rounded-md border"
                        >
                          {isBackendUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={img.url}
                              alt={`preview-${idx}`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Image
                              src={img.url}
                              alt={`preview-${idx}`}
                              fill
                              className="object-cover"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => removePreview(idx)}
                            className="absolute top-1 right-1 rounded-full bg-red-600/80 p-1 text-white hover:bg-red-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex gap-4">
                <Button
                  type="submit"
                  disabled={saving}
                  className="shadow-lg hover:shadow-xl transition-all duration-300"
                >
                  {saving ? <ButtonLoading /> : "Update Product"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push("/dashboard/products")}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

