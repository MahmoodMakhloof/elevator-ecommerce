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
 * on the Montra platform. Everything here points to erp.montralift.com (sign-up,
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
      L("مرحبًا، أودّ معرفة المزيد عن برنامج Montra ERP لشركات الصيانة", "Hello, I'd like to know more about Montra ERP"),
    ) ?? "https://wa.me/201016180477";

  const features = [
    { icon: MapPinned, t: L("توزيع المهام وخريطة مباشرة", "Dispatch & live map"), b: L("أسند كل عطل إلى أقرب فني متاح وتابعه حتى يصل.", "Send each fault to the nearest free technician and follow them in.") },
    { icon: Smartphone, t: L("تطبيق الفنيين", "Technician app"), b: L("المهام والطريق وقوائم الفحص والصور والقطع على الهاتف.", "Jobs, navigation, checklists, photos and parts on the phone.") },
    { icon: WifiOff, t: L("يعمل دون إنترنت", "Works offline"), b: L("في الأقبية وغرف الماكينات، وتُرسل البيانات فور عودة الشبكة.", "Basements and machine rooms are fine; it syncs when signal returns.") },
    { icon: CalendarClock, t: L("صيانة دورية وعقود", "Preventive maintenance"), b: L("تُنشئ العقود زياراتها تلقائيًا، وتنبّهك قبل موعد التجديد.", "Contracts create their own visits and remind you before renewal.") },
    { icon: ClipboardCheck, t: L("قوائم فحص لكل معدّة", "Checklists per asset"), b: L("قراءات وصور إثبات قبل إغلاق المهمة.", "Readings and photo proof before a job can close.") },
    { icon: Package, t: L("المخازن وسيارات الفنيين", "Stores & vans"), b: L("طلبات القطع والموافقات والمشتريات موثّقة بالفواتير.", "Part requests, approvals and purchases with invoices.") },
    { icon: Send, t: L("إشعارات العملاء", "Customer updates"), b: L("رابط متابعة ورسائل واتساب للعميل في كل خطوة.", "A tracking link and WhatsApp messages at every step.") },
    { icon: BarChart3, t: L("تقارير وتكاليف", "Reports & costs"), b: L("زمن الاستجابة وأداء الفنيين وتكلفة كل مهمة، بصيغة Excel أو PDF.", "Response time, technician performance and job cost, in Excel or PDF.") },
  ];

  const audiences = [
    L("شركات صيانة المصاعد", "Elevator maintenance companies"),
    L("مقاولو تركيب المصاعد", "Elevator installers"),
    L("التكييف والتبريد", "HVAC & refrigeration"),
    L("الكهرباء والمولدات", "Electrical & generators"),
    L("أنظمة الإطفاء", "Fire safety"),
    L("إدارة المنشآت", "Facility management"),
  ];

  const faq = [
    {
      q: L("ما هو Montra ERP؟", "What is Montra ERP?"),
      a: L(
        "برنامج من مونترا لإدارة شركات الصيانة: الأعطال والزيارات الدورية والفنيين والقطع والتقارير، عبر الويب مع تطبيق للفنيين على الهاتف.",
        "Software by Montra for running a maintenance company: faults, planned visits, technicians, parts and reports, on the web with a mobile app for technicians.",
      ),
    },
    {
      q: L("كم تبلغ التكلفة؟", "How much does it cost?"),
      a: L(
        "تتوفر باقات حسب حجم فريقك وعدد فروعك، وتشمل كل الباقات جميع وحدات المنصة، إلى جانب عقود مخصصة للمؤسسات الكبرى. اطلب عرضًا توضيحيًا لنقترح الباقة المناسبة، أو جرّب النظام مجانًا لمدة ١٤ يومًا.",
        "Plans are sized to your team and branches and every plan includes all platform modules, with tailored agreements for large organisations. Book a demo and we will suggest the right plan, or try it free for 14 days.",
      ),
    },
    {
      q: L("هل يصلح لغير المصاعد؟", "Is it only for elevators?"),
      a: L(
        "نعم، تتوفر إعدادات جاهزة للتكييف والكهرباء وأنظمة الإطفاء والمولدات وإدارة المنشآت.",
        "No, there are ready-made setups for HVAC, electrical, fire safety, generators and facilities.",
      ),
    },
    {
      q: L("هل يمكن تشغيله على خوادمي الخاصة؟", "Can I run it on my own servers?"),
      a: L(
        "نعم، يتوفر بترخيص تثبيت خاص. تواصل معنا عبر واتساب لترتيب ذلك.",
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
              {L("أدِر فنيي الصيانة من مكان واحد مع Montra ERP", "Montra ERP: run your maintenance technicians from one place")}
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-scrim-foreground/75">
              {L(
                "تُسند الأعطال والزيارات الدورية إلى أقرب فني، وتتابعها على الخريطة حتى تكتمل، وتستلم تقريرًا بالصور والقطع والتكلفة.",
                "Faults and planned visits go to the nearest technician, you follow them on the map until done, and get a report with photos, parts and cost.",
              )}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <a
                href={`${ERP}/${lang}/demo`}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-electric px-7 text-base font-semibold text-electric-foreground shadow-electric transition-colors hover:bg-electric-hover"
              >
                {L("اطلب عرضًا توضيحيًا", "Book a demo")}
              </a>
              <a
                href={`${ERP}/${lang}/register`}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-scrim-foreground/30 px-7 text-base font-semibold text-scrim-foreground transition-colors hover:bg-scrim-foreground/10"
              >
                {L("جرّبه مجانًا لمدة ١٤ يومًا", "Try it free for 14 days")}
              </a>
            </div>
            <a
              href={`${ERP}/${lang}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-scrim-foreground/80 underline-offset-4 hover:text-scrim-foreground hover:underline"
            >
              {L("التفاصيل الكاملة والأسعار على erp.montralift.com", "Full details and pricing at erp.montralift.com")}
              <ExternalLink className="size-3.5" />
            </a>
          </div>
          <ProductMock ar={ar} />
        </div>
      </section>

      <div className="container mx-auto space-y-20 px-4 pt-16 sm:px-6 lg:px-8">
        {/* ── WHO IT'S FOR ─────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <h2 className="text-2xl font-bold md:text-3xl">{L("لمن صُمّم؟", "Who it is for")}</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            {L(
              "لكل شركة لديها فنيون يتنقّلون بين المواقع، وتبدأ بإعدادات جاهزة لمجالك من اليوم الأول.",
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
          <h2 className="text-2xl font-bold md:text-3xl">{L("كل ما تحتاجه شركة الصيانة", "Everything a maintenance company needs")}</h2>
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
              <h2 className="text-2xl font-bold">{L("جزء من منصة مونترا لتطوير المصاعد", "Part of Montra, the elevator industry platform")}</h2>
              <p className="mt-3 leading-relaxed text-muted-foreground">
                {L(
                  "مونترا منصة مصرية لتطوير قطاع المصاعد: تصميم الكبائن، وحساب تكلفة المصعد، وتوريد القطع من المصنّعين والموردين، وتنفيذ مشروعات التركيب وطلبات الصيانة. ونظام Montra ERP يكمل المنصة لشركات الصيانة، فعندما يحتاج الفني إلى قطعة يجدها على مونترا.",
                  "Montra is an Egyptian platform for developing the elevator industry: cabin design, elevator cost estimates, parts from manufacturers and suppliers, installation projects and maintenance requests. Montra ERP completes the platform for maintenance companies: when a technician needs a part, it is on Montra.",
                )}
              </p>
              <ul className="mt-5 space-y-2.5">
                {[
                  L("تجربة مجانية لمدة ١٤ يومًا دون بطاقة دفع", "14-day free trial, no card"),
                  L("عرض توضيحي مجاني مع أحد خبرائنا", "A free demo with one of our experts"),
                  L("بالعربية والإنجليزية، لمصر والسعودية ودول الخليج", "Arabic and English, Egypt and Saudi Arabia"),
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
                href={`${ERP}/${lang}/demo`}
                className="inline-flex h-12 items-center justify-center rounded-md bg-electric px-6 text-base font-semibold text-electric-foreground shadow-electric transition-colors hover:bg-electric-hover"
              >
                {L("اطلب عرضًا توضيحيًا", "Book a demo")}
              </a>
              <a
                href={`${ERP}/${lang}#pricing`}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-border-strong bg-card px-6 text-base font-semibold transition-colors hover:bg-muted"
              >
                {L("اطلع على الأسعار", "See pricing")}
                <ExternalLink className="size-4" />
              </a>
              <Link href="/items" className="text-center text-sm font-medium text-primary underline-offset-4 hover:underline">
                {L("تصفّح قطع غيار المصاعد على مونترا", "Browse elevator parts on Montra")}
              </Link>
            </div>
          </div>
        </section>

        {/* ── FAQ ──────────────────────────────────────────── */}
        <section className="mx-auto max-w-3xl">
          <h2 className="text-2xl font-bold">{L("الأسئلة الشائعة", "Questions")}</h2>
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
            <h2 className="text-2xl font-bold">{L("هل تريد رؤيته يعمل في شركتك؟", "Want to see it on your own company?")}</h2>
            <p className="mt-2 text-scrim-foreground/75">
              {L("راسلنا عبر واتساب على 01016180477 لنجهّزه معك.", "Message us on WhatsApp at 01016180477 and we will set it up with you.")}
            </p>
          </div>
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-success px-7 text-base font-semibold text-success-foreground transition-colors hover:bg-success/90 md:w-auto"
          >
            <WhatsAppIcon className="size-5" />
            {L("تواصل معنا عبر واتساب", "Chat on WhatsApp")}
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
    { t: L("مصعد متوقف بين طابقين", "Elevator stuck between floors"), p: L("مدينة نصر، البرج B", "Nasr City, Tower B"), s: L("عاجل", "Urgent"), tone: "bg-destructive/20 text-scrim-foreground" },
    { t: L("الباب لا يُغلق", "Door not closing"), p: L("مصر الجديدة، عيادة", "Heliopolis, Clinic"), s: L("في الطريق", "On the way"), tone: "bg-electric/25 text-scrim-foreground" },
    { t: L("فحص شهري", "Monthly inspection"), p: L("المعادي، نايل ريزيدنس", "Maadi, Nile Residence"), s: L("منجز", "Done"), tone: "bg-success/25 text-scrim-foreground" },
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
            [L("مهام اليوم", "Today"), "24"],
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
        {L("عطل جديد: البرج B", "New fault: Tower B")}
      </div>
    </div>
  );
}
