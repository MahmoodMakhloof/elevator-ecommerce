"use client";

import Link from "next/link";
import { Boxes, MousePointerClick, Palette, DoorOpen, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";

export default function DesignCabinLandingPage() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const steps = [
    {
      icon: Boxes,
      title: L("اختر المُصنّع", "Pick a manufacturer"),
      desc: L("تصفّح مصنّعي الكبائن واختر من يناسبك.", "Browse cabin manufacturers and choose one."),
    },
    {
      icon: MousePointerClick,
      title: L("صمّم بصريًا", "Design visually"),
      desc: L("حدد الأبعاد ومواضع الأبواب بالنقر.", "Set dimensions and place doors by clicking."),
    },
    {
      icon: Palette,
      title: L("اختر الخامات", "Choose materials"),
      desc: L("خشب، ستانلس، ورخام الأرضية (الرخامة).", "Wood, stainless, and the marble floor (الرخامة)."),
    },
    {
      icon: DoorOpen,
      title: L("أرسل الطلب", "Submit your order"),
      desc: L("بسعر فوري من المُصنّع المختار.", "With a live price from the chosen manufacturer."),
    },
  ];

  return (
    <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="rounded-xl border border-border bg-gradient-to-br from-primary/5 via-card to-card p-8 md:p-12">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Boxes className="size-3.5" />
          {L("صمّم كابينتك", "Design your cabin")}
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          {L("صمّم كابينة مصعدك بنفسك", "Design your elevator cabin")}
        </h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          {L(
            "اختر الأبعاد ومواضع الأبواب والخامات ورخام الأرضية، وشاهد الكابينة تُرسم أمامك مباشرة، ثم أرسلها كطلب مخصص إلى المُصنّع.",
            "Choose dimensions, door placement, materials and the marble floor, watch the cabin draw live, then send it as a custom order to the manufacturer.",
          )}
        </p>
        <div className="mt-6">
          <Button asChild size="lg" variant="electric">
            <Link href="/design-cabin/manufacturer">
              {L("ابدأ التصميم", "Start designing")}
              <ArrowRight className="size-4 rtl:rotate-180" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <Card key={i}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <s.icon className="size-5" />
                </div>
                <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                  {L("خطوة", "Step")} {i + 1}
                </span>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-foreground">{s.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{s.desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
