"use client";

import { useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import {
  ShoppingCart,
  FileText,
  CheckCircle2,
  ArrowRight,
  MessageSquare,
  Clock,
  TrendingUp,
  Shield,
  Package,
  Users,
  Cpu,
  Settings,
  Cog,
  DoorOpen,
  ArrowUp,
  Sparkles,
  Check,
  Boxes,
  Search,
  CreditCard,
  Truck,
  PackageCheck,
  UserRound,
  Building2,
  BadgeCheck,
  ShieldCheck,
  ListChecks,
  Factory,
  HelpCircle,
  MapPin,
  Workflow,
} from "lucide-react";
import { FlowDiagram, type FlowStep } from "@/components/how-it-works/FlowDiagram";
import { AfterYouOrder } from "@/components/how-it-works/AfterYouOrder";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

export default function HowItWorksPage() {
  const { t, locale, dir } = useI18n();
  const isRTL = dir === "rtl";
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  // The i18n provider renders nothing until mounted, so the browser's native
  // anchor scroll misses deep links like /how-it-works#projects. Redo it once
  // the content exists (this page only mounts after the provider opens).
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    document.getElementById(id)?.scrollIntoView();
  }, []);

  const journeys = [
    { id: "overview", icon: Workflow, label: L("نظرة عامة", "Overview") },
    { id: "buy", icon: ShoppingCart, label: L("شراء القطع", "Buy parts") },
    { id: "projects", icon: FileText, label: L("مشروع بقائمة احتياجات", "Project with BOM") },
    { id: "cabin", icon: Boxes, label: L("تصميم كابينة", "Design a cabin") },
    { id: "after", icon: Truck, label: L("بعد الطلب", "After you order") },
  ];

  // The big picture: who does what, in order. Montra is the hub everything
  // flows through. Reused by the FlowDiagram so it reads like the rest.
  const overviewSteps: FlowStep[] = [
    {
      icon: UserRound,
      title: L("أنت", "You"),
      sub: L("قُل لنا ما تحتاجه", "Tell us what you need"),
    },
    {
      icon: Building2,
      title: L("منصة مونترا", "Montra Marketplace"),
      sub: L("اطلب · ادفع · تابع في مكان واحد", "Order · pay · track, one place"),
      highlight: true,
    },
    {
      icon: BadgeCheck,
      title: L("شبكة مونترا المعتمدة", "Montra's vetted network"),
      sub: L("تختار مونترا من ينفّذ طلبك", "Montra picks who fulfils your order"),
    },
    {
      icon: PackageCheck,
      title: L("يصل إليك", "Delivered to you"),
      sub: L("موثّق وبضمان", "Documented, with warranty"),
      tone: "success",
    },
  ];

  // Path 1 — direct catalog purchase.
  const buySteps: FlowStep[] = [
    {
      icon: Search,
      title: L("تصفّح وأضف للسلة", "Browse & add to cart"),
      sub: L("ابحث في الكتالوج", "Search the catalog"),
    },
    {
      icon: CreditCard,
      title: L("أكمل الطلب وادفع", "Checkout & pay"),
      sub: L("دفع آمن", "Secure payment"),
    },
    {
      icon: Cpu,
      title: L("مونترا تختار أفضل مصدر", "Montra picks the best source"),
      sub: L("تلقائياً لكل قطعة", "Automatically, per item"),
      highlight: true,
    },
    {
      icon: Truck,
      title: L("تابع كل شحنة", "Track each shipment"),
      sub: L("حالة مباشرة", "Live status"),
    },
    {
      icon: CheckCircle2,
      title: L("تم التوصيل", "Delivered & confirmed"),
      sub: L("بتأكيد الاستلام", "Signed off"),
      tone: "success",
    },
  ];

  // Path 2 — project / BOM priced as one Montra quotation.
  const projectSteps: FlowStep[] = [
    {
      icon: FileText,
      title: L("أدخل مواصفات المشروع", "Enter project specs"),
      sub: L("الحمولة والأدوار والسرعة", "Capacity, floors, speed"),
    },
    {
      icon: Boxes,
      title: L("قائمة مواد تلقائية", "Auto-BOM built"),
      sub: L("من مواصفاتك، بدون مجهود", "From your specs, no manual work"),
      highlight: true,
    },
    {
      icon: Users,
      title: L("عرض سعر من مونترا", "Montra's quotation"),
      sub: L("سعر واحد للمشروع", "One price for your project"),
    },
    {
      icon: ListChecks,
      title: L("راجع واقبل العرض", "Review & accept"),
      sub: L("أو ارفضه مع ذكر السبب", "Or decline with a reason"),
    },
    {
      icon: CreditCard,
      title: L("أكّد وادفع", "Confirm & pay"),
      sub: L("مقدّم للطلبات الكبيرة", "Deposit for big orders"),
    },
    {
      icon: Truck,
      title: L("تابع حتى التوصيل", "Track to delivery"),
      sub: L("بمستندات كاملة", "Full documentation"),
    },
  ];

  // Path 3 — custom cabin configurator.
  const cabinSteps: FlowStep[] = [
    {
      icon: Settings,
      title: L("صمّم كابينتك", "Configure your cabin"),
      sub: L("المقاس والخامات والأبواب", "Size, materials, doors"),
    },
    {
      icon: Sparkles,
      title: L("تقدير فوري للسعر", "Live price estimate"),
      sub: L("يتحدّث مع كل اختيار", "Updates as you choose"),
      highlight: true,
    },
    {
      icon: ShoppingCart,
      title: L("أكّد الطلب", "Place your order"),
    },
    {
      icon: ShieldCheck,
      title: L("ادفع المقدّم", "Pay the deposit"),
      sub: L("لبدء التصنيع", "Starts manufacturing"),
    },
    {
      icon: Factory,
      title: L("تصنيع حسب الطلب", "Built to your spec"),
    },
    {
      icon: PackageCheck,
      title: L("التوصيل", "Delivered"),
      tone: "success",
    },
  ];

  const benefits = [
    { icon: Clock, title: t.howItWorks.benefit1.title, description: t.howItWorks.benefit1.description },
    { icon: TrendingUp, title: t.howItWorks.benefit2.title, description: t.howItWorks.benefit2.description },
    { icon: Shield, title: t.howItWorks.benefit3.title, description: t.howItWorks.benefit3.description },
    { icon: MessageSquare, title: t.howItWorks.benefit4.title, description: t.howItWorks.benefit4.description },
  ];

  // Editorial centered section header — wraps the shared primitive with entrance motion
  const ExplainerHeader = ({
    eyebrow,
    title,
    description,
  }: {
    eyebrow: string;
    title: string;
    description?: string;
  }) => (
    <motion.div {...fadeUp} className="mb-8">
      <SectionHeader
        align="center"
        className="mx-auto max-w-2xl"
        eyebrow={eyebrow}
        title={title}
        description={description}
      />
    </motion.div>
  );

  return (
    <div className="min-h-screen pb-20" dir={dir}>
      {/* --- HERO --- */}
      <section className="relative overflow-hidden bg-ink pb-24 pt-24 text-ink-foreground md:pb-28 md:pt-28">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-ink/40 to-ink"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -top-32 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-electric/15 blur-3xl"
          aria-hidden
        />
        <div className="container relative z-10 mx-auto px-3 md:px-6">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={{
              hidden: { opacity: 0 },
              visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
            }}
            className="mx-auto max-w-3xl space-y-7 text-center"
          >
            <motion.div
              variants={{ hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } }}
              className="flex justify-center"
            >
              <Badge variant="electric" className="bg-electric/15">
                <Sparkles className="size-3.5" />
                {t.howItWorks.badge}
              </Badge>
            </motion.div>
            <motion.h1
              variants={{ hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } }}
              className="text-4xl font-bold tracking-tight md:text-5xl lg:text-6xl"
            >
              {t.howItWorks.title}
            </motion.h1>
            <motion.p
              variants={{ hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } }}
              className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75"
            >
              {t.howItWorks.description}
            </motion.p>
            <motion.div
              variants={{ hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } }}
              className="flex flex-col justify-center gap-3 pt-4 sm:flex-row"
            >
              <Button size="lg" variant="electric" asChild>
                <Link href="/items">
                  <ShoppingCart className="size-5" />
                  {t.howItWorks.startShopping}
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-ink-foreground/25 bg-ink-foreground/5 text-ink-foreground hover:border-ink-foreground/40 hover:bg-ink-foreground/10"
                asChild
              >
                <Link href="/projects/new">
                  <FileText className="size-5" />
                  {t.howItWorks.createProject}
                </Link>
              </Button>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* --- IN-PAGE JOURNEY NAV --- */}
      <div className="sticky top-[var(--header-h)] z-30 border-b border-border bg-background/80 backdrop-blur-xl">
        <nav className="container mx-auto flex items-center gap-1 overflow-x-auto px-3 py-2 md:px-6">
          {journeys.map((j) => {
            const Icon = j.icon;
            return (
              <a
                key={j.id}
                href={`#${j.id}`}
                className="flex shrink-0 items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Icon className="h-4 w-4" />
                {j.label}
              </a>
            );
          })}
        </nav>
      </div>

      <div className="container mx-auto mt-16 space-y-20 px-3 md:px-6">
        {/* --- OVERVIEW: the big picture --- */}
        <section id="overview" className="mx-auto max-w-6xl scroll-mt-32 md:scroll-mt-40">
          <ExplainerHeader
            eyebrow={L("كيف تعمل المنصة", "How Montra Works")}
            title={L(
              "مونترا توفّر لك ما تحتاجه — أنت تطلب وتدفع وتتابع، ونحن نتولّى الباقي",
              "Montra sources what you need — you order, pay and track; we handle the rest"
            )}
            description={L(
              "مونترا توفّر قطع غيار وكبائن المصاعد في مكان واحد، وهي الطرف الوحيد الذي تتعامل معه. مهما كانت طريقتك في الطلب، الرحلة دائمًا واضحة من أول طلبك حتى يصلك.",
              "Montra brings elevator parts and cabins into one place, and is the only party you deal with. Whichever way you order, the journey is always the same clear path — from your request to your door."
            )}
          />
          <motion.div
            {...fadeUp}
            className="rounded-xl border border-primary/20 bg-accent p-4 md:p-7"
          >
            <FlowDiagram steps={overviewSteps} isRTL={isRTL} />
          </motion.div>
        </section>

        {/* --- METHOD 1: SHOPPING --- */}
        <section id="buy" className="mx-auto max-w-6xl scroll-mt-32 md:scroll-mt-40 space-y-4">
          <motion.div {...fadeUp}>
            <SectionHeader
              align="center"
              className="mx-auto max-w-2xl"
              eyebrow={t.howItWorks.option1.whenToUse}
              title={t.howItWorks.option1.title}
              description={t.howItWorks.option1.description}
            />
          </motion.div>
          <motion.div {...fadeUp}>
            <FlowDiagram steps={buySteps} isRTL={isRTL} />
          </motion.div>
          <div className="text-center">
            <Button variant="electric" size="lg" asChild>
              <Link href="/items">
                <ShoppingCart className="size-5" />
                {t.howItWorks.startShopping}
              </Link>
            </Button>
          </div>
        </section>

        {/* --- SEO 1: Shopping detail --- */}
        <section>
          <motion.div {...fadeUp} className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
            <div className="space-y-4">
              <div className="space-y-3">
                <Badge variant="outline">
                  {L("التسوق المباشر", "Direct Shopping")}
                </Badge>
                <h3 className="text-2xl font-semibold leading-tight tracking-tight md:text-3xl">
                  {L(
                    "قطع غيار الأسانسير جاهزة للشراء الفوري",
                    "Elevator Spare Parts Ready for Immediate Purchase"
                  )}
                </h3>
              </div>
              <p className="leading-relaxed text-muted-foreground">
                {L(
                  "تصفّح كتالوج شامل يضم آلاف قطع غيار المصاعد من مصادر تعتمدها مونترا. ابحث عن القطعة التي تحتاجها بالاسم أو الكود، شاهد سعرها النهائي، واطلبها مباشرة بضغطة زر.",
                  "Browse a comprehensive catalog of thousands of elevator and lift spare parts from sources Montra approves. Search for parts by name or code, see the final price, and order directly with one click."
                )}
              </p>
              <div className="grid grid-cols-1 gap-4 pt-2">
                {[
                  {
                    title: L("محركات الجر والرفع", "Traction & Hoisting Motors"),
                    desc: L("محركات VVVF، محركات تيار مستمر، علب تروس", "VVVF motors, DC motors, gearboxes"),
                  },
                  {
                    title: L("أنظمة التحكم والسلامة", "Control & Safety Systems"),
                    desc: L("لوحات تحكم، حساسات، أجهزة السلامة", "Control panels, sensors, safety devices"),
                  },
                  {
                    title: L("الأبواب والكابينة", "Doors & Cabin Parts"),
                    desc: L("أبواب أوتوماتيك، أرضيات، إضاءة LED", "Automatic doors, flooring, LED lighting"),
                  },
                ].map((item, idx) => (
                  <div key={idx} className="flex gap-3">
                    <div className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                    <div>
                      <h4 className="font-semibold">{item.title}</h4>
                      <p className="text-sm text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {[
                {
                  icon: Package,
                  title: L("قطع أصلية ومتوافقة", "Genuine & compatible"),
                  desc: L("لكل الماركات العالمية", "For every major brand"),
                },
                {
                  icon: Users,
                  title: L("أكثر من مصدر لكل قطعة", "Several sources per part"),
                  desc: L("مونترا تختار الأنسب سعرًا وتوافرًا", "Montra picks the best price and stock"),
                },
                {
                  icon: ListChecks,
                  title: L("قارن قبل الشراء", "Compare before you buy"),
                  desc: L("السعر والتقييم والتوافر", "Price, rating & stock"),
                },
                {
                  icon: ShieldCheck,
                  title: L("قوائم مفحوصة", "Quality-checked listings"),
                  desc: L("مصادر معتمدة من مونترا", "Sources approved by Montra"),
                },
              ].map((item, idx) => (
                <Card key={idx} className="hover-lift h-full">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex size-10 items-center justify-center rounded-lg bg-accent">
                      <item.icon className="size-5 text-primary" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold leading-tight tracking-tight">
                        {item.title}
                      </h4>
                      <p className="mt-1 text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </motion.div>
        </section>

        {/* --- METHOD 2: AUTO BOM --- */}
        <section id="projects" className="mx-auto max-w-6xl scroll-mt-32 md:scroll-mt-40">
          <div className="overflow-hidden rounded-xl border border-primary/20 bg-accent">
            <div className="bg-dot-field px-6 py-7 md:px-12">
              <motion.div {...fadeUp} className="mx-auto mb-8 max-w-2xl space-y-4 text-center">
                <Badge variant="default">
                  <Sparkles className="size-3.5" />
                  {t.howItWorks.option2.whenToUse}
                </Badge>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
                  {t.howItWorks.option2.title}
                </h2>
                <p className="leading-relaxed text-muted-foreground">
                  {t.howItWorks.option2.description}
                </p>
              </motion.div>

              <motion.div {...fadeUp}>
                <FlowDiagram steps={projectSteps} isRTL={isRTL} />
              </motion.div>

              <motion.div {...fadeUp} className="mt-8 text-center">
                <Button size="lg" variant="electric" asChild>
                  <Link href="/projects/new">
                    {t.howItWorks.createProject}
                    <ArrowRight className="size-5 rtl:rotate-180" />
                  </Link>
                </Button>
              </motion.div>
            </div>
          </div>
        </section>

        {/* --- SEO 2: Auto BOM detail --- */}
        <section>
          <motion.div {...fadeUp} className="grid grid-cols-1 items-center gap-4 md:grid-cols-2">
            <Card className={isRTL ? "md:order-2" : "md:order-1"}>
              <CardContent className="space-y-4 p-4 sm:p-5">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-accent">
                    <Cpu className="size-5 text-primary" />
                  </div>
                  <span className="font-semibold tracking-tight">
                    {L("نظام BOM الذكي", "Smart BOM System")}
                  </span>
                </div>
                <div className="space-y-2 pt-2">
                  {[
                    { name: L("محرك جر 1000 كجم", "Traction Motor 1000kg"), qty: "1" },
                    { name: L("كابل فولاذي 8mm", "Steel Cable 8mm"), qty: "120m" },
                    { name: L("لوحة تحكم VVVF", "VVVF Control Panel"), qty: "1" },
                    { name: L("باب أوتوماتيك", "Automatic Door"), qty: "6" },
                  ].map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-border bg-surface p-3"
                    >
                      <span className="text-sm">{item.name}</span>
                      <Badge variant="outline" className="text-xs">
                        {item.qty}
                      </Badge>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between border-t border-border pt-4">
                  <span className="text-sm font-medium text-muted-foreground">
                    {L("إجمالي القطع", "Total Items")}
                  </span>
                  <span className="text-lg font-semibold text-primary">
                    47 {L("قطعة", "items")}
                  </span>
                </div>
              </CardContent>
            </Card>

            <div className={`space-y-4 ${isRTL ? "md:order-1" : "md:order-2"}`}>
              <div className="space-y-3">
                <Badge variant="outline">
                  {L("مشاريع المصاعد", "Elevator Projects")}
                </Badge>
                <h3 className="text-2xl font-semibold leading-tight tracking-tight md:text-3xl">
                  {L(
                    "نظام BOM تلقائي لمشاريع تركيب المصاعد",
                    "Automated BOM System for Elevator Installation Projects"
                  )}
                </h3>
              </div>
              <p className="leading-relaxed text-muted-foreground">
                {L(
                  "حدد مواصفات المصعد المطلوب (الحمولة، عدد الأدوار، السرعة) ودع النظام يولد قائمة مواد كاملة (Bill of Materials) تشمل جميع القطع المطلوبة للتركيب. وفريق مونترا يجهّز لك عرض سعر واحد للمشروع كله.",
                  "Specify your elevator requirements (capacity, floors, speed) and let the system generate a complete Bill of Materials including all parts needed for installation. The Montra team then prepares one quotation for the whole project."
                )}
              </p>
              <div className="space-y-3 pt-2">
                <h4 className="font-semibold">
                  {L("أنواع المشاريع المدعومة:", "Supported Project Types:")}
                </h4>
                <div className="grid grid-cols-1 gap-3">
                  {[
                    { icon: Users, text: L("أسانسير ركاب (Passenger Elevator)", "Passenger Elevator") },
                    { icon: Package, text: L("مصعد بضائع (Freight Lift)", "Freight Lift") },
                    { icon: DoorOpen, text: L("مصعد بانوراما (Panoramic Elevator)", "Panoramic Elevator") },
                    { icon: ArrowUp, text: L("تحديث مصاعد قديمة (Modernization)", "Elevator Modernization") },
                  ].map((type, idx) => (
                    <div key={idx} className="flex items-center gap-3 text-muted-foreground">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent">
                        <type.icon className="size-4 text-primary" />
                      </div>
                      <span className="text-sm">{type.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* --- METHOD 3: CABIN CONFIGURATOR --- */}
        <section id="cabin" className="mx-auto max-w-6xl scroll-mt-32 md:scroll-mt-40 space-y-4">
          <motion.div {...fadeUp}>
            <SectionHeader
              align="center"
              className="mx-auto max-w-2xl"
              eyebrow={t.howItWorks.option3.whenToUse}
              title={t.howItWorks.option3.title}
              description={t.howItWorks.option3.description}
            />
          </motion.div>

          <motion.div {...fadeUp}>
            <FlowDiagram steps={cabinSteps} isRTL={isRTL} />
          </motion.div>

          <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-2">
            <motion.div {...fadeUp} className="space-y-4">
              <h3 className="text-xl font-semibold leading-tight tracking-tight md:text-2xl">
                {L(
                  "كل تفصيلة في كابينتك باختيارك — وبسعر واضح من أول لحظة",
                  "Every detail your way — with a clear price from the first click"
                )}
              </h3>
              <p className="leading-relaxed text-muted-foreground">
                {L(
                  "اختر المقاسات والخامات والأبواب والإضاءة، وشاهد التقدير يتحدّث مع كل اختيار. بعد التأكيد تدفع مقدّمًا بسيطًا لبدء التصنيع، ويتولّى المصنّع المعتمد التنفيذ.",
                  "Pick the dimensions, materials, doors and lighting, and watch the estimate update with every choice. Once you confirm, a small deposit starts manufacturing and a vetted maker builds it."
                )}
              </p>
              <div className="space-y-3">
                {[
                  L("تقدير فوري للسعر مع كل اختيار", "Live price estimate as you choose"),
                  L("خامات وأبواب وإضاءة قابلة للتخصيص", "Custom materials, doors & lighting"),
                  L("مقدّم بسيط لبدء التصنيع", "A small deposit starts the build"),
                ].map((text, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4"
                  >
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent">
                      <CheckCircle2 className="size-4 text-primary" />
                    </div>
                    <span className="font-medium">{text}</span>
                  </div>
                ))}
              </div>
              <Button size="lg" variant="electric" asChild>
                <Link href="/studio">
                  {t.howItWorks.designCabin}
                  <ArrowRight className="size-5 rtl:rotate-180" />
                </Link>
              </Button>
            </motion.div>

            {/* Configurator visual */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="w-full"
            >
              <Card className="mx-auto w-full max-w-lg overflow-hidden">
                <div className="flex items-center justify-between border-b border-border bg-accent px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10">
                      <Settings className="size-5 text-primary" />
                    </div>
                    <span className="font-semibold">
                      {L("مصمم الكابينة", "Cabin Configurator")}
                    </span>
                  </div>
                  <Badge variant="outline" className="bg-card">
                    {L("خطوة 2 من 4", "Step 2 of 4")}
                  </Badge>
                </div>
                <CardContent className="space-y-5 p-4">
                  {/* Wall material */}
                  <div className="space-y-3">
                    <Label
                      text={L("خامة الجدران", "Wall Material")}
                    />
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { swatch: "bg-muted", selected: true },
                        { swatch: "bg-secondary", selected: false },
                        { swatch: "bg-surface", selected: false },
                      ].map((mat, idx) => (
                        <div
                          key={idx}
                          className={`relative h-14 cursor-pointer rounded-lg border ${mat.swatch} ${
                            mat.selected
                              ? "border-primary ring-2 ring-primary/30"
                              : "border-border opacity-70"
                          }`}
                        >
                          {mat.selected && (
                            <div className="absolute -top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground ltr:-right-1.5 rtl:-left-1.5">
                              <Check className="size-3" />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Flooring */}
                  <div className="space-y-3">
                    <Label text={L("الأرضية", "Flooring")} />
                    <div className="space-y-2">
                      {[
                        { name: L("جرانيت", "Granite"), selected: false },
                        { name: "PVC", selected: true },
                      ].map((floor, idx) => (
                        <div
                          key={idx}
                          className={`flex items-center justify-between rounded-lg border p-3 ${
                            floor.selected
                              ? "border-primary bg-accent"
                              : "border-border bg-surface"
                          }`}
                        >
                          <span
                            className={`text-sm font-medium ${
                              floor.selected ? "text-primary" : "text-muted-foreground"
                            }`}
                          >
                            {floor.name}
                          </span>
                          <div
                            className={`flex size-5 items-center justify-center rounded-full border-2 ${
                              floor.selected
                                ? "border-primary bg-primary"
                                : "border-border"
                            }`}
                          >
                            {floor.selected && (
                              <div className="size-2 rounded-full bg-primary-foreground" />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Summary */}
                  <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
                    <div className="flex items-center gap-2">
                      <div className="flex size-7 items-center justify-center rounded-md bg-accent">
                        <Sparkles className="size-4 text-primary" />
                      </div>
                      <h4 className="font-semibold">
                        {L("ملخص التصميم", "Summary")}
                      </h4>
                    </div>
                    <div className="space-y-2">
                      {[
                        { label: L("النوع", "Type"), value: L("ركاب", "Passenger") },
                        { label: L("الحمولة", "Capacity"), value: L("6 أشخاص", "6 Persons") },
                      ].map((item, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between border-b border-border py-2 text-sm last:border-0"
                        >
                          <span className="text-muted-foreground">{item.label}</span>
                          <span className="font-medium">{item.value}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between border-t border-dashed border-border pt-3">
                      <span className="text-sm font-semibold">
                        {L("التقدير", "Estimated")}
                      </span>
                      <div className="text-end">
                        <div className="text-2xl font-semibold tracking-tight text-primary">
                          --,--
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {L("ج.م", "EGP")}
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </section>

        {/* --- SEO 3: Cabin detail --- */}
        <section>
          <ExplainerHeader
            eyebrow={L("تصميم الكابينة", "Cabin Design")}
            title={L(
              "صمم كابينة الأسانسير بالمواصفات المطلوبة",
              "Design Your Elevator Cabin with Custom Specifications"
            )}
            description={L(
              "أداة تصميم تفاعلية تتيح لك اختيار جميع مكونات كابينة المصعد - من خامات الجدران والأرضيات إلى الإضاءة وأزرار التحكم. احصل على تقدير فوري للتكلفة وقائمة مواد تفصيلية.",
              "Interactive design tool that lets you choose all elevator cabin components - from wall materials and flooring to lighting and control buttons. Get instant cost estimates and detailed material lists."
            )}
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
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
            ].map((option, idx) => (
              <motion.div
                key={idx}
                {...fadeUp}
                transition={{ delay: idx * 0.04, duration: 0.4, ease: "easeOut" }}
              >
                <Card className="hover-lift h-full">
                  <CardContent className="p-4">
                    <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-accent">
                      <option.icon className="size-5 text-primary" />
                    </div>
                    <h4 className="mb-4 text-lg font-semibold tracking-tight">
                      {option.title}
                    </h4>
                    <ul className="space-y-2">
                      {option.items.map((item, i) => (
                        <li
                          key={i}
                          className="flex items-center gap-2 text-sm text-muted-foreground"
                        >
                          <Check className="size-4 shrink-0 text-success" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>

          <motion.div {...fadeUp} className="mt-8 text-center">
            <p className="mb-4 text-sm text-muted-foreground">
              {L("متوافق مع جميع الماركات العالمية:", "Compatible with all major brands:")}
            </p>
            <div className="flex flex-wrap justify-center gap-4 text-muted-foreground/70">
              {["OTIS", "Schindler", "KONE", "Mitsubishi", "ThyssenKrupp", "Fujitec"].map(
                (brand, idx) => (
                  <span key={idx} className="text-sm font-semibold">
                    {brand}
                  </span>
                )
              )}
            </div>
          </motion.div>
        </section>

        {/* --- AFTER YOU ORDER --- */}
        <section id="after" className="mx-auto max-w-6xl scroll-mt-32 md:scroll-mt-40">
          <AfterYouOrder locale={locale} isRTL={isRTL} />
        </section>

        {/* --- BENEFITS --- */}
        <section>
          <ExplainerHeader
            eyebrow={L("المزايا", "Benefits")}
            title={t.howItWorks.whyChoose}
            description={L(
              "اكتشف لماذا يختارنا آلاف العملاء لتوريد قطع الغيار",
              "Discover why thousands choose us for spare parts sourcing"
            )}
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {benefits.map((benefit, index) => (
              <motion.div
                key={index}
                {...fadeUp}
                transition={{ delay: index * 0.04, duration: 0.4, ease: "easeOut" }}
              >
                <Card className="hover-lift h-full">
                  <CardContent className="space-y-4 p-4">
                    <div className="flex size-11 items-center justify-center rounded-lg bg-accent">
                      <benefit.icon className="size-5 text-primary" />
                    </div>
                    <h3 className="text-lg font-semibold tracking-tight">
                      {benefit.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {benefit.description}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* --- SEO 4: Platform detail --- */}
        <section>
          <ExplainerHeader
            eyebrow={L("لماذا نحن", "Why Us")}
            title={L(
              "منصة متكاملة لتوريد قطع غيار المصاعد",
              "Complete Platform for Elevator Spare Parts Supply"
            )}
            description={L(
              "مونترا سوق مفتوح: تجار القطع يرسلون لك عروضهم، وفنيون وشركات موثّقون يرسلون عروض التركيب والصيانة. تقارن وتختار وتتعامل معهم مباشرة، والطلب مجاني.",
              "Montra is an open market: parts traders send you their offers, and verified technicians and companies send installation and maintenance offers. You compare, choose and deal with them directly, and asking is free."
            )}
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <motion.div {...fadeUp}>
              <Card className="h-full">
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex size-11 items-center justify-center rounded-lg bg-accent">
                      <Shield className="size-5 text-primary" />
                    </div>
                    <h4 className="text-lg font-semibold tracking-tight">
                      {L("عروض الصيانة من فنيين موثّقين", "Maintenance offers from verified technicians")}
                    </h4>
                  </div>
                  <ul className="space-y-3">
                    {[
                      L("اطلب عقد صيانة دورية، وتصلك عروض من شركات موثّقة", "Ask for a maintenance contract and get offers from verified companies"),
                      L("إصلاح الأعطال: كل عرض يذكر رسوم الزيارة", "Breakdown repair: every offer states its visit fee"),
                      L("تحديث لوحة التحكم أو الكابينة أو الأبواب", "Modernize the controller, cabin or doors"),
                      L("قارن الأسعار والتقييمات قبل أن تختار", "Compare prices and ratings before you choose"),
                      L("تتعامل مع الفني مباشرة، ولا تدفع لمونترا أي رسوم", "You deal with the technician directly and pay Montra nothing"),
                    ].map((item, idx) => (
                      <li
                        key={idx}
                        className="flex items-center gap-2 text-sm text-muted-foreground"
                      >
                        <Check className="size-4 shrink-0 text-success" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div {...fadeUp}>
              <Card className="h-full">
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex size-11 items-center justify-center rounded-lg bg-accent">
                      <Package className="size-5 text-primary" />
                    </div>
                    <h4 className="text-lg font-semibold tracking-tight">
                      {L("الماركات المدعومة", "Supported Brands")}
                    </h4>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {L(
                      "نوفر قطع غيار أصلية ومتوافقة لجميع الماركات العالمية:",
                      "We supply original and compatible spare parts for all major brands:"
                    )}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {["OTIS", "Schindler", "KONE", "Mitsubishi", "ThyssenKrupp", "Fujitec", "Sigma", "Hyundai"].map(
                      (brand, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-center rounded-lg border border-border bg-surface p-3"
                        >
                          <span className="text-sm font-semibold">{brand}</span>
                        </div>
                      )
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </section>

        {/* --- FAQ --- */}
        <section className="mx-auto max-w-4xl">
          <ExplainerHeader
            eyebrow={L("الأسئلة الشائعة", "FAQ")}
            title={t.howItWorks.faqTitle}
            description={t.howItWorks.faqDescription}
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              t.howItWorks.faq1,
              t.howItWorks.faq2,
              t.howItWorks.faq3,
              t.howItWorks.faq4,
              t.howItWorks.faq5,
              t.howItWorks.faq6,
              t.howItWorks.faq7,
              t.howItWorks.faq8,
            ].map((f, i) => (
              <motion.div
                key={i}
                {...fadeUp}
                transition={{ delay: (i % 2) * 0.04, duration: 0.4, ease: "easeOut" }}
              >
                <Card className="h-full">
                  <CardContent className="space-y-2.5 p-4">
                    <div className="flex items-start gap-3">
                      <HelpCircle className="mt-0.5 size-5 shrink-0 text-primary" />
                      <h4 className="font-semibold leading-snug tracking-tight">
                        {f.question}
                      </h4>
                    </div>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {f.answer}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* --- FINAL CTA --- */}
        <section className="mx-auto max-w-6xl">
          <motion.div
            {...fadeUp}
            className="relative overflow-hidden rounded-xl border border-primary/20 bg-accent px-6 py-7 text-center"
          >
            <div className="bg-dot-field absolute inset-0" />
            <div className="relative mx-auto max-w-3xl space-y-7">
              <div className="flex justify-center gap-3">
                {[ShoppingCart, FileText, Sparkles].map((Icon, idx) => (
                  <div
                    key={idx}
                    className="flex size-12 items-center justify-center rounded-lg border border-border bg-card"
                  >
                    <Icon className="size-6 text-primary" />
                  </div>
                ))}
              </div>
              <h2 className="text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
                {t.howItWorks.readyTitle}
              </h2>
              <p className="mx-auto max-w-2xl text-lg leading-relaxed text-muted-foreground">
                {t.howItWorks.readyDescription}
              </p>
              <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
                <Button size="lg" variant="electric" asChild>
                  <Link href="/projects/new">
                    <FileText className="size-5" />
                    {t.howItWorks.createProject}
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/items">
                    <ShoppingCart className="size-5" />
                    {t.howItWorks.startShopping}
                  </Link>
                </Button>
              </div>
              <div className="flex flex-wrap justify-center gap-5 pt-6 text-muted-foreground">
                {[
                  { icon: BadgeCheck, text: L("مصادر معتمدة", "Vetted sources") },
                  { icon: ShieldCheck, text: L("دفع آمن", "Secure payment") },
                  { icon: MapPin, text: L("تغطية مصر والخليج", "Egypt & Gulf coverage") },
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <item.icon className="size-5" />
                    <span className="text-sm font-medium">{item.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </section>
      </div>
    </div>
  );
}

// Small inline label for the configurator mock
function Label({ text }: { text: string }) {
  return (
    <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      <span className="h-3 w-1 rounded-full bg-primary" />
      {text}
    </label>
  );
}
