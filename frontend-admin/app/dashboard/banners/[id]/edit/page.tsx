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
import { Checkbox } from "@/components/ui/checkbox";
import { ButtonLoading } from "@/components/ui/loading";
import {
  BANNER_SERVICES,
  BannerEyebrowFields,
  BannerHeroPreview,
  BannerServicesPicker,
  toBannerServices,
} from "@/components/banners/BannerHeroFields";
import { apiClient } from "@/lib/api/client";
import { Banner } from "@/lib/types";
import { apiErrorText } from "@/lib/i18n";
import { fullImageUrl } from "@/lib/content";
import { toast } from "react-hot-toast";
import { Save, Upload, X } from "lucide-react";
import { ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";

const bannerSchema = z.object({
  title: z.string().min(2, "يجب ألا يقل العنوان عن حرفين"),
  titleAr: z.string().optional(),
  description: z.string().optional(),
  descriptionAr: z.string().optional(),
  eyebrow: z.string().optional(),
  eyebrowAr: z.string().optional(),
  services: z.array(z.enum(BANNER_SERVICES)),
  image: z.string().min(1, "الصورة مطلوبة"),
  link: z.string().url("الرابط غير صالح").optional().or(z.literal("")),
  order: z.number().int().min(0).optional(),
  isActive: z.boolean(),
});

type BannerFormData = z.infer<typeof bannerSchema>;

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

export default function EditBannerPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [banner, setBanner] = useState<Banner | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<BannerFormData>({
    resolver: zodResolver(bannerSchema),
  });

  const isActive = watch("isActive");
  const services = watch("services") ?? [];

  useEffect(() => {
    if (id) {
      loadBanner();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loadBanner = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiClient.getBanner(id);
      setBanner(data);
      setValue("title", data.title);
      setValue("titleAr", data.titleAr || "");
      setValue("description", data.description || "");
      setValue("descriptionAr", data.descriptionAr || "");
      setValue("eyebrow", data.eyebrow || "");
      setValue("eyebrowAr", data.eyebrowAr || "");
      setValue("services", toBannerServices(data.services));
      setValue("link", data.link || "");
      setValue("order", data.order || 0);
      setValue("isActive", data.isActive);

      // Set image preview if exists
      if (data.image) {
        const imagePath = data.image;
        const fullUrl = fullImageUrl(imagePath);
        if (fullUrl) {
          setImagePreview(fullUrl);
          setValue("image", imagePath);
        }
      }
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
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
    // Keep existing image if available
    if (banner?.image) {
      setImagePreview(fullImageUrl(banner.image));
    } else {
      setImagePreview(null);
    }
  };

  const onSubmit = async (data: BannerFormData) => {
    if (!id) return;
    setSaving(true);
    try {
      let imageUrl: string = data.image;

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

      await apiClient.updateBanner(id, {
        title: data.title,
        titleAr: data.titleAr,
        description: data.description,
        descriptionAr: data.descriptionAr,
        eyebrow: data.eyebrow,
        eyebrowAr: data.eyebrowAr,
        services: data.services,
        image: imageUrl,
        link: data.link || undefined,
        order: data.order,
        isActive: data.isActive,
      });
      toast.success("تم تحديث البانر");
      router.push("/dashboard/banners");
    } catch (error) {
      toast.error(`تعذّر تحديث البانر: ${apiErrorText(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <PageHeader
      title="تعديل البانر"
      description={banner ? banner.titleAr || banner.title : "تحديث بيانات البانر"}
      backHref="/dashboard/banners"
      backLabel="البانرات"
    />
  );

  if (loading) {
    return (
      <div>
        {header}
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (loadError || !banner) {
    return (
      <div>
        {header}
        <ErrorState error={loadError} title="تعذّر تحميل البانر" onRetry={() => void loadBanner()} />
      </div>
    );
  }

  const busy = saving || uploadingImage || isSubmitting;

  return (
    <div>
      {header}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          <Section title="بيانات البانر" contentClassName="space-y-4">
            <BannerEyebrowFields
              eyebrow={register("eyebrow")}
              eyebrowAr={register("eyebrowAr")}
            />

            <div className="space-y-2">
              <Label htmlFor="title">العنوان *</Label>
              <Input id="title" {...register("title")} placeholder="عنوان البانر" />
              {errors.title && <p className="text-sm text-destructive">{errors.title.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="titleAr">العنوان (بالعربية)</Label>
              <Input id="titleAr" dir="rtl" {...register("titleAr")} placeholder="عنوان البانر" />
              {errors.titleAr && <p className="text-sm text-destructive">{errors.titleAr.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">الوصف</Label>
              <Textarea id="description" {...register("description")} placeholder="وصف البانر" rows={3} />
              {errors.description && <p className="text-sm text-destructive">{errors.description.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="descriptionAr">الوصف (بالعربية)</Label>
              <Textarea id="descriptionAr" dir="rtl" {...register("descriptionAr")} placeholder="وصف البانر" rows={3} />
              {errors.descriptionAr && <p className="text-sm text-destructive">{errors.descriptionAr.message}</p>}
            </div>

            <BannerServicesPicker
              value={services}
              onChange={(next) => setValue("services", next, { shouldDirty: true })}
            />

            <div className="space-y-2">
              <Label htmlFor="link">رابط الوجهة</Label>
              <Input id="link" type="url" dir="ltr" {...register("link")} placeholder="https://example.com" />
              {errors.link && <p className="text-sm text-destructive">{errors.link.message}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="order">ترتيب العرض</Label>
                <Input id="order" type="number" {...register("order", { valueAsNumber: true })} placeholder="0" min={0} />
                {errors.order && <p className="text-sm text-destructive">{errors.order.message}</p>}
              </div>

              <div className="space-y-2">
                <Label>الحالة</Label>
                <div className="flex items-center gap-2 pt-2">
                  <Checkbox
                    id="isActive"
                    checked={isActive}
                    onCheckedChange={(checked) => setValue("isActive", checked === true)}
                  />
                  <Label htmlFor="isActive" className="cursor-pointer font-normal">
                    نشط
                  </Label>
                </div>
              </div>
            </div>
          </Section>

          <Section title="صورة البانر" contentClassName="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="image">الصورة *</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="image"
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="cursor-pointer"
                />
                {imageFile && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={removeImage}
                    aria-label="التراجع عن الصورة الجديدة"
                    title="التراجع عن الصورة الجديدة"
                  >
                    <X aria-hidden="true" />
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                اترك الحقل فارغًا للإبقاء على الصورة الحالية. JPG أو PNG أو WebP، بحد أقصى 5 ميجابايت
              </p>
              {errors.image && <p className="text-sm text-destructive">{errors.image.message}</p>}
            </div>

            {imagePreview && (
              <div className="relative h-64 w-full overflow-hidden rounded-md border border-border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imagePreview} alt="معاينة" className="h-full w-full object-cover" />
              </div>
            )}

            {!imagePreview && (
              <div className="flex h-64 w-full items-center justify-center rounded-md border-2 border-dashed border-border bg-muted/50">
                <div className="text-center">
                  <Upload className="mx-auto mb-2 size-10 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm text-muted-foreground">لم يتم اختيار صورة</p>
                </div>
              </div>
            )}

            <input type="hidden" {...register("image")} value={banner?.image || ""} />
          </Section>
        </div>

        <Section title="معاينة البانر" description="تقريب لشكل الشريحة في الصفحة الرئيسية للمتجر">
          <BannerHeroPreview
            image={imagePreview}
            eyebrow={watch("eyebrowAr") || watch("eyebrow")}
            title={watch("titleAr") || watch("title")}
            description={watch("descriptionAr") || watch("description")}
            services={services}
          />
        </Section>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button type="button" variant="outline" asChild>
            <Link href="/dashboard/banners">إلغاء</Link>
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? <ButtonLoading /> : <Save aria-hidden="true" />}
            {busy ? (uploadingImage ? "جارٍ رفع الصورة..." : "جارٍ الحفظ...") : "حفظ التغييرات"}
          </Button>
        </div>
      </form>
    </div>
  );
}
