"use client";

import Link from "next/link";
import {
  CheckCircle2,
  CreditCard,
  Package,
  PackageCheck,
  Receipt,
  Search,
  ShieldCheck,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import { FlowDiagram, type FlowStep } from "./FlowDiagram";
import { ANCHOR_SCROLL_MARGIN } from "./HowItWorksNav";

/** #buy — path 1: direct catalog purchase, then the spare-parts detail. */
export function BuySection() {
  const { t, locale, dir } = useI18n();
  const isRTL = dir === "rtl";
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const steps: FlowStep[] = [
    { icon: Search, title: L("تصفّح وأضف للسلة", "Browse & add to cart"), sub: L("ابحث في الكتالوج", "Search the catalog") },
    { icon: CreditCard, title: L("أكمل الطلب وادفع", "Checkout & pay"), sub: L("دفع آمن", "Secure payment") },
    {
      icon: PackageCheck,
      title: L("مونترا بتجهّز طلبك", "Montra prepares your order"),
      sub: L("قطع أصلية بضمان مكتوب", "Genuine parts, written warranty"),
      highlight: true,
    },
    { icon: Truck, title: L("تابع كل شحنة", "Track each shipment"), sub: L("حالة مباشرة", "Live status") },
    { icon: CheckCircle2, title: L("تم التوصيل", "Delivered & confirmed"), sub: L("بتأكيد الاستلام", "Signed off"), tone: "success" },
  ];

  const families = [
    { title: L("محركات الجر والرفع", "Traction & Hoisting Motors"), desc: L("محركات VVVF، محركات تيار مستمر، علب تروس", "VVVF motors, DC motors, gearboxes") },
    { title: L("أنظمة التحكم والسلامة", "Control & Safety Systems"), desc: L("لوحات تحكم، حساسات، أجهزة السلامة", "Control panels, sensors, safety devices") },
    { title: L("الأبواب والكابينة", "Doors & Cabin Parts"), desc: L("أبواب أوتوماتيك، أرضيات، إضاءة LED", "Automatic doors, flooring, LED lighting") },
  ];

  const highlights = [
    { icon: Package, title: L("قطع أصلية ومتوافقة", "Genuine & compatible"), desc: L("لكل الماركات العالمية", "For every major brand") },
    { icon: Receipt, title: L("سعر نهائي واحد", "One final price"), desc: L("واضح من مونترا، من غير مفاجآت", "Clear, from Montra — no surprises") },
    { icon: ShieldCheck, title: L("ضمان مكتوب", "Written warranty"), desc: L("على كل قطعة من مونترا", "On every part from Montra") },
    { icon: Truck, title: L("توصيل لكل المحافظات", "Delivery nationwide"), desc: L("ومتابعة لحد الاستلام", "Tracked to your door") },
  ];

  return (
    <Section id="buy" tone="surface" className={ANCHOR_SCROLL_MARGIN}>
      <SectionHeader
        eyebrow={t.howItWorks.option1.whenToUse}
        title={t.howItWorks.option1.title}
        description={L(
          "تصفّح كتالوج قطع الغيار زي أي متجر أونلاين، ضيف اللي محتاجه للسلة واطلب — ومونترا بتجهّز طلبك كله وتوصّله لحد عندك.",
          "Browse the spare-parts catalog like any online store, add what you need to the cart and order — Montra prepares your whole order and delivers it to your door."
        )}
      />

      <FlowDiagram steps={steps} isRTL={isRTL} className="mt-8 md:mt-10" />

      <div className="mt-6">
        <Button asChild size="touch" className="w-full sm:w-auto">
          <Link href="/items">
            <ShoppingCart className="size-5" aria-hidden />
            {t.howItWorks.startShopping}
          </Link>
        </Button>
      </div>

      {/* Spare-parts detail */}
      <div className="mt-14 grid items-start gap-8 md:mt-20 md:grid-cols-2 md:gap-10">
        <div className="max-w-[68ch] space-y-5">
          <div className="space-y-3">
            <Badge variant="outline">{L("التسوق المباشر", "Direct Shopping")}</Badge>
            <h3 className="text-h3 text-foreground">
              {L("قطع غيار الأسانسير جاهزة للشراء الفوري", "Elevator Spare Parts Ready for Immediate Purchase")}
            </h3>
          </div>
          <p className="text-body text-muted-foreground">
            {L(
              "تصفح كتالوج شامل يضم آلاف قطع غيار المصاعد والأسانسيرات من شبكة مونترا المعتمدة. ابحث عن القطعة المطلوبة بالاسم أو الكود، شوف سعرها النهائي الواضح من مونترا، واطلب مباشرة بضغطة زر.",
              "Browse a comprehensive catalog of thousands of elevator and lift spare parts from Montra's certified network. Search for parts by name or code, see Montra's clear final price, and order directly with one click."
            )}
          </p>
          <ul className="space-y-4">
            {families.map((item) => (
              <li key={item.title} className="flex gap-3">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                <div>
                  <h4 className="text-body font-semibold text-foreground">{item.title}</h4>
                  <p className="text-small text-muted-foreground">{item.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <ul className="grid grid-cols-2 gap-3 md:gap-4">
          {highlights.map((item) => (
            <li key={item.title}>
              <Card className="h-full p-4 md:p-5">
                <span className="flex size-10 items-center justify-center rounded bg-accent">
                  <item.icon className="size-5 text-primary" aria-hidden />
                </span>
                <h4 className="mt-3 text-small font-semibold text-foreground">{item.title}</h4>
                <p className="mt-1 text-caption text-muted-foreground">{item.desc}</p>
              </Card>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
