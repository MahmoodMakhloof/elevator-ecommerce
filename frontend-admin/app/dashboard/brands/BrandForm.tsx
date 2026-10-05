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
import { Switch } from "@/components/ui/switch";
import { apiClient } from "@/lib/api/client";
import { Brand } from "@/lib/types";
import { toast } from "react-hot-toast";
import { Save, Upload, X } from "lucide-react";
import { ButtonLoading } from "@/components/ui/loading";
import { Section } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";

const brandSchema = z.object({
  name: z.string().min(1, "الاسم مطلوب"),
  nameAr: z.string().optional(),
  slug: z.string().optional(),
  description: z.string().optional(),
  descriptionAr: z.string().optional(),
  seoTitle: z.string().max(255).optional(),
  seoDescription: z.string().max(500).optional(),
  /** Comma-separated in the form, an array on the wire. */
  aliases: z.string().optional(),
  country: z.string().optional(),
  // Registered with valueAsNumber, so this stays a plain number schema —
  // z.coerce would widen the resolver's input type to unknown.
  order: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export type BrandFormData = z.infer<typeof brandSchema>;

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

/** Mirrors the server's slug derivation so the hint shown matches what is stored. */
const slugify = (name: string): string =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

interface Props {
  /** Omit to create. */
  brand?: Brand;
}

export function BrandForm({ brand }: Props) {
  const router = useRouter();
  const isEdit = Boolean(brand);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  // Tracks the stored logo separately from a freshly picked file, so "remove"
  // can clear an already-saved logo rather than only cancelling a new pick.
  const [logoUrl, setLogoUrl] = useState<string | null>(brand?.logo ?? null);
  const [logoPreview, setLogoPreview] = useState<string | null>(brand?.logo ?? null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<BrandFormData>({
    resolver: zodResolver(brandSchema),
    defaultValues: {
      name: brand?.name ?? "",
      nameAr: brand?.nameAr ?? "",
      slug: brand?.slug ?? "",
      description: brand?.description ?? "",
      descriptionAr: brand?.descriptionAr ?? "",
      seoTitle: brand?.seoTitle ?? "",
      seoDescription: brand?.seoDescription ?? "",
      aliases: (brand?.aliases ?? []).join("، "),
      country: brand?.country ?? "",
      order: brand?.order ?? 0,
      isActive: brand?.isActive ?? true,
    },
  });

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const removeLogo = () => {
    setLogoFile(null);
    setLogoUrl(null);
    setLogoPreview(null);
  };

  const onSubmit = async (data: BrandFormData) => {
    setSaving(true);
    try {
      let logo = logoUrl;

      if (logoFile) {
        setUploading(true);
        try {
          const uploadResult = await apiClient.uploadImage(logoFile);
          logo = uploadResult?.url || uploadResult;
        } catch (uploadError) {
          console.error("Failed to upload logo:", uploadError);
          toast.error("تعذّر رفع الشعار");
          return;
        } finally {
          setUploading(false);
        }
      }

      const payload = {
        name: data.name,
        nameAr: data.nameAr || undefined,
        slug: data.slug || undefined,
        description: data.description || undefined,
        descriptionAr: data.descriptionAr || undefined,
        // Always sent so an edit can clear them.
        seoTitle: data.seoTitle?.trim() ?? "",
        seoDescription: data.seoDescription?.trim() ?? "",
        aliases: (data.aliases ?? "")
          .split(/[,،]/)
          .map((a) => a.trim())
          .filter(Boolean),
        country: data.country?.trim() || undefined,
        order: data.order ?? 0,
        isActive: data.isActive ?? true,
        logo: logo ?? undefined,
      };

      if (isEdit && brand) {
        // logo is sent explicitly (not via `undefined`) so clearing it persists.
        await apiClient.updateBrand(brand.id, { ...payload, logo: logo ?? null });
        toast.success("تم تحديث العلامة التجارية");
      } else {
        await apiClient.createBrand(payload);
        toast.success("تم إنشاء العلامة التجارية");
      }
      router.push("/dashboard/brands");
      router.refresh();
    } catch (error) {
      toast.error(`تعذّر ${isEdit ? "تحديث" : "إنشاء"} العلامة التجارية: ${apiErrorText(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || uploading;
  const nameValue = watch("name");

  return (
    <Section title="بيانات العلامة التجارية">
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
              <Input id="nameAr" dir="rtl" {...register("nameAr")} />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="slug">الرابط المختصر</Label>
            <Input id="slug" {...register("slug")} />
            <p className="text-xs text-muted-foreground">
              اتركه فارغًا للإنشاء التلقائي
              {nameValue ? ` — سيصبح «${slugify(nameValue) || "brand-…"}»` : ""}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="description">الوصف</Label>
              <Textarea id="description" {...register("description")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="descriptionAr">الوصف (بالعربية)</Label>
              <Textarea id="descriptionAr" dir="rtl" rows={8} {...register("descriptionAr")} />
              <p className="text-xs text-muted-foreground">
                يظهر في صفحة العلامة التجارية. افصل بين الفقرات بسطر فارغ؛ تظهر الفقرة الأولى أعلى الصفحة.
              </p>
            </div>
          </div>

          <div className="space-y-4 rounded-md border border-border bg-surface p-4">
            <div>
              <h3 className="font-semibold">صفحة العلامة التجارية في جوجل</h3>
              <p className="text-sm text-muted-foreground">
                اترك الحقلين فارغين ليُنشأ العنوان والوصف تلقائيًا.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="seoTitle">عنوان SEO</Label>
              <Input id="seoTitle" dir="rtl" maxLength={255} {...register("seoTitle")} />
              <p className={`text-xs ${(watch("seoTitle") ?? "").length > 60 ? "text-destructive" : "text-muted-foreground"}`}>
                {formatNumber((watch("seoTitle") ?? "").length)} / {formatNumber(60)} حرف
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="seoDescription">وصف SEO</Label>
              <Textarea id="seoDescription" dir="rtl" rows={2} maxLength={500} {...register("seoDescription")} />
              <p className={`text-xs ${(watch("seoDescription") ?? "").length > 160 ? "text-destructive" : "text-muted-foreground"}`}>
                {formatNumber((watch("seoDescription") ?? "").length)} / {formatNumber(160)} حرف
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="aliases">طرق كتابة أخرى يبحث بها العملاء</Label>
                <Input id="aliases" dir="rtl" placeholder="مونتنارى، مونتانارى" {...register("aliases")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="country">بلد المنشأ (بالإنجليزية)</Label>
                <Input id="country" dir="ltr" placeholder="Italy" aria-describedby="country-hint" {...register("country")} />
                <p id="country-hint" className="text-xs text-muted-foreground">
                  يُكتب بالإنجليزية (مثل Italy) ويظهر للعملاء بالعربية «إيطاليا».
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label>الشعار</Label>
            <div className="flex flex-wrap items-center gap-4">
              {logoPreview ? (
                <div className="relative">
                  <div className="relative h-32 w-32 rounded-lg overflow-hidden border-2 border-border bg-card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={logoPreview}
                      alt="معاينة الشعار"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="absolute -top-2 -end-2 size-6 rounded-full"
                    onClick={removeLogo}
                    aria-label="حذف الشعار"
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
                  onChange={handleLogoChange}
                  className="cursor-pointer"
                  disabled={uploading}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  يُفضل صورة مربعة بخلفية شفافة، بحد أقصى 5 ميجابايت (JPG أو PNG أو WebP)
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="order">ترتيب العرض</Label>
              <Input
                id="order"
                type="number"
                min={0}
                {...register("order", { valueAsNumber: true })}
              />
              {errors.order && (
                <p className="text-sm text-destructive">{errors.order.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="isActive">نشط</Label>
              <div className="flex items-center gap-3 h-10">
                <Switch
                  id="isActive"
                  checked={watch("isActive") ?? true}
                  onCheckedChange={(checked) => setValue("isActive", checked)}
                />
                <span className="text-sm text-muted-foreground">
                  {watch("isActive") ?? true
                    ? "تظهر في قوائم اختيار العلامات التجارية"
                    : "مخفية من قوائم اختيار العلامات التجارية"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? <ButtonLoading /> : <Save aria-hidden="true" />}
              {busy
                ? isEdit
                  ? "جارٍ الحفظ..."
                  : "جارٍ الإنشاء..."
                : isEdit
                  ? "حفظ التغييرات"
                  : "إنشاء علامة تجارية"}
            </Button>
            <Button type="button" variant="outline" asChild>
              <Link href="/dashboard/brands">إلغاء</Link>
            </Button>
          </div>
        </form>
    </Section>
  );
}
