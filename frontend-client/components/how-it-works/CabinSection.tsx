"use client";

import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Cog,
  Factory,
  PackageCheck,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { FlowDiagram, type FlowStep } from "./FlowDiagram";
import { ANCHOR_SCROLL_MARGIN } from "./HowItWorksNav";

const BRANDS = ["OTIS", "Schindler", "KONE", "Mitsubishi", "ThyssenKrupp", "Fujitec"];

/** #cabin — path 3: the cabin configurator, a static mock of it, and the option catalogue. */
export function CabinSection() {
  const { t, locale, dir } = useI18n();
  const isRTL = dir === "rtl";
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const steps: FlowStep[] = [
    { icon: Settings, title: L("صمّم كابينتك", "Configure your cabin"), sub: L("المقاس والخامات والأبواب", "Size, materials, doors") },
    {
      icon: Sparkles,
      title: L("تقدير فوري للسعر", "Live price estimate"),
      sub: L("يتحدّث مع كل اختيار", "Updates as you choose"),
      highlight: true,
    },
    { icon: ShoppingCart, title: L("أكّد الطلب", "Place your order") },
    { icon: ShieldCheck, title: L("ادفع المقدّم", "Pay the deposit"), sub: L("لبدء التصنيع", "Starts manufacturing") },
    { icon: Factory, title: L("تصنيع حسب الطلب", "Built to your spec") },
    { icon: PackageCheck, title: L("التوصيل", "Delivered"), tone: "success" },
  ];

  const points = [
    L("تقدير فوري للسعر مع كل اختيار", "Live price estimate as you choose"),
    L("خامات وأبواب وإضاءة قابلة للتخصيص", "Custom materials, doors & lighting"),
    L("مقدّم بسيط لبدء التصنيع", "A small deposit starts the build"),
  ];

  const options = [
    {
      icon: Settings,
      title: L("خامات الجدران", "Wall Materials"),
      items: locale === "ar"
        ? ["ستانلس ستيل مرآة", "ستانلس ستيل مصقول", "خشب طبيعي", "ألواح HPL", "زجاج مقسى"]
        : ["Mirror Stainless Steel", "Brushed Stainless", "Natural Wood", "HPL Panels", "Tempered Glass"],
    },
    {
      icon: Cog,
      title: L("أنواع الأرضيات", "Flooring Types"),
      items: locale === "ar"
        ? ["جرانيت طبيعي", "رخام", "PVC مضاد للانزلاق", "سيراميك", "موكيت"]
        : ["Natural Granite", "Marble", "Anti-slip PVC", "Ceramic", "Carpet"],
    },
    {
      icon: Sparkles,
      title: L("الإضاءة والتحكم", "Lighting & Controls"),
      items: locale === "ar"
        ? ["إضاءة LED موفرة", "أزرار لمس", "شاشة LCD", "مرآة مضيئة", "سماعات داخلية"]
        : ["Energy-saving LED", "Touch Buttons", "LCD Display", "Illuminated Mirror", "Internal Speakers"],
    },
  ];

  return (
    <Section id="cabin" tone="surface" className={ANCHOR_SCROLL_MARGIN}>
      <SectionHeader
        eyebrow={t.howItWorks.option3.whenToUse}
        title={t.howItWorks.option3.title}
        description={t.howItWorks.option3.description}
      />

      <FlowDiagram steps={steps} isRTL={isRTL} className="mt-8 md:mt-10" />

      <div className="mt-14 grid items-center gap-8 md:mt-20 lg:grid-cols-2 lg:gap-10">
        <div className="max-w-[68ch] space-y-5">
          <h3 className="text-h3 text-foreground">
            {L(
              "كل تفصيلة في كابينتك باختيارك — وبسعر واضح من أول لحظة",
              "Every detail your way — with a clear price from the first click"
            )}
          </h3>
          <p className="text-body text-muted-foreground">
            {L(
              "اختر المقاسات والخامات والأبواب والإضاءة، وشوف التقدير بيتحدّث مع كل اختيار. بعد ما تأكّد، بتدفع مقدّم بسيط لبدء التصنيع، ويتولّى المصنّع المعتمد التنفيذ.",
              "Pick the dimensions, materials, doors and lighting, and watch the estimate update with every choice. Once you confirm, a small deposit starts manufacturing and a vetted maker builds it."
            )}
          </p>
          <ul className="space-y-3">
            {points.map((text) => (
              <li key={text} className="flex items-center gap-3 rounded-md border border-border bg-card p-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded bg-accent">
                  <CheckCircle2 className="size-4 text-primary" aria-hidden />
                </span>
                <span className="text-body font-medium text-foreground">{text}</span>
              </li>
            ))}
          </ul>
          <Button asChild size="touch" className="w-full sm:w-auto">
            <Link href="/studio">
              {t.howItWorks.designCabin}
              <ArrowRight className="size-5 rtl:rotate-180" aria-hidden />
            </Link>
          </Button>
        </div>

        <ConfiguratorMock L={L} />
      </div>

      {/* Option catalogue */}
      <div className="mt-14 md:mt-20">
        <SectionHeader
          eyebrow={L("تصميم الكابينة", "Cabin Design")}
          title={L("صمم كابينة الأسانسير بالمواصفات المطلوبة", "Design Your Elevator Cabin with Custom Specifications")}
          description={L(
            "أداة تصميم تفاعلية تتيح لك اختيار جميع مكونات كابينة المصعد - من خامات الجدران والأرضيات إلى الإضاءة وأزرار التحكم. احصل على تقدير فوري للتكلفة وقائمة مواد تفصيلية.",
            "Interactive design tool that lets you choose all elevator cabin components - from wall materials and flooring to lighting and control buttons. Get instant cost estimates and detailed material lists."
          )}
        />
        <div className="mt-8 grid gap-4 md:grid-cols-3 md:gap-6">
          {options.map((option) => (
            <Card key={option.title} className="h-full p-5 md:p-6">
              <span className="flex size-11 items-center justify-center rounded bg-accent">
                <option.icon className="size-5 text-primary" aria-hidden />
              </span>
              <h4 className="mt-4 text-h3 text-foreground">{option.title}</h4>
              <ul className="mt-4 space-y-2">
                {option.items.map((item) => (
                  <li key={item} className="flex items-center gap-2 text-small text-muted-foreground">
                    <Check className="size-4 shrink-0 text-success" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>

        <div className="mt-10 text-center">
          <p className="text-small text-muted-foreground">
            {L("متوافق مع جميع الماركات العالمية:", "Compatible with all major brands:")}
          </p>
          <ul className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-2 text-small font-semibold text-muted-foreground">
            {BRANDS.map((brand) => (
              <li key={brand}>{brand}</li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/** Static, decorative preview of the configurator (not interactive). */
function ConfiguratorMock({ L }: { L: (ar: string, en: string) => string }) {
  const swatches = [
    { swatch: "bg-muted", selected: true },
    { swatch: "bg-secondary", selected: false },
    { swatch: "bg-surface", selected: false },
  ];
  const floors = [
    { name: L("جرانيت", "Granite"), selected: false },
    { name: "PVC", selected: true },
  ];
  const summary = [
    { label: L("النوع", "Type"), value: L("ركاب", "Passenger") },
    { label: L("الحمولة", "Capacity"), value: L("6 أشخاص", "6 Persons") },
  ];

  return (
    <Card className="mx-auto w-full max-w-lg overflow-hidden" aria-hidden>
      <div className="flex items-center justify-between gap-3 border-b border-border bg-accent px-5 py-4 md:px-6">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded bg-primary/10">
            <Settings className="size-5 text-primary" />
          </span>
          <span className="text-body font-semibold text-foreground">{L("مصمم الكابينة", "Cabin Configurator")}</span>
        </div>
        <Badge variant="outline" className="bg-card">
          {L("خطوة 2 من 4", "Step 2 of 4")}
        </Badge>
      </div>
      <div className="space-y-5 p-5 md:p-6">
        <div className="space-y-3">
          <MockLabel text={L("خامة الجدران", "Wall Material")} />
          <div className="grid grid-cols-3 gap-3">
            {swatches.map((mat, idx) => (
              <div
                key={idx}
                className={cn(
                  "relative h-14 rounded border",
                  mat.swatch,
                  mat.selected ? "border-primary ring-2 ring-primary/30" : "border-border opacity-70"
                )}
              >
                {mat.selected && (
                  <span className="absolute -top-1.5 -end-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-3" />
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <MockLabel text={L("الأرضية", "Flooring")} />
          <div className="space-y-2">
            {floors.map((floor) => (
              <div
                key={floor.name}
                className={cn(
                  "flex items-center justify-between rounded border p-3",
                  floor.selected ? "border-primary bg-accent" : "border-border bg-surface"
                )}
              >
                <span className={cn("text-small font-medium", floor.selected ? "text-primary" : "text-muted-foreground")}>
                  {floor.name}
                </span>
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full border-2",
                    floor.selected ? "border-primary bg-primary" : "border-border"
                  )}
                >
                  {floor.selected && <span className="size-2 rounded-full bg-primary-foreground" />}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 rounded-md border border-border bg-surface p-4 md:p-5">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded bg-accent">
              <Sparkles className="size-4 text-primary" />
            </span>
            <span className="text-body font-semibold text-foreground">{L("ملخص التصميم", "Summary")}</span>
          </div>
          <div className="space-y-2">
            {summary.map((item) => (
              <div key={item.label} className="flex justify-between border-b border-border py-2 text-small last:border-0">
                <span className="text-muted-foreground">{item.label}</span>
                <span className="font-medium text-foreground">{item.value}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-dashed border-border pt-3">
            <span className="text-small font-semibold text-foreground">{L("التقدير", "Estimated")}</span>
            <div className="text-end">
              <div className="text-h3 text-primary">--,--</div>
              <div className="text-caption text-muted-foreground">{L("ج.م", "EGP")}</div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

function MockLabel({ text }: { text: string }) {
  return (
    <span className="flex items-center gap-2 text-caption font-semibold text-muted-foreground">
      <span className="h-3 w-1 rounded-full bg-primary" />
      {text}
    </span>
  );
}
