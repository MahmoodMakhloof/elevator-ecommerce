"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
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
import { PageHeader, Section } from "@/components/admin";
import { Save, Upload, X } from "lucide-react";
import { ButtonLoading } from "@/components/ui/loading";
import { CategorySelect } from "@/components/ui/category-select";

const categorySchema = z.object({
  name: z.string().min(2, "يجب ألا يقل الاسم عن حرفين"),
  nameAr: z.string().optional(),
  slug: z.string().optional().or(z.string().min(2, "يجب ألا يقل الرابط المختصر عن حرفين")),
  description: z.string().optional(),
  descriptionAr: z.string().optional(),
  parentId: z.string().optional(),
});

type CategoryFormData = z.infer<typeof categorySchema>;

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

export default function NewCategoryPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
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
    loadCategories();
  }, []);

  // Pre-select the parent when arriving from the category tree's "Sub" button,
  // so adding a sub-category is one click rather than one click plus a search.
  useEffect(() => {
    const parentId = new URLSearchParams(window.location.search).get("parentId");
    if (parentId) {
      setValue("parentId", parentId);
    }
  }, [setValue]);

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
      let imageUrl: string | undefined;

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

      // Generate slug if not provided
      const slug = data.slug || data.name
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');

      await apiClient.createCategory({
        name: data.name,
        nameAr: data.nameAr,
        slug: slug,
        description: data.description,
        descriptionAr: data.descriptionAr,
        parentId: data.parentId || undefined,
        image: imageUrl,
      });
      toast.success("تم إنشاء التصنيف بنجاح");
      router.push("/dashboard/categories");
    } catch (error) {
      toast.error(`تعذّر إنشاء التصنيف: ${apiErrorText(error)}`);
    } finally {
      setSaving(false);
    }
  };


  return (
    <div>
      <PageHeader
        title="تصنيف جديد"
        description="إنشاء تصنيف رئيسي أو فرعي جديد"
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
              <Input 
                id="slug" 
                {...register("slug", {
                  onChange: (e) => {
                    // Auto-generate slug from name if slug is empty
                    const nameValue = watch("name");
                    if (!e.target.value && nameValue) {
                      const autoSlug = nameValue
                        .toLowerCase()
                        .trim()
                        .replace(/[^\w\s-]/g, '')
                        .replace(/\s+/g, '-')
                        .replace(/-+/g, '-')
                        .replace(/^-+|-+$/g, '');
                      setValue("slug", autoSlug);
                    }
                  }
                })} 
              />
              {errors.slug && (
                <p className="text-sm text-destructive">{errors.slug.message}</p>
              )}
              <p className="text-xs text-muted-foreground">
                اتركه فارغًا للإنشاء التلقائي من الاسم
              </p>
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

            {/* Image Upload */}
            <div className="space-y-2">
              <Label>صورة التصنيف</Label>
              <div className="flex flex-wrap items-center gap-4">
                {imagePreview ? (
                  <div className="relative">
                    <div className="relative h-32 w-32 rounded-lg overflow-hidden border-2 border-border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imagePreview}
                        alt="معاينة التصنيف"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      className="absolute -top-2 -end-2 size-6 rounded-full"
                      onClick={removeImage}
                      aria-label="حذف الصورة"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="h-32 w-32 rounded-lg border-2 border-dashed border-muted-foreground/25 flex items-center justify-center bg-muted/50">
                    <Upload className="h-8 w-8 text-muted-foreground/50" />
                  </div>
                )}
                <div className="min-w-0 flex-1 basis-48">
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="cursor-pointer"
                    disabled={uploadingImage}
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    يُفضل صورة مربعة، بحد أقصى 5 ميجابايت (JPG أو PNG أو WebP)
                  </p>
                </div>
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
                {saving || uploadingImage ? "جارٍ الإنشاء..." : "إنشاء التصنيف"}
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

