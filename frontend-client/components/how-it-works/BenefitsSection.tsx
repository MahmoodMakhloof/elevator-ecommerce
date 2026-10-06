"use client";

import { Check, Clock, MessageSquare, Package, Shield, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";

const BRANDS = ["OTIS", "Schindler", "KONE", "Mitsubishi", "ThyssenKrupp", "Fujitec", "Sigma", "Hyundai"];

/** Why Montra: the four benefits, then maintenance services and supported brands. */
export function BenefitsSection() {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const benefits = [
    {
      icon: Clock,
      title: t.howItWorks.benefit1.title,
      description: L("كل اللي مصعدك محتاجه في مكان واحد", "Everything your elevator needs, in one place"),
    },
    {
      icon: TrendingUp,
      title: L("سعر نهائي واضح", "One clear final price"),
      description: L("سعر واحد من مونترا، من غير مفاجآت", "One price from Montra, no surprises"),
    },
    {
      icon: Shield,
      title: L("ضمان مكتوب", "Written warranty"),
      description: L(
        "قطع أصلية من شبكة موردين ومصنّعين معتمدين، ومونترا مسؤولة عن الجودة",
        "Genuine parts from a vetted network of suppliers and manufacturers — Montra answers for quality"
      ),
    },
    { icon: MessageSquare, title: t.howItWorks.benefit4.title, description: t.howItWorks.benefit4.description },
  ];

  const maintenance = [
    L("صيانة دورية للمصاعد", "Periodic elevator maintenance"),
    L("فحص أنظمة السلامة", "Safety system inspection"),
    L("تغيير الكابلات والحبال", "Cable and rope replacement"),
    L("صيانة المحركات", "Motor maintenance"),
    L("تحديث لوحات التحكم", "Control panel updates"),
  ];

  return (
    <Section tone="surface">
      <SectionHeader
        eyebrow={L("المزايا", "Benefits")}
        title={L("ليه مونترا؟", "Why Montra?")}
        description={L(
          "اكتشف ليه آلاف العملاء بيختارونا لكل احتياجات مصاعدهم",
          "Discover why thousands choose us for everything their elevators need"
        )}
      />
      <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        {benefits.map((benefit) => (
          <li key={benefit.title}>
            <Card className="h-full p-5 md:p-6">
              <span className="flex size-11 items-center justify-center rounded bg-accent">
                <benefit.icon className="size-5 text-primary" aria-hidden />
              </span>
              <h3 className="mt-4 text-h3 text-foreground">{benefit.title}</h3>
              <p className="mt-2 text-small text-muted-foreground">{benefit.description}</p>
            </Card>
          </li>
        ))}
      </ul>

      <div className="mt-14 md:mt-20">
        <SectionHeader
          eyebrow={L("لماذا نحن", "Why Us")}
          title={L("جهة واحدة لكل اللي مصعدك محتاجه", "One company for everything your elevator needs")}
          description={L(
            "تركيب وصيانة وكبائن، وقطع غيار أصلية من شبكة مونترا المعتمدة — لأصحاب العقارات والشركات في مصر. جودة مضمونة، أسعار واضحة، وخدمة عملاء متميزة.",
            "Installation, maintenance and cabins, plus genuine spare parts from Montra's certified network — for building owners and companies across Egypt. Guaranteed quality, clear prices and excellent customer service."
          )}
        />
        <div className="mt-8 grid gap-4 md:grid-cols-2 md:gap-6">
          <Card className="h-full p-5 md:p-6">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded bg-accent">
                <Shield className="size-5 text-primary" aria-hidden />
              </span>
              <h3 className="text-h3 text-foreground">{L("خدمات الصيانة", "Maintenance Services")}</h3>
            </div>
            <ul className="mt-4 space-y-3">
              {maintenance.map((item) => (
                <li key={item} className="flex items-center gap-2 text-small text-muted-foreground">
                  <Check className="size-4 shrink-0 text-success" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="h-full p-5 md:p-6">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded bg-accent">
                <Package className="size-5 text-primary" aria-hidden />
              </span>
              <h3 className="text-h3 text-foreground">{L("الماركات المدعومة", "Supported Brands")}</h3>
            </div>
            <p className="mt-4 text-small text-muted-foreground">
              {L(
                "نوفر قطع غيار أصلية ومتوافقة لجميع الماركات العالمية:",
                "We supply original and compatible spare parts for all major brands:"
              )}
            </p>
            <ul className="mt-4 grid grid-cols-2 gap-3">
              {BRANDS.map((brand) => (
                <li
                  key={brand}
                  className="flex items-center justify-center rounded border border-border bg-surface p-3 text-small font-semibold text-foreground"
                >
                  {brand}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </Section>
  );
}
