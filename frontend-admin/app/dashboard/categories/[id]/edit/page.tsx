"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { Category } from "@/lib/types";
import { toast } from "react-hot-toast";
import { ArrowLeft, Save } from "lucide-react";
import { ButtonLoading } from "@/components/ui/loading";
import { CategorySelect } from "@/components/ui/category-select";

const categorySchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  nameAr: z.string().optional(),
  slug: z.string().min(2, "Slug must be at least 2 characters"),
  description: z.string().optional(),
  descriptionAr: z.string().optional(),
  parentId: z.string().optional(),
}).refine((data) => {
  // Ensure slug doesn't conflict with existing categories (except current one)
  // This will be handled by backend, but we can add frontend validation if needed
  return true;
}, {
  message: "Slug must be unique",
  path: ["slug"],
});

type CategoryFormData = z.infer<typeof categorySchema>;

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

export default function EditCategoryPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [category, setCategory] = useState<Category | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CategoryFormData>({
    resolver: zodResolver(categorySchema),
  });

  useEffect(() => {
    if (id) {
      loadCategory();
      loadCategories();
    }
  }, [id]);

  const loadCategory = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getCategory(id);
      setCategory(data);
      setValue("name", data.name);
      setValue("nameAr", data.nameAr || "");
      setValue("slug", data.slug);
      setValue("description", data.description || "");
      setValue("descriptionAr", data.descriptionAr || "");
      setValue("parentId", data.parentId || "");
      
      // Set image preview if exists
      if ((data as any).image) {
        const imagePath = (data as any).image;
        if (imagePath.startsWith("/uploads/")) {
          const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
          setImagePreview(apiBaseUrl.replace("/api/v1", "") + imagePath);
        } else {
          setImagePreview(imagePath);
        }
      }
    } catch (error) {
      console.error("Error loading category:", error);
      toast.error("Failed to load category");
      router.push("/dashboard/categories");
    } finally {
      setLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      const data = await apiClient.getParentCategories();
      setCategories(data || []);
    } catch (error) {
      console.error("Error loading categories:", error);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      toast.error("Only JPG, PNG, and WebP images are allowed.");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast.error("Image size must be less than 5MB.");
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview(null);
  };

  const onSubmit = async (data: CategoryFormData) => {
    setSaving(true);
    try {
      let imageUrl: string | undefined = imagePreview || undefined;

      // Upload image if a new file is selected
      if (imageFile) {
        setUploadingImage(true);
        try {
          const uploadResult = await apiClient.uploadImage(imageFile);
          imageUrl = uploadResult?.url || uploadResult;
        } catch (uploadError) {
          console.error("Failed to upload image:", uploadError);
          toast.error("Failed to upload image");
          setUploadingImage(false);
          return;
        } finally {
          setUploadingImage(false);
        }
      }

      // Ensure slug is provided
      const slug = data.slug || data.name
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');

      await apiClient.updateCategory(id, {
        name: data.name,
        nameAr: data.nameAr,
        slug: slug,
        description: data.description,
        descriptionAr: data.descriptionAr,
        parentId: data.parentId || undefined,
        image: imageUrl,
      });
      toast.success("Category updated successfully");
      router.push("/dashboard/categories");
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to update category";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };


  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <ButtonLoading />
      </div>
    );
  }

  if (!category) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/categories">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            Edit Category
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Update category information
          </p>
        </div>
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>Category Information</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Input id="name" {...register("name")} />
                {errors.name && (
                  <p className="text-sm text-destructive">{errors.name.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="nameAr">Name (Arabic)</Label>
                <Input id="nameAr" {...register("nameAr")} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="slug">Slug *</Label>
              <Input id="slug" {...register("slug")} />
              {errors.slug && (
                <p className="text-sm text-destructive">{errors.slug.message}</p>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" {...register("description")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="descriptionAr">Description (Arabic)</Label>
                <Textarea id="descriptionAr" {...register("descriptionAr")} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="parentId">Parent Category (optional)</Label>
              <div className="flex gap-2">
                <div className="flex-1">
                  <CategorySelect
                    value={watch("parentId") || "__none__"}
                    onValueChange={(value) => setValue("parentId", value === "__none__" ? undefined : value)}
                    categories={categories}
                    placeholder="None (Top Level)"
                    includeSubcategories={true}
                    excludeIds={[id]} // Prevent selecting current category as parent
                  />
                </div>
                {watch("parentId") && watch("parentId") !== "__none__" && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setValue("parentId", undefined)}
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <Button type="submit" disabled={saving || uploadingImage}>
                {saving || uploadingImage ? <ButtonLoading /> : <Save className="mr-2 h-4 w-4" />}
                {saving || uploadingImage ? "Saving..." : "Save Changes"}
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/dashboard/categories">Cancel</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

