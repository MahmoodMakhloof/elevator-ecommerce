"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
  DEFAULT_BANNER_SERVICES,
  BannerEyebrowFields,
  BannerHeroPreview,
  BannerServicesPicker,
} from "@/components/banners/BannerHeroFields";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { toast } from "react-hot-toast";
import { Save, Upload, X } from "lucide-react";
import { PageHeader, Section } from "@/components/admin";

const bannerSchema = z
  .object({
    title: z.string().min(2, "يجب ألا يقل العنوان عن حرفين"),
    titleAr: z.string().optional(),
    description: z.string().optional(),
    descriptionAr: z.string().optional(),
    eyebrow: z.string().optional(),
    eyebrowAr: z.string().optional(),
    services: z.array(z.enum(BANNER_SERVICES)),
    image: z.string().optional(),
    link: z.string().url("الرابط غير صالح").optional().or(z.literal("")),
    order: z.number().int().min(0).optional(),
    isActive: z.boolean(),
  })
  .refine(
    // Image will be validated in onSubmit by checking imageFile
    () => true,
    {
      message: "الصورة مطلوبة",
      path: ["image"],
    }
  );

type BannerFormData = z.infer<typeof bannerSchema>;

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

export default function NewBannerPage() {
  const router = useRouter();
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
    defaultValues: {
      isActive: true,
      order: 0,
      services: DEFAULT_BANNER_SERVICES,
    },
  });

  const isActive = watch("isActive");
  const services = watch("services") ?? [];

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
    // Set a temporary value to pass validation
    setValue("image", file.name, { shouldValidate: true });
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setValue("image", "");
  };

  const onSubmit = async (data: BannerFormData) => {
    // Validate that an image is selected
    if (!imageFile && !data.image) {
      toast.error("يرجى اختيار صورة");
      return;
    }

    setSaving(true);
    try {
      let imageUrl: string = "";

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
          setSaving(false);
          return;
        } finally {
          setUploadingImage(false);
        }
      } else if (data.image) {
        // Use existing image URL if provided
        imageUrl = data.image;
      }

      if (!imageUrl) {
        toast.error("يرجى اختيار صورة");
        setSaving(false);
        return;
      }

      await apiClient.createBanner({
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
      toast.success("تم إنشاء البانر");
      router.push("/dashboard/banners");
    } catch (error) {
      toast.error(`تعذّر إنشاء البانر: ${apiErrorText(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || uploadingImage || isSubmitting;

  return (
    <div>
      <PageHeader
        title="بانر جديد"
        description="إنشاء بانر جديد للصفحة الرئيسية"
        backHref="/dashboard/banners"
        backLabel="البانرات"
      />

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
                {imagePreview && (
                  <Button type="button" variant="outline" size="icon" onClick={removeImage} aria-label="إزالة الصورة">
                    <X aria-hidden="true" />
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">JPG أو PNG أو WebP، بحد أقصى 5 ميجابايت</p>
              {errors.image && <p className="text-sm text-destructive">{errors.image.message}</p>}
            </div>

            {imagePreview && (
              <div className="relative h-64 w-full overflow-hidden rounded-md border border-border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imagePreview} alt="معاينة" className="h-full w-full object-cover" />
              </div>
            )}

            {!imagePreview && !imageFile && (
              <div className="flex h-64 w-full items-center justify-center rounded-md border-2 border-dashed border-border bg-muted/50">
                <div className="text-center">
                  <Upload className="mx-auto mb-2 size-10 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm text-muted-foreground">لم يتم اختيار صورة</p>
                </div>
              </div>
            )}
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
            {busy ? (uploadingImage ? "جارٍ رفع الصورة..." : "جارٍ الحفظ...") : "إنشاء البانر"}
          </Button>
        </div>
      </form>
    </div>
  );
}
