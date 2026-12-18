"use client";

import { useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  BadgeCheck, Boxes, Building2, Check, ChevronDown, ClipboardList, Eye, Factory, FileText, Gavel,
  Handshake, Hammer, ListChecks, MessageSquare, PackageCheck, Search, ShieldCheck, ShoppingCart,
  Star, Truck, UserRound, Users, Workflow, X, Camera, Wallet, Sparkles, Palette,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { FlowDiagram, type FlowStep } from "@/components/how-it-works/FlowDiagram";
import { AfterYouOrder } from "@/components/how-it-works/AfterYouOrder";
import { howFaq } from "@/lib/how-it-works/faq";
import { useManagedMarket } from "@/components/providers/site-config-provider";
import { useI18n } from "@/lib/i18n";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

export function HowItWorksContent() {
  const { locale, dir } = useI18n();
  const isRTL = dir === "rtl";
  const l = locale === "ar" ? "ar" : "en";
  const L = (ar: string, en: string) => (l === "ar" ? ar : en);
  // Managed market: Montra is the counterpart, so nothing promises a direct deal or a revealed number.
  const managed = useManagedMarket();
  const LM = (ar: string, en: string, mAr: string, mEn: string) => (managed ? L(mAr, mEn) : L(ar, en));
  const faq = howFaq(managed);

  // The i18n provider renders nothing until mounted, so native anchor scroll
  // misses deep links like /how-it-works#tender; redo it once content exists.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  const journeys = [
    { id: "overview", icon: Workflow, label: L("نظرة عامة", "Overview") },
    { id: "quote", icon: MessageSquare, label: L("طلب عروض أسعار", "Request quotes") },
    { id: "store", icon: ShoppingCart, label: L("الشراء من المتجر", "Buy from the store") },
    { id: "tender", icon: Gavel, label: L("مناقصة مشروع", "Project tender") },
    { id: "cabin", icon: Boxes, label: L("تصميم كابينة", "Design a cabin") },
    { id: "technician", icon: Hammer, label: L("طلب فني", "Hire a technician") },
    { id: "trust", icon: ShieldCheck, label: L("ما تضمنه مونترا", "What Montra covers") },
    { id: "faq", icon: ListChecks, label: L("أسئلة شائعة", "FAQ") },
  ];

  const overview: FlowStep[] = [
    { icon: UserRound, title: L("أنت", "You"), sub: L("تصف ما تحتاجه", "Say what you need") },
    { icon: Building2, title: L("مونترا", "Montra"), sub: L("توصّل طلبك للمختصين في بلدك", "Routes it to specialists in your country"), highlight: true },
    { icon: BadgeCheck, title: L("عروض موثّقة", "Verified offers"), sub: L("بأسعارها وتقييمات أصحابها", "With prices and ratings") },
    { icon: Handshake, title: LM("تختار وتتعامل مباشرة", "You choose and deal directly", "تختار مونترا الأنسب", "Montra picks the best fit"), sub: LM("تكشف رقمه وتتفقان", "Reveal the number, agree terms", "وتتابع طلبك حتى التسليم", "And follows your order to delivery") },
    { icon: Star, title: L("تقيّم", "You rate"), sub: L("لتفيد من يأتي بعدك", "Helps the next buyer"), tone: "success" },
  ];

  const quote: FlowStep[] = [
    { icon: Camera, title: L("اكتب القطعة أو صوّرها", "Describe or snap the part"), sub: L("ويمكن إضافة عدة قطع معًا", "Several parts in one request") },
    { icon: Users, title: L("يصل الطلب للتجار المختصين", "Reaches the right traders"), sub: L("حسب القسم والبلد", "By category and country"), highlight: true },
    { icon: ListChecks, title: L("تصلك العروض", "Offers arrive"), sub: L("مرتبة من الأقل سعرًا", "Sorted from the lowest price") },
    { icon: Eye, title: LM("اكشف رقم من تختار", "Reveal your pick's number", "تختار مونترا لك أفضل عرض", "Montra picks the best offer for you"), sub: LM("واتفق على السعر والتوصيل", "Agree price and delivery", "وتتابع السعر والتوصيل", "And follows price and delivery") },
    { icon: Star, title: L("قيّم التاجر", "Rate the trader"), tone: "success" },
  ];

  const store: FlowStep[] = [
    { icon: Search, title: L("تصفّح قطعًا بسعر معروض", "Browse priced parts") },
    { icon: ShoppingCart, title: L("أضفها للسلة", "Add to cart"), sub: L("والقطع بلا سعر تضاف أيضًا لطلب عروض", "Unpriced parts join one quote request") },
    { icon: Wallet, title: L("اشترِ من مونترا", "Buy from Montra"), sub: L("بالسعر المعروض، وهو أفضل سعر لدينا", "At the listed price, our best") , highlight: true },
    { icon: Truck, title: L("تابع الطلب", "Track the order") },
    { icon: PackageCheck, title: L("استلم", "Receive"), sub: L("وللإرجاع طريقه إن لزم", "Returns if needed"), tone: "success" },
  ];

  const tender: FlowStep[] = [
    { icon: FileText, title: L("أنشئ مشروعًا", "Create a project"), sub: L("وقائمة المواد مجانًا", "Free bill of materials") },
    { icon: Gavel, title: L("حوّله إلى مناقصة", "Turn it into a tender"), sub: L("وحدّد موعد الفتح", "Set the opening date"), highlight: true },
    { icon: ShieldCheck, title: L("عطاءات مختومة", "Sealed bids"), sub: L("لا يراها أحد قبل الموعد", "Nobody sees them early") },
    { icon: Eye, title: L("تُفتح كلها معًا", "All open together") },
    { icon: Handshake, title: L("اختر المنفّذ", "Pick the winner"), sub: LM("وتعاقد معه مباشرة", "And contract directly", "ومونترا تتابع التنفيذ", "Montra follows the work"), tone: "success" },
  ];

  const cabin: FlowStep[] = [
    { icon: Palette, title: L("صمّم في الاستوديو", "Design in the studio"), sub: L("وشاهد السعر مباشرة", "See the price live") },
    { icon: Factory, title: L("اطلبها من مصنع موثّق", "Order from a verified factory"), highlight: true },
    { icon: ShieldCheck, title: L("عربون 40% في ضمان", "40% deposit in escrow"), sub: L("محفوظ حتى التسليم", "Held until delivery") },
    { icon: Truck, title: L("يصنعها المصنع ويشحنها", "The factory builds and ships") },
    { icon: Hammer, title: L("يركّبها فنيك", "Your technician installs") },
    { icon: Wallet, title: L("60% نقدًا للمصنع", "60% cash to the factory"), sub: L("عند التسليم", "On delivery"), tone: "success" },
  ];

  const tech: FlowStep[] = [
    { icon: ClipboardList, title: L("صف العمل المطلوب", "Describe the job"), sub: L("تركيب أو صيانة أو إصلاح أو تحديث", "Install, maintain, repair, modernize") },
    { icon: Users, title: L("تصل عروض الفنيين والشركات", "Providers send offers"), sub: L("كل عرض برسوم صاحبه", "Each with its own fee"), highlight: true },
    { icon: Star, title: L("قارن التقييمات والأعمال السابقة", "Compare ratings and past work") },
    { icon: Handshake, title: LM("اختر وتعاقد مباشرة", "Choose and contract directly", "اختر وتتابع مونترا التنفيذ", "Choose, and Montra follows the work") },
    { icon: Star, title: L("قيّم الفني", "Rate the provider"), tone: "success" },
  ];

  const journeysBody = [
    {
      id: "quote", eyebrow: L("للقطع", "For parts"),
      title: L("اطلب عروض أسعار", "Request quotes"),
      desc: LM("لقطعة لا تعرف سعرها، أو لتقارن بين عدة تجار. الطلب مجاني، وتدفع للتاجر الذي تختاره مباشرة.", "For a part you can't price, or to compare traders. Free to send; you pay the trader you choose directly.", "لقطعة لا تعرف سعرها. الطلب مجاني، وتختار مونترا لك أفضل عرض وتتابع طلبك حتى التسليم.", "For a part you can't price. Free to send; Montra picks the best offer for you and follows your order until delivery."),
      steps: quote, cta: { href: "/market", label: L("أرسل طلبًا", "Send a request") },
    },
    {
      id: "store", eyebrow: L("للقطع المسعّرة", "For priced parts"),
      title: L("اشترِ من المتجر", "Buy from the store"),
      desc: L("القطعة التي عليها سعر تشتريها من مونترا مباشرة، فلا حاجة للمقارنة. والقطع التي بلا سعر تضيفها للسلة نفسها وتُرسل في طلب عروض أسعار واحد.", "A part with a price is bought straight from Montra, no comparing needed. Parts without a price go in the same cart and are sent as one quote request."),
      steps: store, cta: { href: "/categories", label: L("تصفّح القطع", "Browse parts") },
    },
    {
      id: "tender", eyebrow: L("للمشاريع", "For projects"),
      title: L("مناقصة مشروع", "Project tender"),
      desc: L("لمشروع كامل أو عدة مصاعد. تصل العطاءات مختومة، ولا تُفتح إلا معًا في الموعد الذي تحدده، فيتنافس الجميع على قدم المساواة.", "For a full project or several lifts. Bids arrive sealed and open together at the deadline you set, so everyone competes equally."),
      steps: tender, cta: { href: "/tenders/new", label: L("أنشئ مناقصة", "Create a tender") },
    },
    {
      id: "cabin", eyebrow: L("للكبائن", "For cabins"),
      title: L("صمّم كابينتك", "Design your cabin"),
      desc: L("تصمّم بالأبعاد الثلاثية وتشاهد السعر. يصنعها مصنع موثّق ويشحنها، ويركّبها الفني الذي تختاره. مونترا لا تركّب.", "Design in 3D and see the price. A verified factory makes and ships it, and the technician you choose installs it. Montra does not install."),
      steps: cabin, cta: { href: "/studio", label: L("ابدأ التصميم", "Start designing") },
    },
    {
      id: "technician", eyebrow: L("للتركيب والصيانة", "For installation and maintenance"),
      title: L("اطلب فنيًا أو شركة", "Hire a technician or company"),
      desc: L("مونترا لا تركّب ولا تصون ولا تأخذ رسومًا. يرسل الفنيون والشركات الموثّقون عروضهم برسومهم، وتختار أنت.", "Montra does not install, maintain or charge fees. Verified technicians and companies send offers with their own fees, and you choose."),
      steps: tech, cta: { href: "/technicians/request", label: L("اطلب عروض فنيين", "Request offers") },
    },
  ];

  const does = [
    L("توثّق التجار والفنيين والشركات وتعرض شارة «موثّق»", "Verifies traders, technicians and companies and shows a «verified» badge"),
    L("تعرض تقييمات حقيقية لا تُكتب إلا بعد التعامل", "Shows real ratings, only possible after dealing"),
    L("تخفي أرقام الهواتف حتى تكشفها أنت", "Keeps phone numbers hidden until you reveal them"),
    L("تحمي طلبات المتجر بإرجاع واستبدال", "Protects store orders with returns and exchanges"),
    L("تحفظ عربون الكابينة في ضمان حتى التسليم", "Holds the cabin deposit in escrow until delivery"),
    L("تتلقى بلاغاتك عن أي إساءة وتتصرف فيها", "Takes and acts on your abuse reports"),
  ];
  const doesNot = [
    L("لا تركّب ولا تصون ولا تصلح", "Does not install, maintain or repair"),
    L("لا تأخذ رسوم خدمة من العميل", "Charges customers no service fee"),
    L("ليست طرفًا في اتفاقك مع تاجر أو فني بعد كشف رقمه", "Is not a party to a deal you make after revealing a number"),
    L("لا تضمن صفقات السوق المفتوح ولا عقود الفنيين", "Does not guarantee open-market deals or technician contracts"),
  ];

  return (
    <div className="min-h-screen pb-20" dir={dir}>
      <section className="relative overflow-hidden bg-ink pb-20 pt-24 text-ink-foreground md:pb-24 md:pt-28">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div className="container relative z-10 mx-auto px-3 md:px-6">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <Badge variant="electric" className="bg-electric/15"><Sparkles className="size-3.5" />{L("كيف تعمل مونترا", "How Montra works")}</Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{L("سوق المصاعد المفتوح: اطلب، قارن، واختر", "The open elevator market: ask, compare, choose")}</h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {LM("تصل مونترا طلبك بتجار وفنيين وشركات ومصانع موثّقين في بلدك. تصلك عروضهم بأسعارهم، وتتعامل مع من تختاره مباشرة، بلا رسوم خدمة عليك.", "Montra connects your request with verified traders, technicians, companies and factories in your country. Their offers arrive with their prices, you deal directly with the one you pick, and pay no service fee.", "تصل مونترا طلبك بتجار وفنيين وشركات ومصانع موثّقين في بلدك، وتختار لك أفضل عرض وتتابع طلبك حتى التسليم، بلا رسوم خدمة عليك.", "Montra connects your request with verified traders, technicians, companies and factories in your country, picks the best offer for you and follows your order until delivery, with no service fee.")}
            </p>
            <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
              <Button size="lg" variant="electric" asChild><Link href="/market"><MessageSquare className="size-5" />{L("اطلب عروض أسعار", "Request quotes")}</Link></Button>
              <Button size="lg" variant="outline" className="border-ink-foreground/25 bg-ink-foreground/5 text-ink-foreground hover:bg-ink-foreground/10" asChild>
                <Link href="/categories"><ShoppingCart className="size-5" />{L("تصفّح القطع", "Browse parts")}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="sticky top-[var(--header-h)] z-30 border-b border-border bg-background/80 backdrop-blur-xl">
        <nav className="container mx-auto flex items-center gap-1 overflow-x-auto px-3 py-2 md:px-6" aria-label={L("أقسام الصفحة", "Page sections")}>
          {journeys.map((j) => {
            const Icon = j.icon;
            return (
              <a key={j.id} href={`#${j.id}`} className="flex min-h-11 shrink-0 items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <Icon className="h-4 w-4" />{j.label}
              </a>
            );
          })}
        </nav>
      </div>

      <div className="container mx-auto mt-16 space-y-20 px-3 md:px-6">
        <section id="overview" className="mx-auto max-w-6xl scroll-mt-32 md:scroll-mt-40">
          <motion.div {...fadeUp} className="mb-8">
            <SectionHeader align="center" className="mx-auto max-w-2xl" eyebrow={L("الفكرة", "The idea")}
              title={L("مونترا تجمعك بمن يملك ما تحتاجه", "Montra puts you in touch with whoever has what you need")}
              description={LM("أيًّا كان ما تطلبه، المسار واحد: تصف ما تريد، فتصلك عروض موثّقة، ثم تختار وتتفق مباشرة.", "Whatever you ask for, the path is the same: say what you want, get verified offers, then choose and agree directly.", "أيًّا كان ما تطلبه، المسار واحد: تصف ما تريد، فتختار مونترا لك أفضل عرض موثّق وتتابع طلبك حتى التسليم.", "Whatever you ask for, the path is the same: say what you want, and Montra picks the best verified offer for you and follows your order until delivery.")} />
          </motion.div>
          <FlowDiagram steps={overview} isRTL={isRTL} />
        </section>

        {journeysBody.map((j) => (
          <section key={j.id} id={j.id} className="mx-auto max-w-6xl scroll-mt-32 md:scroll-mt-40">
            <motion.div {...fadeUp} className="mb-8">
              <SectionHeader align="center" className="mx-auto max-w-2xl" eyebrow={j.eyebrow} title={j.title} description={j.desc} />
            </motion.div>
            <FlowDiagram steps={j.steps} isRTL={isRTL} />
            <div className="mt-6 flex justify-center">
              <Button asChild size="lg" variant="outline"><Link href={j.cta.href}>{j.cta.label}</Link></Button>
            </div>
            {j.id === "store" && (
              <div className="mt-12"><AfterYouOrder locale={locale} isRTL={isRTL} /></div>
            )}
          </section>
        ))}

        <section id="trust" className="mx-auto max-w-5xl scroll-mt-32 md:scroll-mt-40">
          <motion.div {...fadeUp} className="mb-8">
            <SectionHeader align="center" className="mx-auto max-w-2xl" eyebrow={L("بوضوح", "Plainly")}
              title={L("ما تفعله مونترا وما لا تفعله", "What Montra does and does not do")}
              description={L("نفضّل أن تعرف حدودنا قبل أن تطلب.", "We would rather you know our limits before you ask.")} />
          </motion.div>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="h-full"><CardContent className="space-y-3 p-5">
              <h3 className="text-lg font-semibold">{L("تفعل", "Does")}</h3>
              <ul className="space-y-2.5">{does.map((t) => (
                <li key={t} className="flex items-start gap-2 text-sm text-muted-foreground"><Check className="mt-0.5 size-4 shrink-0 text-success" />{t}</li>
              ))}</ul>
            </CardContent></Card>
            <Card className="h-full"><CardContent className="space-y-3 p-5">
              <h3 className="text-lg font-semibold">{L("لا تفعل", "Does not")}</h3>
              <ul className="space-y-2.5">{doesNot.map((t) => (
                <li key={t} className="flex items-start gap-2 text-sm text-muted-foreground"><X className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{t}</li>
              ))}</ul>
              <Link href="/warranty" className="focus-ring inline-flex min-h-11 items-center text-sm font-semibold text-action-text underline-offset-4 hover:underline">{L("تفاصيل الضمان والإرجاع", "Guarantee and returns details")}</Link>
            </CardContent></Card>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl scroll-mt-32 md:scroll-mt-40">
          <motion.div {...fadeUp} className="mb-6">
            <SectionHeader align="center" eyebrow={L("الأسئلة الشائعة", "FAQ")} title={L("أسئلة قبل أن تبدأ", "Questions before you start")} />
          </motion.div>
          <div className="flex flex-col">
            {faq.map((f) => (
              <details key={f.id} className="group border-b border-divider first:border-t">
                <summary className="focus-ring flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-xs py-3 [&::-webkit-details-marker]:hidden">
                  <h3 className="m-0 text-[15px] font-semibold leading-[1.5]">{f.q[l]}</h3>
                  <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <div className="flex flex-col items-start gap-2 pb-4">
                  <p className="m-0 text-[15px] leading-[1.7] text-muted-foreground">{f.a[l]}</p>
                  {f.link ? <Link href={f.link.href} className="focus-ring inline-flex min-h-11 items-center text-sm font-semibold text-action-text underline-offset-4 hover:underline">{f.link[l]}</Link> : null}
                </div>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-4xl">
          <motion.div {...fadeUp} className="rounded-xl bg-ink px-6 py-9 text-center text-ink-foreground">
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{L("تبيع قطعًا أو تصنّع أو تقدّم خدمات؟", "Sell parts, manufacture or offer services?")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-ink-foreground/75">{L("انضم مجانًا، وبعد التوثيق تصلك طلبات العملاء في بلدك، وترسل عروضك من الموقع أو التطبيق.", "Join free; once verified, customer requests in your country reach you and you send offers from the site or the app.")}</p>
            <div className="mt-6 flex justify-center"><Button asChild size="lg" variant="electric"><Link href="/join">{L("انضم إلينا", "Join us")}</Link></Button></div>
          </motion.div>
        </section>
      </div>
    </div>
  );
}
