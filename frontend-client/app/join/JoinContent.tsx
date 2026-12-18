"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  BadgeCheck,
  Banknote,
  ChevronDown,
  ClipboardCheck,
  FileSpreadsheet,
  Handshake,
  KeyRound,
  Lock,
  MessageCircle,
  Palette,
  PlayCircle,
  Send,
  Settings,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import { useManagedMarket } from "@/components/providers/site-config-provider";
import type { PartnerKind } from "@/lib/join/application";
import { TrackSwitch, scrollToSection, useJoinFormat } from "@/components/join/shared";
import { SupplierDemo } from "@/components/join/SupplierDemo";
import { FactoryDemo } from "@/components/join/FactoryDemo";
import { JoinForm } from "@/components/join/JoinForm";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

/** `?kind=factory|supplier` deep links. */
function kindFromParam(v: string | null): PartnerKind | null {
  const s = (v ?? "").toLowerCase();
  if (s === "factory" || s === "cabin_factory" || s === "cabin-factory") return "CABIN_FACTORY";
  if (s === "supplier") return "SUPPLIER";
  return null;
}

/**
 * Reads `?kind=` and applies it. Kept tiny and inside its own Suspense
 * boundary so the rest of the page still prerenders (see the useSearchParams
 * docs: the tree up to the nearest Suspense renders on the client).
 */
function KindFromQuery({ onKind }: { onKind: (k: PartnerKind) => void }) {
  const kind = kindFromParam(useSearchParams().get("kind"));
  useEffect(() => {
    if (kind) onKind(kind);
  }, [kind, onKind]);
  return null;
}

export function JoinContent() {
  const { dir } = useI18n();
  const { L } = useJoinFormat();
  // Managed market: customers never see or call the supplier; Montra is their counterpart.
  const managed = useManagedMarket();
  const LM = (ar: string, en: string, mAr: string, mEn: string) => (managed ? L(mAr, mEn) : L(ar, en));
  const [track, setTrack] = useState<PartnerKind>("SUPPLIER");
  const isFactory = track === "CABIN_FACTORY";

  const pickAndScroll = (kind: PartnerKind, target: "demo" | "apply") => {
    setTrack(kind);
    scrollToSection(target);
  };

  const why = isFactory
    ? [
        {
          icon: Palette,
          title: L("العميل يصمّم ويُحسب سعرك تلقائيًا", "Customers design, your price is computed"),
          body: L(
            "العميل يصمّم الكابينة في استوديو مونترا، والسعر يُحسب من قائمة أسعارك أنت — دون مكالمات أو عروض أسعار يدوية. أنت تصنّع وتشحن، والعميل يركّبها بفنيّه.",
            "Customers design the cabin in the Montra studio and the price comes from YOUR price list — no back-and-forth quoting. You build and ship; the customer's own technician installs it."
          ),
        },
        {
          icon: Lock,
          title: L("العربون محجوز عند المنصة", "Deposit held by the platform"),
          body: L(
            "قبل أن تبدأ التصنيع، يدفع العميل عربونًا قدره 40% يبقى محجوزًا عند مونترا، وتستلم الـ60% الباقية نقدًا من العميل عند التسليم.",
            "Before you start building, the customer pays a 40% deposit that Montra holds in escrow; you collect the remaining 60% in cash from the customer on delivery."
          ),
        },
        {
          icon: MessageCircle,
          title: L("العروض تصلك على واتساب", "Offers reach you on WhatsApp"),
          body: L(
            "كل طلب جديد يصلك على واتساب ومعه رابط تقبله أو تعتذر عنه في ثوانٍ.",
            "Every new request arrives on WhatsApp with a link to accept or decline in seconds."
          ),
        },
        {
          icon: BadgeCheck,
          title: L("مصنع موثّق باسمك", "A verified factory under your name"),
          body: L(
            "تظهر شارة «موثّق» على صفحة مصنعك بعد مراجعة فريق مونترا، ويرى العملاء تقييماتك وأعمالك السابقة.",
            "A «Verified» badge appears on your factory page after the Montra team reviews it, and customers see your ratings and previous work."
          ),
        },
      ]
    : [
        {
          icon: ShoppingBag,
          title: L("طلبات عملاء تصلك حسب أقسامك وبلدك", "Customer requests by your categories and country"),
          body: LM(
            "كل طلب عرض سعر في أقسامك وبلدك يصلك على التطبيق وواتساب. ترسل عرضك، فيكشف العميل رقمك إن اختارك ويتفق معك مباشرة.",
            "Every quote request in your categories and country reaches you in the app and on WhatsApp. You send an offer; if the customer picks you they reveal your number and deal with you directly.",
            "كل طلب عرض سعر في أقسامك وبلدك يصلك على التطبيق وواتساب. ترسل عرضك، وإن اختارته مونترا تتابع معك التنفيذ والتسليم.",
            "Every quote request in your categories and country reaches you in the app and on WhatsApp. You send an offer; if Montra picks it, Montra follows the work and delivery with you."
          ),
        },
        {
          icon: FileSpreadsheet,
          title: L("أسعارك في شيت إكسل واحد", "Your prices in one Excel sheet"),
          body: L(
            "كل أسعارك ومخزونك في شيت واحد. هل تغيّرت الأسعار؟ عدّل الشيت وارفعه مرة أخرى.",
            "All your prices and stock in one sheet. Prices changed? Edit the sheet and upload it again."
          ),
        },
        {
          icon: BadgeCheck,
          title: L("شارة «موثّق» وتقييمات حقيقية", "A «Verified» badge and real ratings"),
          body: LM(
            "بعد مراجعة بياناتك تحصل على صفحة موثّقة يراها العملاء. لا يُقيَّم التاجر إلا بعد أن يكشف العميل رقمه، فتعكس التقييمات تعاملات حقيقية.",
            "After review you get a verified page customers can see. A trader can only be rated after the customer revealed their number, so ratings reflect real dealings.",
            "بعد مراجعة بياناتك تحصل على شارة «موثّق» ويظهر تقييم أدائك لفريق مونترا، فتختار مونترا العروض من الموثّقين فقط.",
            "After review you get a «Verified» badge and your performance rating is visible to the Montra team, so Montra picks offers from verified suppliers only."
          ),
        },
        {
          icon: Banknote,
          title: L("وأيضًا بيع في متجر مونترا", "Also sell in the Montra store"),
          body: L(
            "ارفع أسعارك ومخزونك فتظهر قطعك في المتجر، وتصلك طلبات الشراء المباشر، ويظهر كل طلب في كشف حساب واضح.",
            "Upload your prices and stock to list parts in the store; direct purchase orders reach you and each one appears in a clear ledger."
          ),
        },
      ];

  const steps = [
    { icon: Send, title: L("قدّم طلبك", "Apply"), body: L("املا النموذج الذي تحت في دقيقتين.", "Fill in the form below in two minutes.") },
    {
      icon: ClipboardCheck,
      title: L("فريق مونترا يوثّقك", "The Montra team verifies you"),
      body: L(
        "نراجع بياناتك ونتحقق من نشاطك، ثم ننشئ حسابك ونرسل لك بيانات الدخول وتظهر شارة «موثّق».",
        "We review your details and confirm your business, then create your account, send your login and show the «Verified» badge."
      ),
    },
    {
      icon: Settings,
      title: L("ظبّط شركتك واربط واتساب", "Set up & link WhatsApp"),
      body: L("بيانات شركتك ورقم الواتساب الذي ستصلك عليه الطلبات.", "Your company details and the WhatsApp number orders go to."),
    },
    {
      icon: isFactory ? Palette : FileSpreadsheet,
      title: isFactory ? L("أضف قائمة أسعارك", "Add your price list") : L("ارفع شيت الأسعار", "Upload your price sheet"),
      body: isFactory
        ? L("السعر الأساسي وسعر كل خامة تقدّمها.", "Your base price and a price for each material you offer.")
        : L("شيت إكسل يتضمن أسعارك ومخزونك.", "An Excel sheet with your prices and stock."),
    },
    {
      icon: Store,
      title: L("استقبل الطلبات", "Receive requests"),
      body: isFactory
        ? L("طلبات الكبائن على واتساب وفي البوابة.", "Cabin orders on WhatsApp and in the portal.")
        : L("طلبات عروض الأسعار وطلبات المتجر على واتساب وفي البوابة.", "Quote requests and store orders on WhatsApp and in the portal."),
    },
    {
      icon: Truck,
      title: isFactory ? L("صنّع واشحن", "Build & ship") : L("أرسل عرضك أو اشحن", "Send an offer or ship"),
      body: isFactory
        ? L("حدّث حالة الطلب حتى يصل للعميل.", "Update the order status until it reaches the customer.")
        : L("أرسل عرضك للعميل، أو اشحن طلب المتجر وحدّث حالته.", "Send your offer to the customer, or ship a store order and update its status."),
    },
    {
      icon: Handshake,
      title: L("التسوية", "Settlement"),
      body: isFactory
        ? L("تحصّل 60% نقدًا عند التسليم، ويُسوّى العربون المحجوز لك.", "You collect 60% in cash on delivery and the escrowed deposit is settled to you.")
        : LM("صفقات السوق المفتوح تتم بينك وبين العميل مباشرة، ومستحقات طلبات المتجر تصلك بتحويل بنكي أو إنستاباي.", "Open-market deals are between you and the customer; store-order payouts reach you by bank transfer or InstaPay.", "تصلك مستحقاتك من مونترا بتحويل بنكي أو إنستاباي بعد تأكيد التسليم.", "Montra pays you by bank transfer or InstaPay once delivery is confirmed."),
    },
  ];

  const faqs = [
    {
      q: L("هل يوجد اشتراك أو رسوم؟", "Is there a subscription or fee?"),
      a: LM(
        "الانضمام مجاني ولا يوجد اشتراك في الفترة الحالية، ولا تأخذ مونترا شيئًا من صفقاتك المباشرة مع العملاء. شروط طلبات المتجر والكبائن تظهر لك في البوابة قبل أن تبدأ.",
        "Joining is free and there is no subscription for now, and Montra takes nothing from your direct deals with customers. The terms for store and cabin orders are shown in your portal before you start.",
        "الانضمام مجاني ولا يوجد اشتراك في الفترة الحالية. شروط التسوية على الطلبات تظهر لك في البوابة قبل أن تبدأ.",
        "Joining is free and there is no subscription for now. The settlement terms for orders are shown in your portal before you start."
      ),
    },
    {
      q: L("هل سيرى العملاء اسمي ورقمي؟", "Will customers see my name and number?"),
      a: LM(
        "يظهر اسم متجرك وتقييماتك على عروضك. أما رقمك فلا يظهر إلا بعد أن يختارك العميل ويكشفه، ثم تتفقان مباشرة.",
        "Your store name and ratings show on your offers. Your number is shown only after the customer picks you and reveals it, and then you deal directly.",
        "لا يرى العملاء اسمك ولا رقمك: مونترا هي من تتعامل معهم، وتتابع معك الطلب وتسلّمه باسمها.",
        "Customers do not see your name or number: Montra deals with them and follows the order with you."
      ),
    },
    {
      q: L("كيف أستلم مستحقاتي؟", "How do I get paid?"),
      a: LM(
        "في السوق المفتوح تستلم من العميل مباشرة وفق اتفاقكما. وفي طلبات المتجر والكبائن تُسوّى مستحقاتك بتحويل بنكي أو إنستاباي بعد تأكيد التسليم، ويظهر كل شيء في كشف حسابك.",
        "In the open market you are paid by the customer directly as agreed. For store and cabin orders your payout is settled by bank transfer or InstaPay once delivery is confirmed, and everything shows in your ledger.",
        "تُسوّى مستحقاتك عبر مونترا بتحويل بنكي أو إنستاباي بعد تأكيد التسليم، ويظهر كل شيء في كشف حسابك.",
        "Your payout is settled through Montra by bank transfer or InstaPay once delivery is confirmed, and everything shows in your ledger."
      ),
    },
    {
      q: L("ماذا لو كان منتجي غير موجود في الكتالوج؟", "What if a product isn't in the catalog?"),
      a: L(
        "اطلب إضافته من البوابة، وفريق مونترا يضيفه للكتالوج ثم تسعّره كالمعتاد. ويمكنك في كل الأحوال الرد على طلبات عروض الأسعار حتى للقطع غير المدرجة.",
        "Request it from the portal; the Montra team adds it to the catalog and then you price it as usual. You can always answer quote requests, even for parts that aren't listed."
      ),
    },
    {
      q: L("أقدر أغيّر أسعاري في أي وقت؟", "Can I change my prices anytime?"),
      a: L(
        "نعم. المورد يعدّل الشيت ويرفعه مرة أخرى، والمصنع يعدّل قائمة أسعاره — والتغيير يُطبَّق على الطلبات الجديدة.",
        "Yes. Suppliers re-upload their sheet, factories edit their price list — changes apply to new orders."
      ),
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden pb-20" dir={dir}>
      <Suspense fallback={null}>
        <KindFromQuery onKind={setTrack} />
      </Suspense>

      {/* HERO */}
      <section className="relative overflow-hidden bg-ink pb-16 pt-16 text-ink-foreground md:pb-24 md:pt-24">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div className="container relative z-10 mx-auto px-3 md:px-6">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <Badge variant="electric" className="bg-electric/15">
              <BadgeCheck className="size-3.5" />
              {L("للتجار ومصانع الكبائن والفنيين والشركات", "For traders, cabin factories, technicians and companies")}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{L("انضم إلى سوق مونترا المفتوح", "Join the Montra open market")}</h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "إذا كنت تبيع قطع غيار المصاعد أو تصنّع الكبائن أو تركّب المصاعد وتصيّنها، تصلك طلبات عملاء جادّين في بلدك وترسل عروضك بنفسك. الانضمام مجاني.",
                "If you sell elevator parts, build cabins, or install and maintain elevators, serious customer requests in your country reach you and you send your own offers. Joining is free."
              )}
            </p>
            <div className="mx-auto grid max-w-xl gap-3 pt-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="electric"
                size="xl"
                className="w-full"
                onClick={() => pickAndScroll("SUPPLIER", "demo")}
              >
                <ShoppingBag aria-hidden />
                {L("أنا مورد قطع غيار", "I'm a parts supplier")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xl"
                className="w-full border-ink-foreground/25 bg-transparent text-ink-foreground hover:bg-ink-foreground/10"
                onClick={() => pickAndScroll("CABIN_FACTORY", "demo")}
              >
                <Palette aria-hidden />
                {L("أنا مصنع كبائن", "I'm a cabin factory")}
              </Button>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection("apply")}
              className="inline-flex min-h-11 items-center rounded px-2 text-sm font-semibold text-ink-foreground/80 underline-offset-4 hover:text-ink-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {L("هل أنت جاهز؟ قدّم الآن", "Ready? Apply right away")}
            </button>
          </div>
        </div>
      </section>

      <div className="container mx-auto mt-14 space-y-20 px-3 md:mt-16 md:px-6">
        {/* TECHNICIANS & COMPANIES */}
        <section aria-labelledby="pros-title">
          <motion.div {...fadeUp}>
            <Card className="border-primary/20 bg-accent/40">
              <CardContent className="flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <h2 id="pros-title" className="text-lg font-bold">
                    {L("فني أو شركة تركيب وصيانة؟", "A technician or an installation and maintenance company?")}
                  </h2>
                  <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                    {LM(
                      "التركيب والصيانة والإصلاح والتحديث سوق مفتوح: يصلك طلب العميل، وترسل عرضك برسومك أنت، ويتفق معك العميل مباشرة. توثّق حسابك مجانًا، وتضيف صور أعمالك السابقة إلى ملفك. مونترا لا تنفّذ الأعمال ولا تأخذ منك عمولة.",
                      "Installation, maintenance, repair and modernization are an open market: the customer's request reaches you, you send an offer with your own fees, and the customer deals with you directly. Verify your account for free and add photos of previous work to your profile. Montra does not do the work and takes no commission from you.",
                      "التركيب والصيانة والإصلاح والتحديث: يصلك طلب العميل، وترسل عرضك برسومك أنت، وتختار مونترا الأنسب للعميل وتتابع معك الموعد والتنفيذ. توثّق حسابك مجانًا، وتضيف صور أعمالك السابقة إلى ملفك. مونترا لا تنفّذ الأعمال.",
                      "Installation, maintenance, repair and modernization: the customer's request reaches you, you send an offer with your own fees, and Montra picks the best fit for the customer and follows the visit and the work with you. Verify your account for free and add photos of previous work to your profile. Montra does not do the work."
                    )}
                  </p>
                </div>
                <Button asChild variant="electric" size="lg" className="shrink-0">
                  <a href="/provider/profile">{L("أنشئ ملفك المهني", "Set up your professional profile")}</a>
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        </section>

        {/* WHY */}
        <section aria-labelledby="why-title">
          <motion.div {...fadeUp} className="mb-8 flex flex-col items-center gap-5">
            <SectionHeader
              id="why-title"
              align="center"
              className="mx-auto max-w-2xl"
              eyebrow={L("لماذا مونترا", "Why Montra")}
              title={
                isFactory
                  ? L("مصنعك يستقبل طلبات جاهزة ومتسعّرة", "Your factory gets ready, priced requests")
                  : L("بِع أكثر دون أن تلاحق العملاء", "Sell more without chasing customers")
              }
            />
            <TrackSwitch value={track} onChange={setTrack} />
          </motion.div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {why.map((item) => (
              <Card key={item.title} className="h-full">
                <CardContent className="space-y-3 p-5">
                  <span className="grid size-10 place-items-center rounded-lg bg-accent text-primary">
                    <item.icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="font-semibold leading-snug">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section aria-labelledby="how-title">
          <motion.div {...fadeUp} className="mb-8">
            <SectionHeader
              id="how-title"
              align="center"
              className="mx-auto max-w-2xl"
              eyebrow={L("كيف نعمل", "How it works")}
              title={L("من التقديم حتى استلام مستحقاتك", "From applying to getting paid")}
            />
          </motion.div>
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.title} className="flex items-start gap-3 rounded-lg border border-border bg-card p-4">
                <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-accent text-primary">
                  <s.icon className="size-5" aria-hidden />
                  <span className="absolute -end-1 -top-1 grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                    {(i + 1).toLocaleString(dir === "rtl" ? "ar-EG-u-nu-latn" : "en-EG")}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{s.title}</span>
                  <span className="block text-sm text-muted-foreground">{s.body}</span>
                </span>
              </li>
            ))}
            <li className="flex items-center justify-center rounded-lg border border-dashed border-border-strong p-4 sm:col-span-2 lg:col-span-1">
              <Button type="button" variant="link" onClick={() => scrollToSection("demo")}>
                <PlayCircle aria-hidden />
                {L("شاهد هذه الخطوات في الديمو", "See these steps in the demo")}
              </Button>
            </li>
          </ol>
        </section>

        {/* DEMO */}
        <section id="demo" aria-labelledby="demo-title" className="scroll-mt-20">
          <div className="mb-6 flex flex-col items-center gap-5">
            <SectionHeader
              id="demo-title"
              align="center"
              className="mx-auto max-w-2xl"
              eyebrow={L("جرّبها بنفسك", "Try it yourself")}
              eyebrowVariant="electric"
              title={L("هذا شكل عملك على مونترا", "This is what working on Montra looks like")}
              description={L(
                "ديمو تفاعلي — اضغط على الأزرار كما ستفعل في البوابة الحقيقية. لا يُحفظ أو يُرسل أي شيء.",
                "An interactive demo — press the buttons as you would in the real portal. Nothing is saved or sent."
              )}
            />
            <TrackSwitch value={track} onChange={setTrack} />
          </div>
          <div className="mx-auto max-w-4xl">
            <div hidden={isFactory}>
              <SupplierDemo />
            </div>
            <div hidden={!isFactory}>
              <FactoryDemo />
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq-title" className="mx-auto max-w-3xl">
          <SectionHeader
            id="faq-title"
            align="center"
            className="mx-auto mb-8 max-w-2xl"
            eyebrow={L("أسئلة", "FAQ")}
            title={L("أسئلة شائعة", "Frequently asked questions")}
          />
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {faqs.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 font-semibold transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="px-4 pb-4 text-sm leading-relaxed text-muted-foreground sm:px-5">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* APPLY */}
        <section id="apply" aria-labelledby="apply-title" className="mx-auto max-w-3xl scroll-mt-20">
          <SectionHeader
            id="apply-title"
            align="center"
            className="mx-auto mb-8 max-w-2xl"
            eyebrow={
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="size-3.5" aria-hidden />
                {L("انضم لمونترا", "Join Montra")}
              </span>
            }
            title={L("قدّم طلب الانضمام", "Apply to join")}
            description={L(
              "هذا النموذج للتجار ومصانع الكبائن. بياناتك تصل إلى فريق مونترا، ونتواصل معك خلال يوم عمل.",
              "This form is for traders and cabin factories. Your details go to the Montra team, and we'll contact you within one working day."
            )}
          />
          <JoinForm kind={track} onKindChange={setTrack} />
        </section>
      </div>
    </div>
  );
}
