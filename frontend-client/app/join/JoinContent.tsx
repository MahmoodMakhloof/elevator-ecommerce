"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  BadgeCheck,
  Banknote,
  ChevronDown,
  ClipboardCheck,
  EyeOff,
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
            "العميل يصمّم الكابينة في استوديو مونترا، والسعر يُحسب من قائمة أسعارك أنت — دون مكالمات أو عروض أسعار يدوية.",
            "Customers design the cabin in the Montra studio and the price comes from YOUR price list — no back-and-forth quoting."
          ),
        },
        {
          icon: Lock,
          title: L("العربون محجوز عند المنصة", "Deposit held by the platform"),
          body: L(
            "قبل أن تبدأ تصنيع، العميل يدفع عربونًا يبقى محجوزًا عند مونترا حتى التسليم — عملك مضمون.",
            "Before you start building, the customer pays a deposit that Montra holds until delivery — your work is covered."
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
          icon: EyeOff,
          title: L("هويتك وهامشك سرّ", "Your identity and margins stay private"),
          body: L(
            "العملاء يتعاملون مع مونترا فقط — اسم مصنعك وأسعارك الأصلية لا تظهر لأحد.",
            "Customers deal with Montra only — your factory's name and base prices are never shown."
          ),
        },
      ]
    : [
        {
          icon: ShoppingBag,
          title: L("الطلبات تصلك مباشرة", "Orders come to you"),
          body: L(
            "مونترا تجلب العملاء وتُسند لك الطلبات — تصلك على واتساب وعلى بوابة الموردين.",
            "Montra brings the customers and assigns you orders — they reach you on WhatsApp and in the supplier portal."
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
          icon: EyeOff,
          title: L("هويتك وهامشك سرّ", "Your identity and margins stay private"),
          body: L(
            "العملاء يتعاملون مع مونترا فقط — اسمك وأسعارك الأصلية لا تظهر لأحد.",
            "Customers deal with Montra only — your name and your base prices are never shown."
          ),
        },
        {
          icon: Banknote,
          title: L("تسوية واضحة مع المنصة", "Clear settlement with the platform"),
          body: L(
            "كشف حساب واضح لكل طلب، ومستحقاتك تصلك بتحويل بنكي أو إنستاباي.",
            "A clear ledger for every order, and you're paid by bank transfer or InstaPay."
          ),
        },
      ];

  const steps = [
    { icon: Send, title: L("قدّم طلبك", "Apply"), body: L("املا النموذج الذي تحت في دقيقتين.", "Fill in the form below in two minutes.") },
    {
      icon: ClipboardCheck,
      title: L("فريق مونترا يراجع", "The Montra team reviews"),
      body: L(
        "نراجع بياناتك وننشئ لك حسابًا ونرسل لك البريد الإلكتروني وكلمة المرور.",
        "We review your details, create your account and send you the email and password."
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
      title: L("استقبل الطلبات", "Receive orders"),
      body: L("على واتساب وفي البوابة.", "On WhatsApp and in the portal."),
    },
    {
      icon: Truck,
      title: L("اشحن وسلّم", "Ship & deliver"),
      body: L("حدّث حالة الطلب حتى يتم تسليمه.", "Update the order status until it's delivered."),
    },
    {
      icon: Handshake,
      title: L("التسوية", "Settlement"),
      body: L("مستحقك يصلك بتحويل بنكي أو إنستاباي.", "Your payout arrives by bank transfer or InstaPay."),
    },
  ];

  const faqs = [
    {
      q: L("هل يوجد اشتراك أو رسوم؟", "Is there a subscription or fee?"),
      a: L(
        "التقديم مجاني ولا توجد رسوم للانضمام. مونترا تأخذ عمولة على كل طلب يتم، ونسبتها يُتَّفق عليها مع الفريق قبل أن تبدأ.",
        "Applying is free and there's no fee to join. Montra takes a commission on each completed order, agreed with the team before you start."
      ),
    },
    {
      q: L("هل سيرى العملاء اسمي؟", "Will customers see my name?"),
      a: L(
        "لا. العميل يتعامل مع مونترا فقط، واسمك وأسعارك الأصلية لا تظهر له.",
        "No. Customers deal with Montra only; your name and base prices aren't shown to them."
      ),
    },
    {
      q: L("كيف أستلم مستحقاتي؟", "How do I get paid?"),
      a: L(
        "بتحويل بنكي أو إنستاباي من المنصة بعد تأكيد التسليم، ويظهر كل شيء في كشف حسابك.",
        "By bank transfer or InstaPay from the platform once delivery is confirmed — everything shows in your ledger."
      ),
    },
    {
      q: L("ماذا لو كان منتجي غير موجود في الكتالوج؟", "What if a product isn't in the catalog?"),
      a: L(
        "اطلب إضافته من البوابة، وفريق مونترا يضيفه للكتالوج ثم تسعّره كالمعتاد.",
        "Request it from the portal; the Montra team adds it to the catalog and then you price it as usual."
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
              {L("للموردين ومصانع الكبائن", "For parts suppliers & cabin factories")}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{L("بيع على مونترا", "Sell on Montra")}</h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {L(
                "إذا كنت تبيع قطع غيار المصاعد أو تصنّع الكبائن، تجلب لك مونترا الطلبات وتركّز أنت على عملك.",
                "If you sell elevator parts or build cabins, Montra brings the orders to you — so you can focus on your work."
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
              "بياناتك تصل إلى فريق مونترا، ونتواصل معك خلال يوم عمل.",
              "Your details go to the Montra team, and we'll call you within one working day."
            )}
          />
          <JoinForm kind={track} onKindChange={setTrack} />
        </section>
      </div>
    </div>
  );
}
