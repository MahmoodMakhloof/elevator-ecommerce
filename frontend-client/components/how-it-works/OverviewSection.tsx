"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, Building2, PackageCheck, UserRound, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import { INTENT_TILES, pick } from "@/lib/navigation/site-nav";
import { FlowDiagram, type FlowStep } from "./FlowDiagram";
import { ANCHOR_SCROLL_MARGIN } from "./HowItWorksNav";

const SERVICE_HREFS = ["/services/installation", "/services/maintenance"] as const;

/** #overview — the big picture: who does what, in order, with Montra as the hub. */
export function OverviewSection() {
  const { locale, dir } = useI18n();
  const isRTL = dir === "rtl";
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const steps: FlowStep[] = [
    { icon: UserRound, title: L("أنت", "You"), sub: L("قُل لنا اللي محتاجه", "Tell us what you need") },
    {
      icon: Building2,
      title: L("منصة مونترا", "Montra Marketplace"),
      sub: L("قارن · ادفع · تابع في مكان واحد", "Compare · pay · track, one place"),
      highlight: true,
    },
    { icon: BadgeCheck, title: L("موردون معتمدون", "Vetted suppliers"), sub: L("يتنافسون لتنفيذ طلبك", "Compete to fulfil your order") },
    { icon: PackageCheck, title: L("يصل إليك", "Delivered to you"), sub: L("موثّق وبضمان", "Documented, with warranty"), tone: "success" },
  ];

  const services = SERVICE_HREFS.map((href) => ({
    href,
    label: pick(INTENT_TILES.find((tile) => tile.href === href)?.label ?? { ar: "", en: "" }, locale),
  }));

  return (
    <Section id="overview" className={ANCHOR_SCROLL_MARGIN}>
      <SectionHeader
        eyebrow={L("كيف تعمل المنصة", "How Montra Works")}
        title={L(
          "اطلب أونلاين، وإحنا نتولّى الباقي — من اختيار المورد لحد التوصيل",
          "Order online and we handle the rest — from choosing the supplier to delivery"
        )}
        description={L(
          "مونترا شركة مصاعد متكاملة: بنركّب المصاعد ونصونها، وبنوفّر الكبائن وقطع الغيار الأصلية. ولما تطلب أونلاين — قطعة غيار، أو مشروع كامل، أو كابينة — الرحلة دايماً واضحة من أول طلبك لحد ما يوصلك.",
          "Montra is a complete elevator company: we install and maintain elevators and supply cabins and genuine spare parts. Whatever you order online — a part, a full project or a cabin — the journey is the same clear path, from your request to your door."
        )}
      />

      <div className="mt-8 rounded-lg border border-primary/20 bg-accent p-4 md:mt-10 md:p-8">
        <FlowDiagram steps={steps} isRTL={isRTL} />
      </div>

      {/* Installation and maintenance are booked as a visit, not bought from the cart. */}
      <Card className="mt-6 flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between md:p-6">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded bg-accent text-primary">
            <Wrench className="size-5" aria-hidden />
          </span>
          <div>
            <h3 className="text-h3 text-foreground">
              {L("محتاج تركيب مصعد جديد أو صيانة؟", "Need a new elevator or maintenance?")}
            </h3>
            <p className="mt-1 text-small text-muted-foreground">
              {L(
                "دي خدمات بتتحجز كزيارة فني أو معاينة في الموقع، مش من السلة — كل التفاصيل في صفحة كل خدمة.",
                "These are booked as a technician visit or site survey, not through the cart — each service page has the details."
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row md:shrink-0">
          {services.map((s) => (
            <Button key={s.href} asChild size="touch" variant="outline">
              <Link href={s.href}>
                {s.label}
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
              </Link>
            </Button>
          ))}
        </div>
      </Card>
    </Section>
  );
}
