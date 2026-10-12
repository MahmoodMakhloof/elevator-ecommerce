"use client";

import Link from "next/link";
import {
  BadgeCheck,
  BarChart3,
  Bell,
  CalendarClock,
  ClipboardCheck,
  ExternalLink,
  MapPinned,
  Navigation,
  Package,
  Send,
  Smartphone,
  WifiOff,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { useI18n } from "@/lib/i18n";
import { whatsappHref } from "@/lib/site-config";
import { cn } from "@/lib/utils";

const ERP = "https://erp.montralift.com";

/**
 * Montra ERP, the maintenance-company software Montra also sells, presented
 * inside the store. Everything here points to erp.montralift.com (sign-up,
 * full details) or to the sales WhatsApp line.
 */
export function MontraErpContent() {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const L = (a: string, e: string) => (ar ? a : e);
  const { contact } = useSiteConfig();
  const lang = ar ? "ar" : "en";
  const wa =
    whatsappHref(
      contact.whatsapp || "201016180477",
      L("أهلاً، عايز أعرف أكتر عن برنامج Montra ERP لشركات الصيانة", "Hello, I'd like to know more about Montra ERP"),
    ) ?? "https://wa.me/201016180477";

  const features = [
    { icon: MapPinned, t: L("توزيع وخريطة مباشرة", "Dispatch & live map"), b: L("ابعت كل عطل لأقرب فني فاضي وتابعه لحد ما يوصل.", "Send each fault to the nearest free technician and follow them in.") },
    { icon: Smartphone, t: L("تطبيق للفنيين", "Technician app"), b: L("الشغلانات والطريق وقوائم الفحص والصور والقطع على الموبايل.", "Jobs, navigation, checklists, photos and parts on the phone.") },
    { icon: WifiOff, t: L("بيشتغل من غير نت", "Works offline"), b: L("في البدروم وغرفة الماكينات، وكل حاجة بتتبعت لما الشبكة ترجع.", "Basements and machine rooms are fine; it syncs when signal returns.") },
    { icon: CalendarClock, t: L("صيانة دورية وعقود", "Preventive maintenance"), b: L("العقود بتعمل زياراتها لوحدها، وبتنبهك قبل التجديد.", "Contracts create their own visits and remind you before renewal.") },
    { icon: ClipboardCheck, t: L("قوائم فحص لكل معدة", "Checklists per asset"), b: L("قراءات وصور إثبات قبل ما الشغلانة تتقفل.", "Readings and photo proof before a job can close.") },
    { icon: Package, t: L("مخازن وعربيات الفنيين", "Stores & vans"), b: L("طلبات قطع وموافقات ومشتريات بالفواتير.", "Part requests, approvals and purchases with invoices.") },
    { icon: Send, t: L("تحديثات للعميل", "Customer updates"), b: L("لينك متابعة ورسايل واتساب للعميل في كل خطوة.", "A tracking link and WhatsApp messages at every step.") },
    { icon: BarChart3, t: L("تقارير وتكاليف", "Reports & costs"), b: L("وقت الاستجابة وأداء الفنيين وتكلفة كل شغلانة، Excel أو PDF.", "Response time, technician performance and job cost, in Excel or PDF.") },
  ];

  const audiences = [
    L("شركات صيانة المصاعد", "Elevator maintenance companies"),
    L("مقاولين تركيب المصاعد", "Elevator installers"),
    L("التكييف والتبريد", "HVAC & refrigeration"),
    L("الكهرباء والمولدات", "Electrical & generators"),
    L("أنظمة الإطفاء", "Fire safety"),
    L("إدارة المنشآت", "Facility management"),
  ];

  const faq = [
    {
      q: L("Montra ERP يعني إيه؟", "What is Montra ERP?"),
      a: L(
        "برنامج من مونترا لإدارة شركات الصيانة: الأعطال والزيارات الدورية والفنيين والقطع والتقارير، على الكمبيوتر وتطبيق للفنيين على الموبايل.",
        "Software by Montra for running a maintenance company: faults, planned visits, technicians, parts and reports, on the web with a mobile app for technicians.",
      ),
    },
    {
      q: L("بكام؟", "How much does it cost?"),
      a: L(
        "يبدأ من 1,500 ج.م في الشهر حسب عدد الفنيين، وكل الباقات فيها كل المميزات. فيه تجربة مجانية ١٤ يوم من غير كارت.",
        "From EGP 1,500 a month depending on team size; every plan has every feature. There is a 14-day free trial with no card.",
      ),
    },
    {
      q: L("ينفع لغير المصاعد؟", "Is it only for elevators?"),
      a: L(
        "لأ، فيه إعدادات جاهزة للتكييف والكهرباء والإطفاء والمولدات وإدارة المنشآت.",
        "No, there are ready-made setups for HVAC, electrical, fire safety, generators and facilities.",
      ),
    },
    {
      q: L("ينفع أشغله على سيرفراتي؟", "Can I run it on my own servers?"),
      a: L(
        "أيوه، متاح بترخيص تنصيب خاص. كلمنا على واتساب ونرتبها معاك.",
        "Yes, it is available as a licensed installation. Message us on WhatsApp to arrange it.",
      ),
    },
  ];

  return (
    <div dir={ar ? "rtl" : "ltr"} className="min-h-screen pb-20">
      {/* ── HERO ───────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-scrim pb-16 pt-14 text-scrim-foreground md:pb-24 md:pt-20">
        <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="container relative z-10 mx-auto grid gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:px-8">
          <div className="space-y-6">
            <Badge variant="electric" className="bg-electric/15">
              <Wrench className="size-3.5" />
              {L("برنامج من مونترا لشركات الصيانة", "Software by Montra for maintenance companies")}
            </Badge>
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-balance md:text-5xl">
              {L("أدِر فنيين الصيانة من مكان واحد مع Montra ERP", "Montra ERP: run your maintenance technicians from one place")}
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-scrim-foreground/75">
              {L(
                "الأعطال والزيارات الدورية بتروح لأقرب فني، بتتابعها على الخريطة لحد ما تخلص، وبتستلم تقرير بالصور والقطع والتكلفة.",
                "Faults and planned visits go to the nearest technician, you follow them on the map until done, and get a report with photos, parts and cost.",
              )}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <a
                href={`${ERP}/${lang}/register`}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-electric px-7 text-base font-semibold text-electric-foreground shadow-electric transition-colors hover:bg-electric-hover"
              >
                {L("جرّبه ١٤ يوم ببلاش", "Try it free for 14 days")}
              </a>
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-success px-7 text-base font-semibold text-success-foreground transition-colors hover:bg-success/90"
              >
                <WhatsAppIcon className="size-5" />
                {L("اطلب عرض على واتساب", "Ask for a demo on WhatsApp")}
              </a>
            </div>
            <a
              href={`${ERP}/${lang}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-scrim-foreground/80 underline-offset-4 hover:text-scrim-foreground hover:underline"
            >
              {L("كل التفاصيل والأسعار على erp.montralift.com", "Full details and pricing at erp.montralift.com")}
              <ExternalLink className="size-3.5" />
            </a>
          </div>
          <ProductMock ar={ar} />
        </div>
      </section>

      <div className="container mx-auto space-y-20 px-4 pt-16 sm:px-6 lg:px-8">
        {/* ── WHO IT'S FOR ─────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <h2 className="text-2xl font-bold md:text-3xl">{L("معمول لمين؟", "Who it is for")}</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            {L(
              "لأي شركة عندها فنيين بيلفّوا على مواقع: بتبدأ بإعدادات جاهزة لمجالك من أول يوم.",
              "Any company with technicians visiting sites. You start with a setup that fits your trade from day one.",
            )}
          </p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {audiences.map((a) => (
              <li key={a} className="rounded-full border border-border-strong bg-card px-4 py-2 text-sm">
                {a}
              </li>
            ))}
          </ul>
        </section>

        {/* ── FEATURES ─────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <h2 className="text-2xl font-bold md:text-3xl">{L("كل اللي شركة الصيانة محتاجاه", "Everything a maintenance company needs")}</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-x-8 lg:grid-cols-4">
            {features.map(({ icon: Icon, t, b }) => (
              <div key={t} className="border-t-2 border-border-strong pt-4">
                <Icon className="size-6 text-primary" aria-hidden />
                <h3 className="mt-3 font-semibold">{t}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{b}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── STORE + ERP ──────────────────────────────────── */}
        <section className="mx-auto max-w-6xl rounded-2xl border border-border bg-surface p-6 md:p-10">
          <div className="grid gap-8 md:grid-cols-[1.2fr_1fr] md:items-center">
            <div>
              <h2 className="text-2xl font-bold">{L("البرنامج والمتجر من نفس الشركة", "The software and the store, from one company")}</h2>
              <p className="mt-3 leading-relaxed text-muted-foreground">
                {L(
                  "مونترا بتوفّر قطع غيار المصاعد وخدمات التركيب والصيانة، وبتوفّر كمان البرنامج اللي شركات الصيانة بتدير بيه شغلها. لما الفني يحتاج قطعة، تلاقيها في المتجر.",
                  "Montra supplies elevator parts and installation and maintenance services, and also the software maintenance companies run their work on. When a technician needs a part, it is in the store.",
                )}
              </p>
              <ul className="mt-5 space-y-2.5">
                {[
                  L("تجربة مجانية ١٤ يوم من غير كارت", "14-day free trial, no card"),
                  L("يبدأ من 1,500 ج.م في الشهر", "From EGP 1,500 a month"),
                  L("عربي وإنجليزي، مصر والسعودية", "Arabic and English, Egypt and Saudi Arabia"),
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2.5">
                    <BadgeCheck className="size-5 shrink-0 text-primary" aria-hidden />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-3">
              <a
                href={`${ERP}/${lang}/register`}
                className="inline-flex h-12 items-center justify-center rounded-md bg-electric px-6 text-base font-semibold text-electric-foreground shadow-electric transition-colors hover:bg-electric-hover"
              >
                {L("ابدأ التجربة المجانية", "Start the free trial")}
              </a>
              <a
                href={`${ERP}/${lang}#pricing`}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-border-strong bg-card px-6 text-base font-semibold transition-colors hover:bg-muted"
              >
                {L("شوف الأسعار", "See pricing")}
                <ExternalLink className="size-4" />
              </a>
              <Link href="/items" className="text-center text-sm font-medium text-primary underline-offset-4 hover:underline">
                {L("تصفح قطع غيار المصاعد في المتجر", "Browse elevator parts in the store")}
              </Link>
            </div>
          </div>
        </section>

        {/* ── FAQ ──────────────────────────────────────────── */}
        <section className="mx-auto max-w-3xl">
          <h2 className="text-2xl font-bold">{L("أسئلة شائعة", "Questions")}</h2>
          <div className="mt-5 divide-y divide-border rounded-2xl border border-border bg-card">
            {faq.map((f) => (
              <details key={f.q} className="group px-5 py-4">
                <summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">{f.q}</summary>
                <p className="mt-2 leading-8 text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ── FINAL ────────────────────────────────────────── */}
        <section className="mx-auto flex max-w-6xl flex-col items-start gap-5 rounded-2xl bg-scrim p-6 text-scrim-foreground md:flex-row md:items-center md:justify-between md:p-10">
          <div>
            <h2 className="text-2xl font-bold">{L("عايز تشوفه شغال على شركتك؟", "Want to see it on your own company?")}</h2>
            <p className="mt-2 text-scrim-foreground/75">
              {L("ابعتلنا على واتساب 01016180477 ونجهزهولك سوا.", "Message us on WhatsApp at 01016180477 and we will set it up with you.")}
            </p>
          </div>
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-success px-7 text-base font-semibold text-success-foreground transition-colors hover:bg-success/90 md:w-auto"
          >
            <WhatsAppIcon className="size-5" />
            {L("كلمنا على واتساب", "Chat on WhatsApp")}
          </a>
        </section>
      </div>
    </div>
  );
}

/** A small, honest picture of the product: today's jobs, a technician on the way, a finished visit. */
function ProductMock({ ar }: { ar: boolean }) {
  const L = (a: string, e: string) => (ar ? a : e);
  const rows = [
    { t: L("أسانسير واقف بين دورين", "Elevator stuck between floors"), p: L("مدينة نصر، برج B", "Nasr City, Tower B"), s: L("عاجل", "Urgent"), tone: "bg-destructive/20 text-scrim-foreground" },
    { t: L("الباب مش بيقفل", "Door not closing"), p: L("مصر الجديدة، عيادة", "Heliopolis, Clinic"), s: L("في الطريق", "On the way"), tone: "bg-electric/25 text-scrim-foreground" },
    { t: L("كشف شهري", "Monthly inspection"), p: L("المعادي، نايل ريزيدنس", "Maadi, Nile Residence"), s: L("اتعمل", "Done"), tone: "bg-success/25 text-scrim-foreground" },
  ];
  return (
    <div className="relative" aria-hidden>
      <div className="overflow-hidden rounded-2xl border border-scrim-foreground/10 bg-scrim-foreground/[0.04] shadow-lg backdrop-blur">
        <div className="flex items-center gap-1.5 border-b border-scrim-foreground/10 px-4 py-3">
          <span className="size-2.5 rounded-full bg-scrim-foreground/20" />
          <span className="size-2.5 rounded-full bg-scrim-foreground/20" />
          <span className="size-2.5 rounded-full bg-scrim-foreground/20" />
          <span className="ms-3 truncate rounded-md bg-scrim-foreground/[0.06] px-3 py-1 text-xs text-scrim-foreground/70" dir="ltr">
            erp.montralift.com
          </span>
        </div>
        <div className="grid grid-cols-3 gap-3 p-4">
          {[
            [L("شغل النهارده", "Today"), "24"],
            [L("في الطريق", "On the way"), "6"],
            [L("متوسط الاستجابة", "Avg. response"), L("٣٨ د", "38 min")],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-scrim-foreground/[0.06] p-3">
              <p className="truncate text-[11px] text-scrim-foreground/60">{k}</p>
              <p className="mt-1 text-xl font-bold">{v}</p>
            </div>
          ))}
        </div>
        <ul className="divide-y divide-scrim-foreground/10 border-t border-scrim-foreground/10 pb-6">
          {rows.map((r) => (
            <li key={r.t} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.t}</p>
                <p className="truncate text-xs text-scrim-foreground/60">{r.p}</p>
              </div>
              <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", r.tone)}>{r.s}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute -bottom-5 start-4 flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold text-card-foreground shadow-lg">
        <Navigation className="size-4 text-electric" />
        {L("أحمد، على بعد ١٢ دقيقة", "Ahmed, 12 min away")}
      </div>
      <div className="absolute -top-4 end-4 flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold text-card-foreground shadow-lg">
        <Bell className="size-4 text-warning" />
        {L("عطل جديد: برج B", "New fault: Tower B")}
      </div>
    </div>
  );
}
