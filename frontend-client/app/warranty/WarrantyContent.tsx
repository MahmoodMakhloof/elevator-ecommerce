"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import {
  ShieldCheck,
  RotateCcw,
  Handshake,
  BadgeCheck,
  Check,
  X,
  AlertTriangle,
  PackageX,
  FileText,
  MessageSquare,
  ArrowRight,
  ShoppingCart,
} from "lucide-react";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

export function WarrantyContent() {
  const { t, locale, dir } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const covered = [
    {
      icon: BadgeCheck,
      title: L("ضمان الأصالة", "Authenticity guarantee"),
      description: L(
        "كل القطع المعروضة على المنصّة بتيجي من موردين معتمدين تم فحصهم والتحقق منهم. لو وصلتك قطعة غير أصلية أو مختلفة عن الوصف، بنرجّع لك فلوسك بالكامل.",
        "Every part listed on the platform comes from certified suppliers who have been vetted and verified. If you receive a non-genuine part or one different from its description, you get a full refund."
      ),
    },
    {
      icon: RotateCcw,
      title: L("إرجاع خلال ١٤ يوم", "Returns within 14 days"),
      description: L(
        "تقدر تطلب إرجاع أي قطعة خلال ١٤ يوم من تاريخ الاستلام لو كانت معيوبة، تالفة، أو غير مطابقة للمواصفات المعلنة.",
        "You can request a return of any part within 14 days of delivery if it is defective, damaged, or not matching the listed specifications."
      ),
    },
    {
      icon: PackageX,
      title: L("الاستبدال", "Exchanges"),
      description: L(
        "لو القطعة سليمة بس مش مناسبة لاحتياجك (مقاس أو موديل مختلف)، تقدر تطلب استبدالها خلال نفس المدة بشرط تكون بحالتها الأصلية وبغلافها.",
        "If the part is intact but not the right fit (wrong size or model), you can request an exchange within the same window, provided it is in its original condition and packaging."
      ),
    },
    {
      icon: Handshake,
      title: L("وساطة المنصّة في النزاعات", "Platform-mediated disputes"),
      description: L(
        "في أي خلاف مع المورد — تأخير، قطعة ناقصة، جودة مختلفة — مونترا هي اللي بتتدخل وتحلّ الموضوع نيابة عنك. مش محتاج تتعامل مع المورّد مباشرة أبداً.",
        "In any disagreement with a supplier — delays, missing parts, quality issues — Montra steps in and resolves it on your behalf. You never have to deal with the supplier directly."
      ),
    },
  ];

  const notCovered = [
    L(
      "أي صفقة بتتم خارج المنصّة — لو اشتريت من المورد مباشرة (تليفون، واتساب، زيارة) بتفقد كل الحماية والضمانات نهائياً.",
      "Any deal made off-platform — if you buy directly from the supplier (phone, WhatsApp, in person) you lose all protection and guarantees entirely."
    ),
    L(
      "التلف الناتج عن سوء التركيب أو الاستخدام الخاطئ بعد الاستلام.",
      "Damage caused by improper installation or misuse after delivery."
    ),
    L(
      "القطع اللي اتفتحت أو اتركّبت أو اتعدّل عليها (ما عدا حالات العيوب المصنعية).",
      "Parts that have been opened, installed, or modified (except in cases of manufacturing defects)."
    ),
    L(
      "طلبات الإرجاع بعد مرور ١٤ يوم من تاريخ الاستلام.",
      "Return requests submitted more than 14 days after delivery."
    ),
  ];

  const steps = [
    {
      icon: FileText,
      title: L("افتح طلبك", "Open your order"),
      description: L(
        "روح لصفحة «طلباتي» واختار الطلب اللي فيه المشكلة.",
        "Go to “My orders” and select the order with the issue."
      ),
    },
    {
      icon: RotateCcw,
      title: L("اطلب إرجاع أو استبدال", "Request a return or exchange"),
      description: L(
        "اضغط «طلب إرجاع»، اختار القطعة والسبب، وارفع صور لو متاح — كل ده خلال ١٤ يوم من الاستلام.",
        "Click “Request return”, choose the part and reason, and upload photos if available — all within 14 days of delivery."
      ),
    },
    {
      icon: Handshake,
      title: L("مونترا تتولى الباقي", "Montra handles the rest"),
      description: L(
        "فريقنا بيراجع الطلب، يتواصل مع المورد نيابة عنك، ويرجّع لك فلوسك أو يستبدل القطعة.",
        "Our team reviews the request, deals with the supplier on your behalf, and refunds you or replaces the part."
      ),
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden pb-20" dir={dir}>
      {/* HERO */}
      <section className="relative overflow-hidden bg-ink pb-20 pt-20 text-ink-foreground md:pb-24 md:pt-24">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div className="container relative z-10 mx-auto px-4 md:px-6">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <Badge variant="electric" className="bg-electric/15">
              <ShieldCheck className="size-3.5" />
              {t.guarantee.badge}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
              {t.guarantee.title}
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "كل طلب بيتم من خلال مونترا محمي بالكامل: إرجاع واستبدال خلال ١٤ يوم، ضمان الأصالة، ووساطة كاملة في أي نزاع — من غير ما تتعامل مع المورّد مباشرة.",
                "Every order placed through Montra is fully protected: 14-day returns and exchanges, authenticity guarantee, and full mediation in any dispute — without ever dealing with the supplier directly."
              )}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {[
                t.guarantee.compactReturns,
                t.guarantee.compactAuthenticity,
                t.guarantee.compactMediation,
              ].map((label) => (
                <Badge key={label} variant="success" className="px-3 py-1.5">
                  <Check className="size-3" />
                  {label}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto mt-16 space-y-20 px-4 md:px-6">
        {/* WHAT'S COVERED */}
        <section>
          <motion.div {...fadeUp} className="mb-10">
            <SectionHeader
              align="center"
              className="mx-auto max-w-2xl"
              eyebrow={L("التغطية", "Coverage")}
              title={L("إيه اللي بيغطيه الضمان؟", "What does the guarantee cover?")}
              description={L(
                "أربع طبقات حماية لكل طلب بيتم من خلال المنصّة.",
                "Four layers of protection for every order placed through the platform."
              )}
            />
          </motion.div>
          <div className="grid gap-6 md:grid-cols-2">
            {covered.map((item, idx) => (
              <motion.div
                key={idx}
                {...fadeUp}
                transition={{ delay: idx * 0.04, duration: 0.4, ease: "easeOut" }}
              >
                <Card className="hover-lift h-full">
                  <CardContent className="space-y-4 p-6">
                    <div className="flex size-11 items-center justify-center rounded-lg bg-success-soft">
                      <item.icon className="size-5 text-success" />
                    </div>
                    <h3 className="text-lg font-semibold tracking-tight">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* WHAT'S NOT COVERED */}
        <section className="mx-auto max-w-4xl">
          <motion.div {...fadeUp}>
            <Card className="border-destructive/30">
              <CardContent className="p-6 sm:p-8">
                <div className="mb-6 flex items-start gap-4">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-destructive-soft">
                    <AlertTriangle className="size-5 text-destructive" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight md:text-2xl">
                      {L("إيه اللي مش مشمول؟", "What is NOT covered?")}
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {t.guarantee.onPlatformOnly}
                    </p>
                  </div>
                </div>
                <ul className="space-y-3">
                  {notCovered.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4"
                    >
                      <X className="mt-0.5 size-4 shrink-0 text-destructive" />
                      <span
                        className={`text-sm leading-relaxed ${
                          idx === 0 ? "font-semibold text-foreground" : "text-muted-foreground"
                        }`}
                      >
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex items-start gap-2 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span className="leading-relaxed">
                    {L(
                      "خليك دايماً جوّه المنصّة: الشراء خارج مونترا يعني لا إرجاع، لا ضمان أصالة، ولا حد يقف جنبك لو حصل نزاع.",
                      "Always stay on-platform: buying outside Montra means no returns, no authenticity guarantee, and no one on your side if a dispute happens."
                    )}
                  </span>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </section>

        {/* HOW TO OPEN A RETURN / DISPUTE */}
        <section>
          <motion.div {...fadeUp} className="mb-10">
            <SectionHeader
              align="center"
              className="mx-auto max-w-2xl"
              eyebrow={L("الخطوات", "Steps")}
              title={L(
                "إزاي تفتح طلب إرجاع أو نزاع؟",
                "How to open a return or dispute"
              )}
              description={L(
                "ثلاث خطوات بسيطة — ومونترا بتتولى التواصل مع المورد بالكامل.",
                "Three simple steps — Montra handles all communication with the supplier."
              )}
            />
          </motion.div>
          <div className="grid gap-6 md:grid-cols-3">
            {steps.map((step, idx) => (
              <motion.div
                key={idx}
                {...fadeUp}
                transition={{ delay: idx * 0.04, duration: 0.4, ease: "easeOut" }}
              >
                <Card className="hover-lift h-full">
                  <CardContent className="p-6">
                    <div className="mb-4 flex items-center justify-between">
                      <div className="flex size-11 items-center justify-center rounded-lg bg-accent">
                        <step.icon className="size-5 text-primary" />
                      </div>
                      <span className="text-2xl font-semibold tracking-tight text-muted-foreground/40">
                        0{idx + 1}
                      </span>
                    </div>
                    <h3 className="font-semibold tracking-tight">{step.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      {step.description}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
          <motion.div {...fadeUp} className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
            <Button size="lg" variant="electric" asChild>
              <Link href="/orders">
                {L("روح لطلباتي", "Go to my orders")}
                <ArrowRight className="size-5 rtl:rotate-180" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/support">
                <MessageSquare className="size-5" />
                {L("تواصل مع الدعم", "Contact support")}
              </Link>
            </Button>
          </motion.div>
        </section>

        {/* FINAL CTA */}
        <section className="mx-auto max-w-6xl">
          <motion.div
            {...fadeUp}
            className="relative overflow-hidden rounded-xl border border-primary/20 bg-accent px-6 py-14 text-center"
          >
            <div className="bg-dot-field absolute inset-0" />
            <div className="relative mx-auto max-w-2xl space-y-6">
              <div className="flex justify-center">
                <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-card">
                  <ShieldCheck className="size-6 text-primary" />
                </div>
              </div>
              <h2 className="text-2xl font-semibold leading-tight tracking-tight md:text-3xl">
                {L("اشتري وأنت مطمّن", "Buy with confidence")}
              </h2>
              <p className="mx-auto max-w-xl leading-relaxed text-muted-foreground">
                {L(
                  "كل طلب من خلال مونترا محمي بضمان كامل. ابدأ التسوق دلوقتي.",
                  "Every order through Montra is fully protected. Start shopping now."
                )}
              </p>
              <Button size="lg" variant="electric" asChild>
                <Link href="/items">
                  <ShoppingCart className="size-5" />
                  {L("تصفح المنتجات", "Browse products")}
                </Link>
              </Button>
            </div>
          </motion.div>
        </section>
      </div>
    </div>
  );
}
