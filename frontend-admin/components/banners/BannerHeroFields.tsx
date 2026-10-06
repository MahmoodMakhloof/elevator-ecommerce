"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";

/**
 * Hero configuration shared by the new/edit banner pages: the eyebrow line
 * and which service cards the slide shows, in order. Keys mirror
 * backend/src/banners/banner-services.ts; the client owns each card's link.
 */
export const BANNER_SERVICES = ["PARTS", "PROJECT", "CABIN", "INSTALLATION", "MAINTENANCE"] as const;
export type BannerService = (typeof BANNER_SERVICES)[number];

export const DEFAULT_BANNER_SERVICES: BannerService[] = ["PARTS", "INSTALLATION", "MAINTENANCE"];

export const BANNER_SERVICE_LABELS: Record<BannerService, { title: string; desc: string }> = {
  PARTS: { title: "قطع غيار", desc: "تسوق قطع غيار أصلية بأسعار واضحة" },
  PROJECT: { title: "مشروع", desc: "اطلب عرض سعر متكامل لمشروعك" },
  CABIN: { title: "كابينة", desc: "صمّم كابينتك واعرف سعرها فوراً" },
  INSTALLATION: { title: "تركيب", desc: "احجز معاينة لتركيب أسانسير جديد" },
  MAINTENANCE: { title: "صيانة", desc: "صيانة دورية أو إصلاح عطل بمهندسين معتمدين" },
};

/** A banner saved before services existed has null — treat it as the default trio. */
export function toBannerServices(value: unknown): BannerService[] {
  if (!Array.isArray(value)) return DEFAULT_BANNER_SERVICES;
  return value.filter((v): v is BannerService => (BANNER_SERVICES as readonly unknown[]).includes(v));
}

interface ServicesPickerProps {
  value: BannerService[];
  onChange: (next: BannerService[]) => void;
}

/** Click order is display order; clicking a selected service removes it. */
export function BannerServicesPicker({ value, onChange }: ServicesPickerProps) {
  const toggle = (key: BannerService) =>
    onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>الخدمات المعروضة</Label>
        {value.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange([])}>
            إلغاء الكل
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {BANNER_SERVICES.map((key) => {
          const position = value.indexOf(key);
          const selected = position !== -1;
          return (
            <Button
              key={key}
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={selected}
              onClick={() => toggle(key)}
              className={cn(
                "rounded-full",
                selected
                  ? "border-primary bg-accent font-semibold text-accent-foreground hover:bg-accent"
                  : "text-muted-foreground"
              )}
            >
              {selected && (
                <span className="numeric grid h-5 w-5 place-items-center rounded-full bg-primary text-[11px] text-primary-foreground">
                  {position + 1}
                </span>
              )}
              {BANNER_SERVICE_LABELS[key].title}
            </Button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        تظهر الخدمات بترتيب اختيارها، وتنقل كل خدمة إلى صفحتها تلقائيًا. يظهر البحث دائمًا في البانر.
      </p>
    </div>
  );
}

interface EyebrowFieldsProps {
  eyebrow: React.InputHTMLAttributes<HTMLInputElement>;
  eyebrowAr: React.InputHTMLAttributes<HTMLInputElement>;
}

export function BannerEyebrowFields({ eyebrow, eyebrowAr }: EyebrowFieldsProps) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="space-y-2">
        <Label htmlFor="eyebrow">السطر العلوي</Label>
        <Input id="eyebrow" dir="auto" placeholder="The smart way" {...eyebrow} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="eyebrowAr">السطر العلوي (بالعربية)</Label>
        <Input id="eyebrowAr" dir="rtl" placeholder="الطريقة الذكية" {...eyebrowAr} />
      </div>
    </div>
  );
}

interface PreviewProps {
  image?: string | null;
  eyebrow?: string;
  title?: string;
  description?: string;
  services: BannerService[];
}

/** Approximates the storefront hero (Arabic copy) so the admin sees the slide before saving. */
export function BannerHeroPreview({ image, eyebrow, title, description, services }: PreviewProps) {
  return (
    <div dir="rtl" className="relative overflow-hidden rounded-lg border border-border bg-scrim text-scrim-foreground">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-scrim/70" />
      <div className="relative px-6 py-10 text-center">
        {eyebrow && (
          <span className="inline-block rounded-full border border-scrim-foreground/20 bg-scrim-foreground/10 px-3 py-0.5 text-xs">
            {eyebrow}
          </span>
        )}
        <p className="mt-3 line-clamp-2 text-2xl font-bold leading-tight">{title || "عنوان البانر"}</p>
        {description && (
          <p className="mx-auto mt-2 line-clamp-2 max-w-md text-sm text-scrim-foreground/75">{description}</p>
        )}
        <div className="mx-auto mt-5 flex max-w-sm items-center gap-2 rounded-md bg-scrim-foreground px-3 py-2 text-sm text-scrim/60">
          <Search className="h-4 w-4" aria-hidden="true" />
          ابحث عن قطع الغيار...
        </div>
        {services.length > 0 && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {services.map((key) => (
              <div
                key={key}
                className="w-32 rounded-md border border-scrim-foreground/15 bg-scrim-foreground/5 p-2.5 text-start"
              >
                <p className="text-xs font-semibold">{BANNER_SERVICE_LABELS[key].title}</p>
                <p className="mt-0.5 line-clamp-2 text-[10px] text-scrim-foreground/65">
                  {BANNER_SERVICE_LABELS[key].desc}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
