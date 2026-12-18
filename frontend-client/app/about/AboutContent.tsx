"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import { useManagedMarket } from "@/components/providers/site-config-provider";
import {
  Building2, ShieldCheck, Cog, MapPin, MessageSquare, FileText,
  CheckCircle2, Users, Factory, ArrowRight,
} from "lucide-react";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

const managedAbout = {
  ar: (a: { story: object; buyers: object }) => ({
    description: "مونترا تجمع أصحاب المصاعد بالتجار والفنيين والشركات والمصانع الموثّقين في بلدهم: تطلب ما تحتاجه فتختار مونترا لك أفضل عرض وتتابع طلبك حتى التسليم، بلا رسوم خدمة على العميل.",
    story: {
      ...a.story,
      p2: "أنشئت مونترا لتجمع الطرفين في مكان واحد. يكتب العميل طلبه مرة واحدة، فتصل عروض موثّقة بأسعارها، وتختار مونترا الأنسب وتتابع الطلب حتى التسليم. نحن لا نركّب ولا نصون ولا نتقاضى رسوم خدمة من العميل، بل نوصّل الطلب إلى الجهة المناسبة ونوثّقها ونتابع التنفيذ.",
    },
    buyers: { ...a.buyers, point3: "تقييمات حقيقية بعد التعامل، وبياناتك محمية لدى مونترا، وحماية لطلبات المتجر" },
  }),
  en: (a: { story: object; buyers: object }) => ({
    description: "Montra connects lift owners with verified traders, technicians, companies and factories in their own country: ask for what you need, and Montra picks the best offer for you and follows your order until delivery, with no service fee for customers.",
    story: {
      ...a.story,
      p2: "Montra puts both sides in one place. A customer writes the request once, verified offers arrive with their prices, and Montra picks the best fit and follows the order until delivery. We do not install, maintain or charge customers a service fee; we route the request, verify the other side and follow the work.",
    },
    buyers: { ...a.buyers, point3: "Real ratings after dealing, your details kept private by Montra, and protection for store orders" },
  }),
};

export function AboutContent() {
  const { t: base, dir, locale } = useI18n();
  // Managed market: Montra picks the offer and follows the order; no promise of a direct deal or a revealed number.
  const managed = useManagedMarket();
  const t = managed ? { ...base, about: { ...base.about, ...managedAbout[locale === "en" ? "en" : "ar"](base.about) } } : base;

  const values = [
    { icon: ShieldCheck, ...t.about.values.trust },
    { icon: Cog, ...t.about.values.quality },
    { icon: MapPin, ...t.about.values.region },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden pb-20" dir={dir}>
      {/* HERO — same ink treatment as how-it-works */}
      <section className="relative overflow-hidden bg-ink pb-20 pt-20 text-ink-foreground md:pb-24 md:pt-24">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div className="container relative z-10 mx-auto px-3 md:px-6">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <Badge variant="electric" className="bg-electric/15">
              <Building2 className="size-3.5" />
              {t.about.badge}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{t.about.title}</h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {t.about.description}
            </p>
          </div>
        </div>
      </section>

      {/* STORY */}
      <section className="container mx-auto px-3 py-7 md:px-6 md:py-14">
        <motion.div {...fadeUp} className="mx-auto max-w-3xl">
          <SectionHeader align="center" eyebrow={t.about.story.eyebrow} title={t.about.story.title} />
          <div className="mt-6 space-y-4 text-base leading-relaxed text-muted-foreground">
            <p>{t.about.story.p1}</p>
            <p>{t.about.story.p2}</p>
          </div>
        </motion.div>
      </section>

      {/* MISSION band */}
      <section className="border-y border-border bg-surface py-7 md:py-14">
        <motion.div {...fadeUp} className="container mx-auto max-w-3xl px-3 text-center md:px-6">
          <SectionHeader align="center" eyebrow={t.about.mission.eyebrow} title={t.about.mission.title} description={t.about.mission.description} />
        </motion.div>
      </section>

      {/* BUYERS / SUPPLIERS two-up */}
      <section className="container mx-auto grid grid-cols-1 gap-4 px-3 py-7 md:grid-cols-2 md:px-6 md:py-14">
        {[
          { icon: Users, title: t.about.buyers.title, points: [t.about.buyers.point1, t.about.buyers.point2, t.about.buyers.point3] },
          {
            icon: Factory,
            title: t.about.suppliers.title,
            points: [t.about.suppliers.point1, t.about.suppliers.point2, t.about.suppliers.point3],
            cta: { href: "/join", label: t.about.suppliers.cta },
          },
        ].map((side: { icon: typeof Users; title: string; points: string[]; cta?: { href: string; label: string } }) => {
          const Icon = side.icon;
          return (
            <motion.div key={side.title} {...fadeUp}>
              <Card className="h-full">
                <CardContent className="space-y-4 p-4">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-accent text-primary"><Icon className="h-5 w-5" /></span>
                  <h3 className="text-lg font-semibold">{side.title}</h3>
                  <ul className="space-y-2.5">
                    {side.points.map((p) => (
                      <li key={p} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        {p}
                      </li>
                    ))}
                  </ul>
                  {side.cta && (
                    <Button asChild variant="outline" className="mt-2">
                      <Link href={side.cta.href}>
                        {side.cta.label}
                        <ArrowRight className="rtl:rotate-180" aria-hidden />
                      </Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </section>

      {/* VALUES */}
      <section className="border-y border-border bg-surface py-7 md:py-14">
        <div className="container mx-auto px-3 md:px-6">
          <motion.div {...fadeUp} className="mb-6">
            <SectionHeader align="center" eyebrow={t.about.values.eyebrow} title={t.about.values.title} />
          </motion.div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {values.map((v) => {
              const Icon = v.icon;
              return (
                <motion.div key={v.title} {...fadeUp}>
                  <Card className="h-full text-center">
                    <CardContent className="space-y-3 p-4">
                      <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-accent text-primary"><Icon className="h-5 w-5" /></span>
                      <h3 className="font-semibold">{v.title}</h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">{v.description}</p>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container mx-auto px-3 py-7 md:px-6 md:py-14">
        <motion.div {...fadeUp} className="rounded-xl bg-ink px-6 py-8 text-center text-ink-foreground md:py-11">
          <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{t.about.cta.title}</h2>
          <p className="mx-auto mt-3 max-w-xl text-ink-foreground/75">{t.about.cta.description}</p>
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" variant="electric">
              <Link href="/market"><MessageSquare className="h-5 w-5" />{t.about.cta.browse}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-ink-foreground/25 bg-ink-foreground/5 text-ink-foreground hover:bg-ink-foreground/10">
              <Link href="/contact"><FileText className="h-5 w-5" />{t.about.cta.contact}</Link>
            </Button>
          </div>
        </motion.div>
      </section>
    </div>
  );
}
