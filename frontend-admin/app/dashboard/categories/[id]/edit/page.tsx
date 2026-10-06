"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { Category } from "@/lib/types";
import { toast } from "react-hot-toast";
import { ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";
import { Save } from "lucide-react";
import { ButtonLoading } from "@/components/ui/loading";
import { CategorySelect } from "@/components/ui/category-select";

const categorySchema = z.object({
  name: z.string().min(2, "يجب ألا يقل الاسم عن حرفين"),
  nameAr: z.string().optional(),
  slug: z.string().min(2, "يجب ألا يقل الرابط المختصر عن حرفين"),
  description: z.string().optional(),
  descriptionAr: z.string().optional(),
  parentId: z.string().optional(),
}).refine((data) => {
  // Ensure slug doesn't conflict with existing categories (except current one)
  // This will be handled by backend, but we can add frontend validation if needed
  return true;
}, {
  message: "يجب أن يكون الرابط المختصر فريدًا",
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
  const [loadError, setLoadError] = useState<unknown>(null);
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
    setLoadError(null);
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
      const imagePath = (data as { image?: string | null }).image;
      if (imagePath) {
        if (imagePath.startsWith("/uploads/")) {
          const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
          setImagePreview(apiBaseUrl.replace("/api/v1", "") + imagePath);
        } else {
          setImagePreview(imagePath);
        }
      }
    } catch (error) {
      console.error("Error loading category:", error);
      setLoadError(error);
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
      toast.error("الصور المسموحة: JPG وPNG وWebP فقط.");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast.error("يجب ألا يتجاوز حجم الصورة 5 ميجابايت.");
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
          toast.error("تعذّر رفع الصورة");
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
      toast.success("تم تحديث التصنيف بنجاح");
      router.push("/dashboard/categories");
    } catch (error) {
      toast.error(`تعذّر تحديث التصنيف: ${apiErrorText(error)}`);
    } finally {
      setSaving(false);
    }
  };


  if (loading || loadError || !category) {
    return (
      <div>
        <PageHeader
          title="تعديل التصنيف"
          backHref="/dashboard/categories"
          backLabel="التصنيفات"
        />
        {loading ? (
          <LoadingState variant="detail" />
        ) : (
          <ErrorState
            error={loadError}
            title="تعذّر تحميل التصنيف"
            onRetry={() => void loadCategory()}
          />
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="تعديل التصنيف"
        description="تحديث بيانات التصنيف"
        backHref="/dashboard/categories"
        backLabel="التصنيفات"
      />

      <Section title="بيانات التصنيف">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">الاسم *</Label>
                <Input id="name" {...register("name")} />
                {errors.name && (
                  <p className="text-sm text-destructive">{errors.name.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="nameAr">الاسم (بالعربية)</Label>
                <Input id="nameAr" {...register("nameAr")} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="slug">الرابط المختصر *</Label>
              <Input id="slug" {...register("slug")} />
              {errors.slug && (
                <p className="text-sm text-destructive">{errors.slug.message}</p>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="description">الوصف</Label>
                <Textarea id="description" {...register("description")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="descriptionAr">الوصف (بالعربية)</Label>
                <Textarea id="descriptionAr" {...register("descriptionAr")} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="parentId">التصنيف الرئيسي (اختياري)</Label>
              <div className="flex gap-2">
                <div className="flex-1">
                  <CategorySelect
                    value={watch("parentId") || "__none__"}
                    onValueChange={(value) => setValue("parentId", value === "__none__" ? undefined : value)}
                    categories={categories}
                    placeholder="بدون (تصنيف رئيسي)"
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
                    مسح
                  </Button>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <Button type="submit" disabled={saving || uploadingImage}>
                {saving || uploadingImage ? <ButtonLoading /> : <Save aria-hidden="true" />}
                {saving || uploadingImage ? "جارٍ الحفظ..." : "حفظ التغييرات"}
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/dashboard/categories">إلغاء</Link>
              </Button>
            </div>
          </form>
      </Section>
    </div>
  );
}

